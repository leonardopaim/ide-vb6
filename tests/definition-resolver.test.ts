import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope } from 'vue'
import type { SearchSource } from '../src/shared/search.ts'
import type { SourceDocument, SourceFile, Workspace } from '../src/shared/workspace.ts'
import { resolveDefinitions } from '../src/renderer/src/definition-resolver.ts'
import { scanDefinitions, symbolAt } from '../src/renderer/src/definition-scanner.ts'
import type { DefinitionRequest, DefinitionScope, DefinitionSymbol } from '../src/renderer/src/definition-types.ts'
import { createProcedureController, stampOf } from '../src/renderer/src/procedure-controller.ts'
import { findMatches, planEdits } from '../src/renderer/src/search-engine.ts'
import { createTabSession } from '../src/renderer/src/tab-session.ts'

const active: DefinitionScope = { kind: 'active' }
const all: DefinitionScope = { kind: 'all' }
const project = (projectIndex: number): DefinitionScope => ({ kind: 'project', projectIndex })

const originText = `Attribute VB_Name = "Origem"
Option Explicit
Private saldo As Long
Private Const Taxa = 2
Private Type Pedido
    Codigo As Long
End Type
Private Enum Estado
    Aberto = 1
End Enum
Public Sub Rodar(ByVal valor As Long)
    Dim item As Pedido, total As Long
    total = valor + Taxa + saldo
    item.Codigo = total
    Call Gravar
    total = Somar(total)
    Dim cliente As ClienteVB
    total = Estado.Aberto
    Call Comum
    Debug.Print "Somar": Rem Gravar
    Debug.Print cliente.Nome
    Debug.Print Me.saldo
    Debug.Print Desconhecido.Codigo
    Debug.Print Pedido.Codigo
    Call Calculos.Gravar
    Debug.Print cliente.Dentro
End Sub`

function file(id: string, path: string, kind: SourceFile['kind'] = 'Módulo', name?: string): SourceFile {
  return { id, path: `C:/amostra/${path}`, name: name ?? path.split('/').at(-1)!, kind }
}

const origem = file('origem', 'A/Origem.bas')
const origemAlias = file('origem-alias', 'A/Origem.bas')
const calculos = file('calculos', 'A/Calculos.bas', 'Módulo', 'Calculos')
const pessoa = file('pessoa', 'A/Pessoa.cls', 'Classe', 'ClienteVB')
const comumA = file('comum-a', 'A/Comum.bas')
const comumB = file('comum-b', 'B/Comum.bas')
const unicaA = file('unica-a', 'compartilhado/Unica.bas')
const unicaB = file('unica-b', 'compartilhado/Unica.bas')
const ausente = file('ausente', 'B/Ausente.bas')

function catalog(a: SourceFile[], b: SourceFile[]): Workspace {
  return { name: 'Grupo', path: 'C:/amostra/Grupo.vbg', issues: [], projects: [
    { name: 'ProjetoA', path: 'C:/amostra/A.vbp', startup: true, files: a },
    { name: 'ProjetoB', path: 'C:/amostra/B.vbp', startup: false, files: b },
  ] }
}

function fixture() {
  const workspace = catalog([origem, calculos, pessoa, comumA, unicaA], [comumB, unicaB])
  const sources = new Map<string, SearchSource>()
  function add(source: SourceFile, text: string, documentKey = source.id) {
    sources.set(source.id, { documentKey, text })
  }

  add(origem, originText)
  add(origemAlias, originText, origem.id)
  add(calculos, 'Public Sub Gravar()\r\nEnd Sub\r\nPublic Function Somar(ByVal n As Long) As Long\rSomar = n\nEnd Function')
  add(pessoa, `Attribute VB_Name = "ClienteVB"
Property Get Nome() As Variant
End Property
Public Property Let Nome(ByVal valor As Variant)
End Property
Public Property Set Nome(ByVal valor As Object)
End Property
Friend Function Dentro() As Long
End Function`)
  add(comumA, 'Public Sub Comum()\nEnd Sub')
  add(comumB, 'Public Sub Comum()\nEnd Sub\nPrivate Sub Segredo()\nEnd Sub\nFriend Sub Amigo()\nEnd Sub')
  const sharedText = 'Public Sub Unica()\nEnd Sub\nFriend Sub Interna()\nEnd Sub'
  add(unicaA, sharedText, 'compartilhado')
  add(unicaB, sharedText, 'compartilhado')

  const reads: string[] = []
  const inspect = async (id: string): Promise<SearchSource> => {
    reads.push(id)
    const source = sources.get(id)
    if (!source) throw new Error('mensagem privada do leitor')
    return source
  }
  const session = createTabSession(async (id, interpretation): Promise<SourceDocument> => {
    const source = sources.get(id)!
    return { ...source, encoding: interpretation ?? 'Windows-1252', assumed: true, bom: false,
      revision: 'revisão de gravação', eol: 'LF' }
  })
  return { workspace, sources, add, reads, inspect, session }
}

