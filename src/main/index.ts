import { app, BrowserWindow, dialog, Menu } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { SaveResult } from '../shared/workspace.ts'
import { inspectSourceChannel } from '../shared/search.ts'
import { replaceSource } from './source-replacement.ts'
import { SourceStore, validRequest } from './source-store.ts'
import { openWorkspace } from './vb6-project.ts'
import { buildExe, compilerPath, configureCompiler } from './vb6-build.ts'
import { buildTarget } from '../shared/build-target.ts'

function connectWorkspace(window: BrowserWindow): void {
  const contents = window.webContents
  const sources = new Map<string, string>()
  let store = new SourceStore(replaceSource)
  let picking = false
  let target: ReturnType<typeof buildTarget>
  const data = app.getPath('userData')
  let writes = 0
  let pending: { token: string; action: 'close' | 'reload' } | undefined

  function authorize(event: IpcMainInvokeEvent): void {
    if (event.senderFrame !== contents.mainFrame) throw new Error('Solicitação fora da janela principal.')
  }

  function resetCatalog(): void {
    target = undefined
    sources.clear()
    store = new SourceStore(replaceSource)
    pending = undefined
  }

  contents.ipc.handle('workspace:open', async (event) => {
    authorize(event)
    if (picking || writes || pending) return null
    picking = true
    try {
      const result = await dialog.showOpenDialog(window, {
        title: 'Abrir projeto ou grupo VB6',
        properties: ['openFile'],
        filters: [{ name: 'Projetos e grupos do Visual Basic 6', extensions: ['vbp', 'vbg'] }],
      })
      if (result.canceled || window.isDestroyed()) return null
      const workspace = await openWorkspace(result.filePaths[0])
      authorize(event)
      resetCatalog()
      target = buildTarget(workspace)
      for (const project of workspace.projects) {
        for (const source of project.files) sources.set(source.id, source.path)
      }
      return workspace
    } finally {
      picking = false
    }
  })

  contents.ipc.handle('vb6:compiler', event => {
    authorize(event)
    return compilerPath(data)
  })

  contents.ipc.handle('vb6:choose', async event => {
    authorize(event)
    if (picking || writes || pending) return null
    picking = true
    try {
      const result = await dialog.showOpenDialog(window, {
        title: 'Selecione o VB6.EXE da instalação original confiável',
        properties: ['openFile'], filters: [{ name: 'Visual Basic 6', extensions: ['exe'] }],
      })
      if (result.canceled) return null
      authorize(event)
      return await configureCompiler(data, result.filePaths[0])
    } finally {
      picking = false
    }
  })

  contents.ipc.handle('vb6:make', async (event, id: unknown) => {
    authorize(event)
    if (!target || target.build.id !== id || picking || writes || pending || process.platform !== 'win32') {
      throw Error('Projeto indisponível para compilação.')
    }
    picking = true
    try {
      return await buildExe(data, target)
    } finally {
      picking = false
    }
  })

  contents.ipc.handle('workspace:read-source', (event, id: unknown, interpretation: unknown) => {
    authorize(event)
    if (interpretation !== undefined && interpretation !== 'Windows-1252' && interpretation !== 'UTF-8') {
      throw new Error('Codificação inválida.')
    }
    if (typeof id !== 'string') throw new Error('Identificador inválido.')
    const path = sources.get(id)
    if (!path) throw new Error('Este componente não pertence ao catálogo aberto.')
    return store.read(id, path, interpretation)
  })

  contents.ipc.handle(inspectSourceChannel, async (event, id: unknown) => {
    authorize(event)
    if (typeof id !== 'string') throw new Error('Identificador inválido.')
    const path = sources.get(id)
    if (!path) throw new Error('Este componente não pertence ao catálogo aberto.')
    const catalog = store
    const source = await catalog.inspectSource(id, path)
    authorize(event)
    if (catalog !== store || sources.get(id) !== path) throw new Error('O projeto aberto mudou.')
    return source
  })

  contents.ipc.handle('workspace:save-source', async (event, request: unknown): Promise<SaveResult> => {
    authorize(event)
    if (!validRequest(request)) return { ok: false, code: 'invalid', message: 'Pedido de gravação inválido.' }
    if (!sources.has(request.id) || picking) {
      return { ok: false, code: 'forbidden', message: 'O componente não está disponível para gravação.' }
    }
    writes++
    try {
      return await store.save(request)
    } finally {
      writes--
    }
  })

  function requestExit(action: 'close' | 'reload'): void {
    if (pending || picking) return
    if (!sources.size || contents.isCrashed()) {
      if (action === 'reload') contents.reload()
      else window.destroy()
      return
    }
    pending = { action, token: randomUUID() }
    contents.send('workspace:request-close', pending.token)
  }

  contents.ipc.handle('workspace:resolve-close', (event, token: unknown, allow: unknown) => {
    authorize(event)
    if (!pending || pending.token !== token) return
    const action = pending.action
    pending = undefined
    if (allow !== true || writes || picking) return
    resetCatalog()
    if (action === 'reload') contents.reload()
    else window.destroy()
  })

  window.on('close', (event) => {
    if (!sources.size && !picking) return
    event.preventDefault()
    requestExit('close')
  })
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) {
      event.preventDefault()
      if (!input.isAutoRepeat) requestExit('reload')
    }
  })
  window.setMenu(Menu.buildFromTemplate([
    { label: 'Arquivo', submenu: [
      { label: 'Recarregar', click: () => requestExit('reload') },
      { label: 'Sair', accelerator: 'Ctrl+Q', click: () => window.close() },
    ] },
    { role: 'editMenu', label: 'Editar' },
  ]))
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 730,
    minHeight: 490,
    title: 'IDE VB6',
    backgroundColor: '#151719',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  connectWorkspace(window)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env.ELECTRON_RENDERER_URL
  // Closing during the first navigation can reject loadFile before the window is destroyed.
  let closing = false
  window.once('close', () => { closing = true })
  const load = devUrl ? window.loadURL(devUrl) : window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  void load.catch((error: unknown) => {
    if (!closing && !window.isDestroyed()) dialog.showErrorBox('Falha ao iniciar IDE VB6', String(error))
  })
}

void app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
