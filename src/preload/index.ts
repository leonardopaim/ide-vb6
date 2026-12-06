import { contextBridge, ipcRenderer } from 'electron'
import { inspectSourceChannel } from '../shared/search.ts'
import type { EditingWorkspaceApi } from '../shared/workspace.ts'

const workspace: EditingWorkspaceApi = {
  compilerPath: () => ipcRenderer.invoke('vb6:compiler'),
  chooseCompiler: () => ipcRenderer.invoke('vb6:choose'),
  buildExe: id => ipcRenderer.invoke('vb6:make', id),
  openWorkspace: () => ipcRenderer.invoke('workspace:open'),
  readSource: (id, interpretation) => ipcRenderer.invoke('workspace:read-source', id, interpretation),
  inspectSource: (id) => ipcRenderer.invoke(inspectSourceChannel, id),
  saveSource: (request) => ipcRenderer.invoke('workspace:save-source', request),
  onCloseRequested(handler) {
    const listener = (_event: Electron.IpcRendererEvent, token: string) => handler(token)
    ipcRenderer.on('workspace:request-close', listener)
    return () => ipcRenderer.removeListener('workspace:request-close', listener)
  },
  resolveClose: (token, allow) => ipcRenderer.invoke('workspace:resolve-close', token, allow),
}

contextBridge.exposeInMainWorld('workspace', workspace)