function at(text: string, lineNumber: number, name: string, kind = origem.kind): DefinitionSymbol {
  const column = text.split('\n')[lineNumber - 1].indexOf(name) + 1
  assert.ok(column > 0, name)
  const symbol = symbolAt(text, { lineNumber, column }, kind)
  assert.ok(symbol, name)
  return symbol
}

function named(name: string, qualifier?: string): DefinitionSymbol {
  return { name, qualifier, range: { start: { lineNumber: 19, column: 10 }, end: { lineNumber: 19, column: 10 + name.length } } }
}

function requestFor(f: ReturnType<typeof fixture>, scope = active, symbol = named('Comum')): DefinitionRequest {
  const origin = f.session.tabs.find(tab => tab.key === origem.id)
  assert.ok(origin)
  return { id: 17, catalog: f.workspace, scope, symbol, stamp: stampOf(origin) }
}

function resolver(f: ReturnType<typeof fixture>, request: DefinitionRequest, options: Partial<Parameters<typeof resolveDefinitions>[1]> = {}) {
  return resolveDefinitions(request, { tabs: () => f.session.tabs, inspect: f.inspect, isCurrent: () => true, ...options })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

test('grupo da spec 05: escopos ativo, A, B e todos, com metadados e leituras exatas', async () => {
  const f = fixture()
  await f.session.open(origem)
  await f.session.open(pessoa) // O pedido tem o stamp de Origem, apesar da outra aba ativa.
  const cases = [
    [active, [0], ['calculos', 'comum-a', 'unica-a']],
    [project(0), [0], ['calculos', 'comum-a', 'unica-a']],
    [project(1), [1], ['comum-b', 'unica-b']],
    [all, [0, 1], ['calculos', 'comum-a', 'unica-a', 'comum-b', 'unica-b']],
  ] as const
  for (const [scope, projects, reads] of cases) {
    f.reads.length = 0
    const result = await resolver(f, requestFor(f, scope, at(originText, 19, 'Comum')))
    assert.equal(result.status, 'complete')
    assert.deepEqual(result.candidates.map(c => [c.projectIndexes, c.fileName, c.kind, c.position]), projects.map(i =>
      [[i], 'Comum.bas', 'sub', { lineNumber: 1, column: 12 }]))
    assert.equal(new Set(result.candidates.map(c => c.id)).size, projects.length)
    assert.deepEqual(f.reads, reads)
  }
  for (const name of ['Segredo', 'Amigo', 'saldo', 'Taxa', 'Gravar']) {
    const result = await resolver(f, requestFor(f, project(1), named(name)))
    assert.deepEqual(result.candidates, [])
  }
  assert.equal(f.session.activeTab?.file.id, pessoa.id)
})

test('grupo da spec 05: os 12 destinos e suas colunas, inclusive item.Codigo e Estado.Aberto', async () => {
  const f = fixture()
  await f.session.open(origem)
  const cases = [
    [12, 'Pedido', origem.id, 'type', 5, 14],
    [13, 'total', origem.id, 'variable', 12, 25],
    [13, 'valor', origem.id, 'parameter', 11, 24],
    [13, 'Taxa', origem.id, 'constant', 4, 15],
    [13, 'saldo', origem.id, 'variable', 3, 9],
    [14, 'item', origem.id, 'variable', 12, 9],
    [14, 'Codigo', origem.id, 'field', 6, 5],
    [15, 'Gravar', calculos.id, 'sub', 1, 12],
    [16, 'Somar', calculos.id, 'function', 3, 17],
    [17, 'ClienteVB', pessoa.id, 'component', 1, 22],
    [18, 'Estado', origem.id, 'enum', 8, 14],
    [18, 'Aberto', origem.id, 'enum-member', 9, 5],
  ] as const
  for (const [line, name, key, kind, lineNumber, column] of cases) {
    const result = await resolver(f, requestFor(f, active, at(originText, line, name)))
    assert.equal(result.status, 'complete', name)
    assert.deepEqual(result.candidates.map(c => [c.documentKey, c.kind, c.position]), [[key, kind, { lineNumber, column }]], name)
    assert.equal(result.candidates[0].requestId, 17)
  }
  for (const name of ['Somar', 'Gravar']) {
    assert.equal(symbolAt(originText, { lineNumber: 20, column: originText.split('\n')[19].indexOf(name) + 1 }, origem.kind), null)
  }
})

test('qualifica cliente, Me, tipo e módulo por VB_Name e preserva os três acessores', async () => {
  const f = fixture()
  f.add(calculos, 'Attribute VB_Name = "Calculos"\nPublic Sub Gravar()\nEnd Sub')
  await f.session.open(origem)
  const cases = [
    [21, 'Nome', ['property-get', 'property-let', 'property-set']],
    [22, 'saldo', ['variable']],
    [23, 'Codigo', []],
    [24, 'Codigo', ['field']],
    [25, 'Gravar', ['sub']],
    [26, 'Dentro', ['function']],
  ] as const
  for (const [line, name, kinds] of cases) {
    const result = await resolver(f, requestFor(f, all, at(originText, line, name)))
    assert.deepEqual(result.candidates.map(c => c.kind), kinds, name)
  }
  assert.deepEqual((await resolver(f, requestFor(f, all, named('Codigo')))).candidates, [])
})

test('aplica sombras por rotina e componente, preserva empates e visibilidade implícita por espécie', async () => {
  const f = fixture()
  const text = `Attribute VB_Name = "Origem"
Dim Total As Long
Private Sub Primeira(ByVal a As Long, _
    ByVal total As Long)
    Debug.Print TOTAL
End Sub
Sub Segunda()
    Dim total As Long
    Debug.Print total
End Sub
Sub Terceira()
    Debug.Print Total
End Sub`
  f.add(origem, text)
  f.add(calculos, `Dim Oculta As Long
Const Discreta = 1
Friend Sub Amiga()
End Sub
Sub Rotina()
End Sub
Public Total As Long
Type Registro
    Campo As Long
End Type
Enum Grupo
    Membro = 1
End Enum`)
  f.add(comumA, 'Public Sub Rotina()\nEnd Sub')
  await f.session.open(origem)
  for (const [line, target] of [[5, 4], [9, 8], [12, 2]]) {
    const name = line === 5 ? 'TOTAL' : line === 9 ? 'total' : 'Total'
    const result = await resolver(f, requestFor(f, all, at(text, line, name)))
    assert.deepEqual(result.candidates.map(c => c.position.lineNumber), [target])
  }
  for (const [name, expected] of [
    ['Oculta', []], ['Discreta', []], ['Campo', []], ['Amiga', ['sub']],
    ['Rotina', ['sub', 'sub']], ['Registro', ['type']], ['Grupo', ['enum']], ['Membro', ['enum-member']],
  ] as const) {
    const result = await resolver(f, requestFor(f, all, named(name)))
    assert.deepEqual(result.candidates.map(c => c.kind), expected, name)
  }
})

test('tipo declarado com projeto, WithEvents e parâmetro resolvem membros; tipo ambíguo ou tardio não resolve', async () => {
  const f = fixture()
  const text = `Private WithEvents cliente As ProjetoA.ClienteVB
Sub Usar(ByVal conta As ClienteVB)
    Dim tarde As Object
    Debug.Print cliente.Nome
    Debug.Print conta.Nome
    Debug.Print tarde.Nome
End Sub`
  f.add(origem, text)
  await f.session.open(origem)
  assert.equal((await resolver(f, requestFor(f, active, at(text, 4, 'cliente')))).candidates[0].kind, 'variable')
  for (const [line, count] of [[4, 3], [5, 3], [6, 0]]) {
    assert.equal((await resolver(f, requestFor(f, active, at(text, line, 'Nome')))).candidates.length, count)
  }
  f.add(calculos, 'Public Type ClienteVB\nNome As Long\nEnd Type')
  assert.deepEqual((await resolver(f, requestFor(f, active, at(text, 5, 'Nome')))).candidates, [])
})

test('aliases convergem mesmo com ID repetido e rascunho reinterpretado de aba conhecida por outra referência', async () => {
  const f = fixture()
  const alternate = file('unica-fora', 'alias/Outro.bas')
  f.add(alternate, 'Public Sub VersãoDisco()\nEnd Sub', 'compartilhado')
  f.workspace.projects[1].files.push(unicaA)
  await f.session.open(origem)
  const open = (await f.session.open(alternate))!
  await f.session.reopen(open, 'UTF-8')
  const draft = 'Public Sub Única()\nEnd Sub'
  open.document.applyChanges(draft, [{ range: { startLineNumber: 1, endLineNumber: 1 }, text: draft.split('\n')[0] }], 1, 2)
  const scans: string[] = []
  const result = await resolver(f, requestFor(f, all, named('ÚNICA')), {
    scan: input => { scans.push(input.stamp.key); return scanDefinitions(input) },
  })
  assert.equal(result.status, 'complete')
  assert.equal(scans.filter(key => key === 'compartilhado').length, 1)
  assert.equal(f.reads.filter(id => id === unicaA.id).length, 1)
  assert.equal(result.candidates.length, 1)
  const [candidate] = result.candidates
  assert.deepEqual(candidate.sourceIds, [unicaA.id, unicaB.id])
  assert.deepEqual(candidate.projectIndexes, [0, 1])
  assert.equal(candidate.name, 'Única')
  assert.deepEqual(candidate.destination, { kind: 'open', stamp: stampOf(open) })
  assert.equal(open.document.encoding, 'UTF-8')
  assert.equal(open.document.dirty, true)
})

test('ativo segue o ID original da aba e Friend só conserva o projeto de origem', async () => {
  const f = fixture()
  f.workspace.projects[1].files.unshift(origemAlias)
  const tab = (await f.session.open(origemAlias))!
  assert.equal(await f.session.open(origem), tab)
  assert.deepEqual(tab.ids, [origemAlias.id, origem.id])
  const result = await resolver(f, requestFor(f))
  assert.deepEqual(result.candidates.map(c => c.projectIndexes), [[1]])
  assert.deepEqual(f.reads, [comumB.id, unicaB.id])
  const friend = await resolver(f, requestFor(f, all, named('Interna')))
  assert.deepEqual(friend.candidates.map(c => [c.sourceIds, c.projectIndexes]), [[[unicaB.id], [1]]])
  const privateOtherProject = await resolver(f, requestFor(f, project(0), named('saldo')))
  assert.deepEqual(privateOtherProject.candidates, [])
})

test('arquivo fechado guarda instantâneo lógico e usa stamp zero em consulta; falha fica parcial com zero ou um destino', async () => {
  const f = fixture()
  f.workspace.projects[1].files.push(ausente)
  await f.session.open(origem)
  const scans: Parameters<typeof scanDefinitions>[0][] = []
  const result = await resolver(f, requestFor(f, all, named('gRaVaR')), {
    scan: input => { scans.push(input); return scanDefinitions(input) },
  })
  assert.equal(result.status, 'partial')
  assert.equal(result.candidates.length, 1)
  assert.deepEqual(scans.find(input => input.stamp.key === calculos.id)?.stamp,
    { key: calculos.id, generation: 0, editVersion: 0 })
  assert.deepEqual(result.candidates[0].destination, { kind: 'closed',
    text: 'Public Sub Gravar()\nEnd Sub\nPublic Function Somar(ByVal n As Long) As Long\nSomar = n\nEnd Function' })
  assert.deepEqual(result.failures.map(failure => [failure.sourceId, failure.fileName]), [[ausente.id, 'Ausente.bas']])
  assert.ok(!JSON.stringify(result.failures).includes('mensagem privada do leitor'))
  const empty = await resolver(f, requestFor(f, all, named('Inexistente')))
  assert.equal(empty.status, 'partial')
  assert.deepEqual(empty.candidates, [])
})

test('projeto inválido e aba sem ID original no catálogo cancelam sem leitura', async () => {
  const f = fixture()
  await f.session.open(origem)
  for (const index of [-1, 2, 0.5, NaN]) {
    assert.equal((await resolver(f, requestFor(f, project(index)))).status, 'cancelled')
  }
  f.workspace.projects[0].files.shift()
  assert.equal((await resolver(f, requestFor(f))).status, 'cancelled')
  assert.deepEqual(f.reads, [])
})

test('uma leitura tardia não produz candidatos nem inicia outro arquivo após cancelamento', async () => {
  const f = fixture()
  await f.session.open(origem)
  const started = deferred<void>()
  const pending = deferred<SearchSource>()
  let current = true
  const reads: string[] = []
  const result = resolver(f, requestFor(f), {
    isCurrent: () => current,
    inspect(id) { reads.push(id); started.resolve(); return pending.promise },
  })
  await started.promise
  current = false
  pending.resolve(f.sources.get(calculos.id)!)
  assert.deepEqual(await result, { requestId: 17, status: 'cancelled', candidates: [], failures: [] })
  assert.deepEqual(reads, [calculos.id])
})

test('campo de outro Type não oculta componente usado como qualificador', async () => {
  const f = fixture()
  const text = `Private Type Registro
    ClienteVB As Long
End Type
Sub Usar()
    Debug.Print ClienteVB.Nome
End Sub`
  f.add(origem, text)
  await f.session.open(origem)
  const result = await resolver(f, requestFor(f, active, at(text, 5, 'Nome')))
  assert.deepEqual(result.candidates.map(c => c.kind), ['property-get', 'property-let', 'property-set'])
})

test('cadeia e referência de With sem receptor explícito não saltam para homônimo', async () => {
  const f = fixture()
  const text = `Sub Usar()
    Debug.Print parte.ClienteVB.Nome
    With parte
        Debug.Print .Nome
    End With
End Sub`
  f.add(origem, text)
  f.add(calculos, 'Public Sub Nome()\nEnd Sub')
  await f.session.open(origem)
  for (const line of [2, 4]) {
    const result = await resolver(f, requestFor(f, active, at(text, line, 'Nome')))
    assert.equal(result.status, 'complete')
    assert.deepEqual(result.candidates, [])
  }
})

test('mesmo nome e mesmo caminho com chaves físicas diferentes preservam os dois destinos', async () => {
  const f = fixture()
  const another = { ...comumB, path: comumA.path }
  f.workspace.projects[1].files[0] = another
  await f.session.open(origem)
  const result = await resolver(f, requestFor(f, all))
  assert.deepEqual(result.candidates.map(c => c.documentKey), [comumA.id, comumB.id])
  assert.equal(new Set(result.candidates.map(c => c.id)).size, 2)
})

test('CS-4: 100 chaves físicas com aliases, uma análise por chave e zero em 100 movimentos', async t => {
  const f = fixture()
  const origin = (await f.session.open(origem))!
  const extra = Array.from({ length: 99 }, (_, index) => {
    const source = file(`modulo-${index}`, `A/Modulo${index}.bas`)
    const alias = file(`alias-${index}`, `Compartilhado/Modulo${index}.bas`)
    const text = `Public Sub Alvo${index}()\nEnd Sub`
    f.add(source, text)
    f.add(alias, text, source.id)
    return { source, alias }
  })
  f.workspace.projects[0].files = [origem, ...extra.map(({ source }) => source)]
  f.workspace.projects[1].files = extra.slice(0, 4).map(({ alias }) => alias)
  // Um alias já conhecido pula o leitor; os demais convergem pela chave devolvida pelo IPC.
  await f.session.open(extra[0].source)
  await f.session.open(extra[0].alias)
  f.session.activate(origin.key)
  const counts = new Map<string, number>()
  const scan: typeof scanDefinitions = input => {
    const key = input.stamp.key
    counts.set(key, (counts.get(key) ?? 0) + 1)
    return scanDefinitions(input)
  }
  const scope = effectScope()
  t.after(() => scope.stop())
  const procedures = scope.run(() => createProcedureController({
    tabs: () => f.session.tabs, active: () => f.session.activeTab, viewer: () => undefined, locked: () => false,
  }))!
  for (let i = 0; i < 100; i++) {
    procedures.cursor({ stamp: stampOf(origin), position: { lineNumber: 1 + i % 26, column: 1 } })
  }
  assert.equal(counts.size, 0)
  assert.equal(f.reads.length, 0)

  const result = await resolver(f, requestFor(f, all, named('Alvo0')), { scan })
  assert.equal(result.status, 'complete')
  assert.deepEqual(result.candidates.map(c => c.projectIndexes), [[0, 1]])
  assert.equal(counts.size, 100)
  assert.ok([...counts.values()].every(count => count === 1))
  assert.equal(f.reads.length, 101)
  assert.ok(!f.reads.includes(extra[0].source.id) && !f.reads.includes(extra[0].alias.id))
})

test('CS-4: uma invalidação enfileirada na primeira análise impede a leitura do documento seguinte', async () => {
  const f = fixture()
  await f.session.open(origem)
  const scanned: string[] = []
  let current = true
  const result = await resolver(f, requestFor(f, all), {
    isCurrent: () => current,
    scan: input => {
      scanned.push(input.stamp.key)
      queueMicrotask(() => { current = false })
      return scanDefinitions(input)
    },
  })
  assert.equal(result.status, 'cancelled')
  assert.deepEqual(result.candidates, [])
  assert.deepEqual(scanned, [origem.id])
  assert.deepEqual(f.reads, [])
})

test('edição, substituição, nova aba, reinterpretação e troca de catálogo invalidam leituras pendentes', async t => {
  for (const scenario of ['edição', 'substituição', 'nova aba', 'reinterpretação', 'catálogo'] as const) {
    await t.test(scenario, async () => {
      const f = fixture()
      const tab = (await f.session.open(origem))!
      let currentCatalog = f.workspace
      const request = requestFor(f)
      const pending = deferred<SearchSource>()
      const started = deferred<void>()
      const reads: string[] = []
      const result = resolver(f, request, {
        isCurrent: () => currentCatalog === request.catalog,
        inspect(id) { reads.push(id); started.resolve(); return pending.promise },
      })
      await started.promise
      switch (scenario) {
        case 'edição':
          tab.document.applyChanges(originText.replace('Call Comum', 'Call Outro'), [], 1, 2)
          break
        case 'substituição': {
          const query = { term: 'Comum', matchCase: true, wholeWord: true, projectIndex: null }
          const plan = planEdits(tab.document.text, findMatches(tab.document.text, query), 'Outro')
          assert.equal(plan.edits.length, 1)
          tab.document.applyChanges(plan.after, [], 1, 2)
          break
        }
        case 'nova aba':
          assert.ok(f.session.close(tab))
          await f.session.open(origem)
          break
        case 'reinterpretação':
          await f.session.reopen(tab, 'UTF-8')
          break
        case 'catálogo':
          currentCatalog = { ...currentCatalog }
          break
      }
      pending.resolve(f.sources.get(calculos.id)!)
      assert.deepEqual(await result, { requestId: 17, status: 'cancelled', candidates: [], failures: [] })
      assert.deepEqual(reads, [calculos.id])
    })
  }
})

test('edição em destino já analisado cancela sem devolver sua posição antiga', async () => {
  const f = fixture()
  await f.session.open(origem)
  const target = (await f.session.open(calculos))!
  const started = deferred<void>()
  const pending = deferred<SearchSource>()
  const result = resolver(f, requestFor(f, all, named('Gravar')), {
    inspect(id) {
      if (id !== comumA.id) return f.inspect(id)
      started.resolve()
      return pending.promise
    },
  })
  await started.promise
  target.document.applyChanges(target.document.text.replace('Gravar', 'Guardar'), [], 1, 2)
  pending.resolve(f.sources.get(comumA.id)!)
  assert.equal((await result).status, 'cancelled')
  assert.deepEqual((await result).candidates, [])
})

test('alias aberto durante a inspeção usa imediatamente o rascunho da aba', async () => {
  const f = fixture()
  await f.session.open(origem)
  const started = deferred<void>()
  const pending = deferred<SearchSource>()
  const result = resolver(f, requestFor(f, all, named('Rascunho')), {
    inspect(id) {
      if (id !== unicaA.id) return f.inspect(id)
      started.resolve()
      return pending.promise
    },
  })
  await started.promise
  const opened = (await f.session.open(unicaB))!
  opened.document.applyChanges(opened.document.text.replace('Unica', 'Rascunho'), [], 1, 2)
  pending.resolve(f.sources.get(unicaA.id)!)
  const resolved = await result
  assert.deepEqual(resolved.candidates.map(c => [c.name, c.destination]), [
    ['Rascunho', { kind: 'open', stamp: stampOf(opened) }],
  ])
})
