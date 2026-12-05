import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { replaceSource } from '../src/main/source-replacement.ts'

test('confere a versão antes de substituir e limpa o temporário depois de conflito', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vb-replace-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'Teste.bas')
  await writeFile(path, 'original')
  const bytes = Buffer.from([0x80, 0xe7, 13, 10])
  await assert.rejects(replaceSource(path, bytes, async () => {
    assert.equal(await readFile(path, 'utf8'), 'original')
    await writeFile(path, 'externo')
    throw new Error('conflito')
  }), /conflito/)
  assert.equal(await readFile(path, 'utf8'), 'externo')
  assert.deepEqual(await readdir(root), ['Teste.bas'])
  await replaceSource(path, bytes, async () => {
    assert.equal(await readFile(path, 'utf8'), 'externo')
  })
  assert.deepEqual(await readFile(path), bytes)
  assert.deepEqual(await readdir(root), ['Teste.bas'])
})
