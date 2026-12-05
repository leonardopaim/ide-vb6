import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chmod, link, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { SourceStore } from '../src/main/source-store.ts'
import type { SaveRequest, SaveResult } from '../src/shared/workspace.ts'

test('a chave agrupa referências ao mesmo destino durante a vida do catálogo', async (context) => {
  const { root, path, replace } = await fixture(context)
  const other = join(root, 'lib', 'Modulo.bas')
  await mkdir(dirname(other))
  await writeFile(other, 'base')
  const store = new SourceStore(replace)
  const first = await store.read('a', path)
  const alias = await store.read('b', path)
  assert.ok(first.documentKey)
  assert.equal(first.documentKey, alias.documentKey)
  assert.notEqual(first.documentKey, (await store.read('c', other)).documentKey)
  assert.notEqual(first.documentKey, (await new SourceStore(replace).read('a', path)).documentKey)
  successful(await store.save({ id: 'a', revision: first.revision, text: 'salvo' }))
  assert.equal((await store.read('b', path, 'UTF-8')).documentKey, first.documentKey)
})

test('inspeciona IDs do mesmo destino sem substituir a revisão nem a interpretação da aba aberta', async (context) => {
  const original = Buffer.from('ç\r\nB\nC\r', 'utf8')
  const { path, replace, writes } = await fixture(context, original)
  const store = new SourceStore(replace)
  const opened = await store.read('source', path, 'UTF-8')
  const expected = { documentKey: opened.documentKey, text: 'Ã§\r\nB\nC\r' }

  assert.equal(opened.text, 'ç\r\nB\nC\r')
  assert.deepEqual(await store.inspectSource('source', path), expected)
  assert.deepEqual(await store.inspectSource('alias', path), expected)
  expectFailure(await store.save({ id: 'alias', revision: opened.revision, text: 'novo' }), 'forbidden')
  assert.deepEqual(await readFile(path), original)
  assert.equal(writes.length, 0)

  const text = 'çá\r\nB\nC\r'
  assert.equal(successful(await store.save({ id: 'source', revision: opened.revision, text })).written, true)
  assert.deepEqual(await readFile(path), Buffer.from(text, 'utf8'))
  assert.deepEqual(await store.inspectSource('alias', path), { ...expected, text: 'Ã§Ã¡\r\nB\nC\r' })
})

test('compartilha a chave da primeira inspeção com a abertura sem conceder revisão ao fonte fechado', async (context) => {
  const { path, replace, writes } = await fixture(context, Buffer.from('\uFEFFA\r\nB\nC\r', 'utf8'))
  const store = new SourceStore(replace)
  const inspected = await store.inspectSource('source', path)

  assert.ok(inspected.documentKey)
  assert.deepEqual(inspected, { documentKey: inspected.documentKey, text: 'A\r\nB\nC\r' })
  expectFailure(await store.save({ id: 'source', revision: inspected.documentKey, text: 'novo' }), 'forbidden')
  assert.equal(writes.length, 0)
  assert.equal((await store.read('source', path)).documentKey, inspected.documentKey)
})

test('preserva o conflito da revisão anterior quando a inspeção vê uma edição externa', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const store = new SourceStore(replace)
  const opened = await store.read('source', path)
  await writeFile(path, 'fora')

  assert.deepEqual(await store.inspectSource('source', path), { documentKey: opened.documentKey, text: 'fora' })
  expectFailure(await store.save({ id: 'source', revision: opened.revision, text: 'novo' }), 'conflict')
  assert.equal(await readFile(path, 'utf8'), 'fora')
  assert.equal(writes.length, 0)
})

test('isola a inspeção e a revisão anterior após substituir a instância do catálogo', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const opened = await new SourceStore(replace).read('source', path)
  const nextCatalog = new SourceStore(replace)
  const inspected = await nextCatalog.inspectSource('source', path)

  assert.notEqual(inspected.documentKey, opened.documentKey)
  expectFailure(await nextCatalog.save({ id: 'source', revision: opened.revision, text: 'novo' }), 'forbidden')
  assert.equal(writes.length, 0)
})

test('continua a inspeção após rejeitar um fonte ausente e outro com codificação inválida', async (context) => {
  const { root, path, replace } = await fixture(context)
  const store = new SourceStore(replace)
  const invalid = join(root, 'Invalido.cls')
  // O BOM obriga a decodificação UTF-8, mas a sequência seguinte está truncada.
  await writeFile(invalid, Buffer.from([0xef, 0xbb, 0xbf, 0xc3]))

  await assert.rejects(store.inspectSource('missing', join(root, 'Ausente.bas')))
  await assert.rejects(store.inspectSource('invalid', invalid))
  assert.equal((await store.inspectSource('source', path)).text, 'base')
})

