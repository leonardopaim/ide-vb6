import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validSubject } from './check-commits.mjs'

test('aceita escopo opcional, mudança incompatível e mensagem em português', () => {
  for (const title of ['feat: adiciona abas', 'fix(ipc): valida revisão', 'feat(api)!: muda retorno']) {
    assert.ok(validSubject(title))
  }
})

test('recusa tipo desconhecido, escopo vazio e descrição ausente', () => {
  for (const title of ['arruma arquivos', 'misc: alteração', 'fix(): erro', 'fix:  ', 'docs:guia']) {
    assert.equal(validSubject(title), false)
  }
})
