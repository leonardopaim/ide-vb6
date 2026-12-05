import { test } from 'node:test'
import assert from 'node:assert/strict'
import { releaseNotes } from './release-notes.mjs'

test('publica apenas a seção da tag, incluindo os subtítulos', () => {
  const log = '## 1.1.0\r\nNovo\r\n### Mudanças\r\nTeste\r\n## 1.0.0\r\nAntigo'
  assert.equal(releaseNotes('v1.1.0', ['1.1.0'], log), 'Novo\n### Mudanças\nTeste')
})

test('bloqueia versão divergente, seção ausente, duplicada ou vazia e tag inválida', () => {
  const tag = 'v1.0.0'
  const versions = ['1.0.0', '1.0.0']
  const notes = '## 1.0.0\nNotas'
  assert.throws(() => releaseNotes(tag, ['1.0.0', '0.1.0'], notes))
  assert.throws(() => releaseNotes('v01.0.0', ['01.0.0'], '## 01.0.0\nNotas'))
  for (const log of ['', '## 1.0.0\n', notes + '\n' + notes]) {
    assert.throws(() => releaseNotes(tag, versions, log))
  }
})
