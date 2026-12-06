import { strict as assert } from 'node:assert'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import vue from '@vitejs/plugin-vue'
import electron from 'electron'
import { build } from 'vite'

const run = promisify(execFile)
const repo = fileURLToPath(new URL('..', import.meta.url))
const picker = join(repo, 'src/renderer/src/DefinitionPicker.vue')

test('o seletor de definição usa controles nativos e respeita o contrato C4 no Electron', async () => {
  assert.ok(existsSync(picker), 'DefinitionPicker.vue deve existir no renderer')
  const fixture = await mkdtemp(join(repo, 'node_modules/.definition-picker-'))
  try {
    await writeFile(join(fixture, 'index.html'),
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><div id="fixture"></div><script type="module" src="fixture.mjs"></script></html>')
    await writeFile(join(fixture, 'fixture.mjs'), fixtureScript)
    await writeFile(join(fixture, 'main.cjs'), electronScript)
    await build({ configFile: false, root: fixture, base: './', plugins: [vue()], logLevel: 'error' })
    await run(electron, [join(fixture, 'main.cjs'), join(fixture, 'dist/index.html'),
      join(fixture, 'profile')], { timeout: 20000, windowsHide: true })
  } finally {
    await rm(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})

const fixtureScript = `
  import { createApp, h, nextTick, reactive } from 'vue'
  import Picker from '../../src/renderer/src/DefinitionPicker.vue'
  import '../../src/renderer/src/style.css'

  const project = path => ({ name: 'Acme', path, startup: false, files: [] })
  const props = reactive({ projects: [project('C:/grupo/alfa/Acme.vbp'), project('C:/grupo/beta/Acme.vbp')],
    scope: { kind: 'active' }, candidates: [], locked: false, busy: false, canBack: false,
    partial: false, grouped: true, notice: '' })
  const events = []
  createApp({ render: () => h('main', { style: 'width:480px' }, [h(Picker, { ...props,
    onChoose: choice => events.push(['choose', choice]), onCancel: () => events.push(['cancel']),
    onGo: () => events.push(['go']), onBack: () => events.push(['back']),
    onScope: value => { events.push(['scope', value]); props.scope = value },
  }), h('div', { class: 'code-viewer' }, h('textarea', { id: 'editor' }))]) }).mount('#fixture')
  window.fixture = { props, events, nextTick }
`

const electronScript = `
  const { app, BrowserWindow } = require('electron')
  app.setPath('userData', process.argv[3])
  app.whenReady().then(async () => {
    const window = new BrowserWindow({ width: 730, height: 490, useContentSize: true, show: false })
    await window.loadFile(process.argv[2])
    window.webContents.debugger.attach()
    await window.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
    const execute = (fn) => window.webContents.executeJavaScript('(' + fn + ')()')
    await execute(${JSON.stringify(String(async () => {
      const { props, events, nextTick } = window.fixture
      const select = qs('[data-testid="definition-scope"]')
      const editor = qs('#editor')
      const go = button('Ir para definição')
      const back = button('Voltar')
      const option = () => Array.from(document.querySelectorAll('[data-testid="definition-option"]'))
      editor.focus()
      expect(document.hasFocus() && document.activeElement === editor, 'foco inicial no editor')
      expect(select.tagName === 'SELECT' && select.value === 'active', 'escopo ativo inicial')
      expect(select.options[0].textContent.trim() === 'Projeto da aba ativa' && select.options[1].textContent.trim() === 'Todos os projetos', 'escopos de grupo')
      expect(select.options[2].textContent.includes('alfa') && select.options[3].textContent.includes('beta'), 'caminhos relativos nos homônimos')
      expect(go.getBoundingClientRect().top === back.getBoundingClientRect().top && go.getBoundingClientRect().top === select.getBoundingClientRect().top, 'barra de uma linha a 730 × 490')
      expect(back.disabled && option().length === 0, 'início sem histórico nem lista')
      select.selectedIndex = 3
      select.dispatchEvent(new Event('change'))
      expect(JSON.stringify(events.pop()) === '["scope",{"kind":"project","projectIndex":1}]', 'emissão do escopo C2')
      props.grouped = false
      props.locked = true
      await nextTick()
      expect(!document.querySelector('[data-testid="definition-scope"]') && go.disabled, 'projeto avulso e bloqueio')
      props.locked = false
      props.canBack = true
      await nextTick()
      back.click()
      expect(events.pop()[0] === 'back', 'ação Voltar')
      go.focus()
      go.click()
      expect(events.pop()[0] === 'go', 'ação Ir para definição')
      props.busy = true
      await nextTick()
      expect(document.querySelector('[role="status"]').textContent.includes('Buscando'), 'andamento anunciado')
      button('Cancelar busca').click()
      expect(events.pop()[0] === 'cancel', 'cancelamento durante leitura')
      expect(document.activeElement === editor, 'cancelamento da leitura restaura o editor: ' + document.activeElement.tagName)
      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      button('Cancelar busca').dispatchEvent(escape)
      expect(escape.defaultPrevented && events.pop()?.[0] === 'cancel', 'Escape cancela a busca com foco na barra')
      props.busy = false
      props.notice = 'Nenhuma definição encontrada neste escopo.'
      await nextTick()
      expect(document.querySelector('[role="status"]').textContent.includes(props.notice), 'ausência anunciada')

      function qs(selector) { return document.querySelector(selector) }
      function button(name) { return Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().startsWith(name)) }
      function expect(ok, criterion) { if (!ok) throw new Error(criterion) }
    }))});
    await execute(${JSON.stringify(String(async () => {
      const { props, nextTick } = window.fixture
      window.candidate = (id, requestId, column, projectIndex) => ({ id, requestId, declarationId: id,
        documentKey: 'a', sourceIds: ['a'], projectIndexes: [projectIndex], fileName: 'Mod.bas',
        name: '<em>Total</em>', kind: 'function', position: { lineNumber: 3, column } })
      props.notice = ''
      props.partial = true
      props.candidates = [window.candidate('col8', 10, 8, 0), window.candidate('beta', 10, 1, 1), window.candidate('col2', 10, 2, 0)]
      await nextTick()
      await nextTick()
      const [first, second] = document.querySelectorAll('[data-testid="definition-option"]')
      if (!document.querySelector('dialog:modal') || document.activeElement.getAttribute('role') !== 'listbox') throw new Error('modal e foco na lista')
      if (!first.textContent.includes('<em>Total</em>') || first.querySelector('em') || !first.textContent.includes('coluna 2') || !second.textContent.includes('coluna 8')) throw new Error('texto literal, ordenação e colunas dos empates')
      const dialog = document.querySelector('dialog')
      if (!document.getElementById(dialog.getAttribute('aria-describedby'))?.textContent.includes('incompleta')) throw new Error('aviso parcial')
    }))});
    for (const type of ['keyDown', 'keyUp']) {
      await window.webContents.debugger.sendCommand('Input.dispatchKeyEvent', {
        type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
      })
    }
    await execute(${JSON.stringify(String(async () => {
      const { props, events, nextTick } = window.fixture
      const state = [events.pop()?.[0], document.activeElement.id, !!document.querySelector('dialog:modal')]
      if (JSON.stringify(state) !== '["cancel","editor",false]' || document.querySelector('[data-testid="definition-option"]')) throw new Error('Escape fecha a lista, cancela e restaura o editor: ' + JSON.stringify(state))
      props.candidates = [window.candidate('first', 11, 2, 0), window.candidate('second', 11, 8, 0)]
      await nextTick()
      await nextTick()
      for (const key of ['ArrowDown', 'Enter']) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      if (JSON.stringify(events.pop()) !== '["choose",{"requestId":11,"candidateId":"second"}]') throw new Error('setas e Enter emitem apenas os IDs C4')
      props.candidates = [window.candidate('old', 12, 1, 0)]
      await nextTick()
      await nextTick()
      const option = () => document.querySelector('[data-testid="definition-option"]')
      const obsolete = option()
      props.candidates = [window.candidate('current', 13, 1, 0)]
      await nextTick()
      await nextTick()
      obsolete.click()
      if (events.length) throw new Error('clique obsoleto')
      option().click()
      if (JSON.stringify(events.pop()) !== '["choose",{"requestId":13,"candidateId":"current"}]') throw new Error('clique em candidato atual')
      props.candidates = [window.candidate('locked', 14, 1, 0)]
      await nextTick()
      await nextTick()
      props.locked = true
      await nextTick()
      await nextTick()
      if (document.querySelector('dialog[open]') || option()) throw new Error('bloqueio fecha a lista e remove as opções')
    }))});
    window.webContents.debugger.detach()
    app.exit(0)
  }).catch(error => { console.error(error); app.exit(1) })
`
