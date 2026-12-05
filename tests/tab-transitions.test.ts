import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import type { OpenTab } from '../src/renderer/src/tab-session.ts'
import { prepareDeparture } from '../src/renderer/src/tab-transitions.ts'
import { saveTabs } from '../src/renderer/src/save-tabs.ts'

async function fixture() {
  const session = createTabSession(async id => ({
    text: id, documentKey: id, revision: id, encoding: 'Windows-1252', bom: false, assumed: true, eol: 'none',
  }))
  for (const id of ['A', 'B', 'C']) {
    await session.open({ id, path: id + '.bas', name: id, kind: 'Módulo' })
  }
  return session
}

function edit(tab: OpenTab) {
  const draft = tab.document
  draft.applyChanges(draft.text + '!', [], draft.editVersion, draft.editVersion + 1)
}

const unexpected = async (): Promise<never> => assert.fail('Ação inesperada')

test('sair sem pendências ou fechar uma aba limpa dispensa confirmação', async () => {
  const { tabs } = await fixture()
  assert.equal(await prepareDeparture(tabs, unexpected, unexpected), true)
  edit(tabs[0])
  assert.equal(await prepareDeparture([tabs[1]], unexpected, unexpected), true)
  assert.equal(await prepareDeparture([tabs[0]], async () => 'cancel', unexpected), false)
  assert.equal(tabs[0].document.dirty, true)
})

test('uma única lista inclui só as alteradas e adia descarte até confirmar o destino', async () => {
  const session = await fixture()
  const { tabs } = session
  edit(tabs[0])
  edit(tabs[2])
  let prompts = 0
  const allowed = await prepareDeparture(tabs, async dirty => {
    prompts++
    assert.deepEqual(dirty.map(tab => tab.key), ['A', 'C'])
    return 'discard'
  }, unexpected)
  assert.equal(allowed, true)
  assert.equal(prompts, 1)
  assert.deepEqual(session.tabs.map(tab => tab.document.text), ['A!', 'B', 'C!'])
  assert.equal(session.activeKey, 'C')
})

test('a falha parcial impede saída e a nova tentativa envia só a pendência', async () => {
  const { tabs } = await fixture()
  tabs.forEach(edit)
  const sent: string[] = []
  const save = async (dirty: readonly OpenTab[]) => {
    await saveTabs(dirty, async ({ id }) => {
      sent.push(id)
      if (sent.length === 2) return { ok: false, code: 'conflict', message: 'Externo' }
      return { ok: true, revision: 'ok', written: true, eol: 'none' }
    })
  }
  assert.equal(await prepareDeparture(tabs, async () => 'save', save), false)
  assert.deepEqual(tabs.map(tab => tab.document.dirty), [false, true, false])
  assert.equal(await prepareDeparture(tabs, async () => 'save', save), true)
  assert.deepEqual(sent, ['A', 'B', 'C', 'B'])
})

test('uma gravação pendente ou edição nova em outra aba bloqueia a saída', async () => {
  const { tabs } = await fixture()
  edit(tabs[0])
  const allowed = await prepareDeparture(tabs, async () => 'save', async dirty => {
    await saveTabs(dirty, async () => {
      assert.equal(await prepareDeparture(tabs, unexpected, unexpected), false)
      edit(tabs[2])
      return { ok: true, revision: 'r2', written: true, eol: 'none' }
    })
  })
  assert.equal(allowed, false)
  assert.equal(tabs[2].document.dirty, true)
})

test('não descarta uma versão posterior à exibida no diálogo', async () => {
  const { tabs } = await fixture()
  edit(tabs[0])
  assert.equal(await prepareDeparture(tabs, async () => {
    edit(tabs[0])
    return 'discard'
  }, unexpected), false)
})

test('desfazer a edição rejeitada remove o erro e permite salvar as outras abas na saída', async () => {
  const { tabs } = await fixture()
  edit(tabs[0])
  await saveTabs(tabs, async () => ({ ok: false, code: 'unrepresentable', message: 'Inválido' }))
  tabs[0].document.applyChanges('A', [], 1, 0, true)
  assert.equal(tabs[0].document.failure, undefined)
  edit(tabs[1])
  assert.equal(await prepareDeparture(tabs, async () => 'save', async dirty => {
    await saveTabs(dirty, async () => ({ ok: true, revision: 'ok', written: true, eol: 'none' }))
  }), true)
})