test('salva revisões sucessivas, preserva BOM e quebras, e dispensa escrita sem mudança', async (context) => {
  const { path, replace, writes } = await fixture(context, Buffer.from('\uFEFFA\r\nB\nC\r', 'utf8'))
  const store = new SourceStore(replace)
  const first = await store.read('source', path)
  assert.deepEqual(first, {
    documentKey: first.documentKey,
    text: 'A\r\nB\nC\r', encoding: 'UTF-8', bom: true, assumed: false, eol: 'mixed', revision: first.revision,
  })
  assert.ok(first.revision)
  assert.deepEqual(await store.save({ id: 'source', revision: first.revision, text: first.text }), {
    ok: true, revision: first.revision, written: false, eol: 'mixed',
  })
  assert.equal(writes.length, 0)

  const second = successful(await store.save({ id: 'source', revision: first.revision, text: 'Ã\r\nB\nC\r' }))
  assert.equal(second.written, true)
  assert.equal(second.eol, 'mixed')
  assert.notEqual(second.revision, first.revision)
  assert.deepEqual(await readFile(path), Buffer.from('efbbbfc3830d0a420a430d', 'hex'))

  expectFailure(await store.save({ id: 'source', revision: first.revision, text: 'antigo' }), 'conflict')
  const third = successful(await store.save({ id: 'source', revision: second.revision, text: 'Ã\nB' }))
  assert.equal(third.eol, 'LF')
  assert.notEqual(third.revision, second.revision)
  assert.deepEqual(await readFile(path), Buffer.from('\uFEFFÃ\nB', 'utf8'))
  assert.equal(writes.length, 2)
})

test('rejeita texto incompatível com a interpretação e mantém a revisão disponível', async (context) => {
  const { path, replace, writes } = await fixture(context, Buffer.from([0xc3, 0xa7]))
  const store = new SourceStore(replace)
  const first = await store.read('source', path)
  assert.equal(first.text, 'Ã§')
  const failure = expectFailure(await store.save({ id: 'source', revision: first.revision, text: 'A\r\nB😀' }),
    'unrepresentable')
  assert.equal(failure.line, 2)
  assert.equal(failure.column, 2)
  assert.equal(writes.length, 0)
  assert.deepEqual(await readFile(path), Buffer.from([0xc3, 0xa7]))

  const reopened = await store.read('source', path, 'UTF-8')
  assert.equal(reopened.text, 'ç')
  expectFailure(await store.save({ id: 'source', revision: first.revision, text: 'antigo' }), 'conflict')
  successful(await store.save({ id: 'source', revision: reopened.revision, text: 'çá' }))
  assert.deepEqual(await readFile(path), Buffer.from('çá', 'utf8'))
})

test('vincula a revisão ao ID, à leitura do destino e à instância do catálogo', async (context) => {
  const { root, path, replace, writes } = await fixture(context)
  const otherPath = join(root, 'Outro.cls')
  await writeFile(otherPath, 'base')
  const current = new SourceStore(replace)
  const document = await current.read('source', path)
  const request = { id: 'source', revision: document.revision, text: 'novo' }
  expectFailure(await current.save({ ...request, id: 'unread' }), 'forbidden')
  await current.read('other', otherPath)
  expectFailure(await current.save({ ...request, id: 'other' }), 'conflict')
  const injectedPath = { ...request, path: otherPath }
  expectFailure(await current.save(injectedPath), 'invalid')
  expectFailure(await current.save({ ...request, text: 1 } as unknown as SaveRequest), 'invalid')
  expectFailure(await current.save(null as unknown as SaveRequest), 'invalid')

  const nextCatalog = new SourceStore(replace)
  expectFailure(await nextCatalog.save(request), 'forbidden')
  const nextDocument = await nextCatalog.read('source', otherPath)
  expectFailure(await nextCatalog.save(request), 'conflict')
  await current.read('source', otherPath)
  expectFailure(await current.save(request), 'conflict')
  assert.equal(writes.length, 0)
  assert.equal(await readFile(path, 'utf8'), 'base')
  assert.equal(await readFile(otherPath, 'utf8'), 'base')
  successful(await nextCatalog.save({ ...request, revision: nextDocument.revision }))
  assert.equal(await readFile(otherPath, 'utf8'), 'novo')
})

test('preserva o original se o callback revoga o catálogo durante um salvamento pendente', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const entered = deferred()
  const proceed = deferred()
  let active: SourceStore
  const previous = new SourceStore(async (target, bytes, check) => {
    entered.resolve()
    await proceed.promise
    await replace(target, bytes, async () => {
      await check()
      if (active !== previous) throw Object.assign(new Error('O catálogo mudou.'), { code: 'forbidden' })
    })
  })
  active = previous
  const { revision } = await previous.read('source', path)
  const request = { id: 'source', revision, text: 'antigo' }
  const pending = previous.save(request)
  await entered.promise
  active = new SourceStore(replace)
  proceed.resolve()

  expectFailure(await pending, 'forbidden')
  expectFailure(await active.save(request), 'forbidden')
  assert.equal(writes.length, 0)
  assert.equal(await readFile(path, 'utf8'), 'base')
})

test('recusa manifestos, recursos e diretórios como destinos de leitura editável', async (context) => {
  const { root, replace, writes } = await fixture(context)
  const store = new SourceStore(replace)
  const paths = [join(root, 'Projeto.vbp'), join(root, 'Form.frx'), join(root, 'Diretorio.bas')]
  await writeFile(paths[0], 'manifesto')
  await writeFile(paths[1], 'recurso')
  await mkdir(paths[2])
  for (const path of paths) await assert.rejects(store.read('source', path))
  expectFailure(await store.save({ id: 'source', revision: 'opaca', text: 'novo' }), 'forbidden')
  assert.equal(writes.length, 0)
})

test('serializa dois pedidos para a mesma revisão e só o primeiro escreve', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const entered = deferred()
  const proceed = deferred()
  const store = new SourceStore(async (target, bytes, check) => {
    entered.resolve()
    await proceed.promise
    await replace(target, bytes, check)
  })
  const { revision } = await store.read('source', path)
  const first = store.save({ id: 'source', revision, text: 'vencedor' })
  await entered.promise
  const second = store.save({ id: 'source', revision, text: 'antigo' })
  proceed.resolve()

  assert.equal(successful(await first).written, true)
  expectFailure(await second, 'conflict')
  assert.deepEqual(writes, ['vencedor'])
  assert.equal(await readFile(path, 'utf8'), 'vencedor')
})

test('serializa hard links e invalida a revisão do alias mesmo quando a substituição separa os nomes', async (context) => {
  const { root, path, replace, writes } = await fixture(context)
  const alias = join(root, 'Alias.bas')
  await link(path, alias)
  const entered = deferred()
  const proceed = deferred()
  const store = new SourceStore(async (target, bytes, check) => {
    entered.resolve()
    await proceed.promise
    await replace(target, bytes, check)
  })
  const first = await store.read('source', path)
  const second = await store.read('alias', alias)
  const winner = store.save({ id: 'source', revision: first.revision, text: 'novo' })
  await entered.promise
  const loser = store.save({ id: 'alias', revision: second.revision, text: 'obsoleto' })
  proceed.resolve()

  successful(await winner)
  expectFailure(await loser, 'conflict')
  assert.deepEqual(writes, ['novo'])
  assert.equal(await readFile(path, 'utf8'), 'novo')
  assert.equal(await readFile(alias, 'utf8'), 'base')
})

test('usa o caminho canônico e revalida um redirecionamento na conferência do callback', async (context) => {
  const { root, path, replace, writes } = await fixture(context)
  const redirected = join(root, 'Outro')
  const original = join(root, 'Original')
  const linkPath = join(root, 'Atalho')
  await mkdir(redirected)
  await mkdir(original)
  const actualPath = join(original, 'Modulo.bas')
  const otherPath = join(redirected, 'Modulo.bas')
  await rename(path, actualPath)
  await writeFile(otherPath, 'base')
  try {
    await symlink(original, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM') throw error
    context.skip('O ambiente Windows não permite criar uma junção para o teste.')
    return
  }
  const store = new SourceStore(async (target, bytes, check) => {
    assert.equal(target, await realpath(actualPath))
    await rm(linkPath)
    await symlink(redirected, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
    await replace(target, bytes, check)
  })

  const { revision } = await store.read('source', join(linkPath, 'Modulo.bas'))
  expectFailure(await store.save({ id: 'source', revision, text: 'novo' }), 'conflict')
  assert.equal(await readFile(actualPath, 'utf8'), 'base')
  assert.equal(await readFile(otherPath, 'utf8'), 'base')
  assert.equal(writes.length, 0)
})

test('preserva alterações externas de mesmo tamanho e a ausência de um destino removido', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const store = new SourceStore(replace)
  const first = await store.read('source', path)
  await writeFile(path, 'fora')
  expectFailure(await store.save({ id: 'source', revision: first.revision, text: 'novo' }), 'conflict')
  expectFailure(await store.save({ id: 'source', revision: first.revision, text: first.text }), 'conflict')
  assert.equal(await readFile(path, 'utf8'), 'fora')

  const second = await store.read('source', path)
  await rm(path)
  expectFailure(await store.save({ id: 'source', revision: second.revision, text: 'novo' }), 'conflict')
  await assert.rejects(readFile(path), { code: 'ENOENT' })
  assert.equal(writes.length, 0)
})

test('detecta arquivo substituído por outro de bytes idênticos depois da conferência inicial', async (context) => {
  const { root, path, replace, writes } = await fixture(context)
  const external = join(root, 'Externo.bas')
  await writeFile(external, 'base')
  const store = new SourceStore(async (target, bytes, check) => {
    await rename(external, target)
    await replace(target, bytes, check)
  })
  const { revision } = await store.read('source', path)
  expectFailure(await store.save({ id: 'source', revision, text: 'novo' }), 'conflict')
  assert.equal(await readFile(path, 'utf8'), 'base')
  assert.equal(writes.length, 0)
})

test('detecta conteúdo externo diferente escrito dentro do callback', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const store = new SourceStore(async (target, bytes, check) => {
    await writeFile(target, 'fora')
    await replace(target, bytes, check)
  })
  const { revision } = await store.read('source', path)
  expectFailure(await store.save({ id: 'source', revision, text: 'novo' }), 'conflict')
  assert.equal(await readFile(path, 'utf8'), 'fora')
  assert.equal(writes.length, 0)
})

test('check sinaliza conflito ao callback quando removem o destino durante a substituição', async (context) => {
  const { path } = await fixture(context)
  let checkError: unknown
  const store = new SourceStore(async (target, _bytes, check) => {
    await rm(target)
    try {
      await check()
    } catch (error) {
      checkError = error
      throw error
    }
  })
  const { revision } = await store.read('source', path)
  expectFailure(await store.save({ id: 'source', revision, text: 'novo' }), 'conflict')
  assert.ok(checkError instanceof Error)
  assert.equal((checkError as NodeJS.ErrnoException).code, 'conflict')
  await assert.rejects(readFile(path), { code: 'ENOENT' })
})

test('trata acesso negado e falha após check, preservando bytes e revisão para nova tentativa', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const errors = ['EACCES', 'EIO']
  const store = new SourceStore(async (target, bytes, check) => {
    const code = errors.shift()
    if (code) {
      await check()
      throw Object.assign(new Error('Falha induzida antes da substituição'), { code })
    }
    await replace(target, bytes, check)
  })
  const { revision } = await store.read('source', path)
  const request = { id: 'source', revision, text: 'novo' }
  expectFailure(await store.save(request), 'forbidden')
  assert.equal(await readFile(path, 'utf8'), 'base')
  expectFailure(await store.save(request), 'io')
  assert.equal(await readFile(path, 'utf8'), 'base')
  assert.equal(writes.length, 0)
  successful(await store.save(request))
  assert.equal(await readFile(path, 'utf8'), 'novo')
})

test('recusa um destino somente leitura e aceita nova tentativa após restaurar a permissão', async (context) => {
  const { path, replace, writes } = await fixture(context)
  const store = new SourceStore(replace)
  const { revision } = await store.read('source', path)
  const request = { id: 'source', revision, text: 'novo' }
  await chmod(path, 0o444)
  try {
    expectFailure(await store.save(request), 'forbidden')
    assert.equal(await readFile(path, 'utf8'), 'base')
    assert.equal(writes.length, 0)
  } finally {
    await chmod(path, 0o644)
  }
  successful(await store.save(request))
  assert.equal(await readFile(path, 'utf8'), 'novo')
})

function successful(result: SaveResult) {
  if (!result.ok) assert.fail(`${result.code}: ${result.message}`)
  return result
}

function expectFailure(result: SaveResult, code: Extract<SaveResult, { ok: false }>['code']) {
  assert.equal(result.ok, false)
  assert.equal(result.code, code)
  assert.ok(result.message)
  return result
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((complete) => { resolve = complete })
  return { promise, resolve }
}

async function fixture(context: TestContext, bytes = Buffer.from('base')) {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-store-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'Modulo.bas')
  const writes: string[] = []
  await writeFile(path, bytes)

  const replace: ConstructorParameters<typeof SourceStore>[0] = async (target, content, check) => {
    const temporary = join(dirname(target), `${randomUUID()}.tmp`)
    await writeFile(temporary, content, { flag: 'wx' })
    try {
      await check()
      await rename(temporary, target)
      writes.push(content.toString())
    } finally {
      await rm(temporary, { force: true })
    }
  }
  return { root, path, replace, writes }
}
