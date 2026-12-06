# 01 — Índice de procedimentos da aba

## Objetivo e cobertura

Extrair rotinas e posições de texto VB6 sem Vue, DOM ou acesso a disco. HU-1, FR-001, NFR-001 e NFR-003. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 1 sem dependências. Congelar C1–C4 antes de liberar 02 e 03.

Escrita exclusiva em `src/renderer/src/procedure-types.ts`, `src/renderer/src/procedure-scanner.ts` e `tests/procedure-scanner.test.ts` **(novos)**.

## Desenho e riscos

Usar `src/renderer/src/document-state.ts:83` como referência para LF e `src/renderer/src/search-engine.ts` para posições UTF-16. Seguir o padrão node:test de `tests/search-engine.test.ts`.

Separar o cabeçalho persistido do código. Nos formatos com designer, delimitar Begin/End e BeginProperty/EndProperty aninhados, respeitando strings e comentários. Em classes ignorar o bloco de metadados VERSION/BEGIN/END. Usar a seção Attribute VB_Name como ponto de recuperação quando o cabeçalho estiver incompleto. Texto sem cabeçalho também é válido. A posição de (Declarações) é a primeira linha significativa de código após os metadados, incluindo Option ou uma declaração de variável. Na ausência, usar a primeira rotina e, se não houver código, a primeira posição válida do modelo.

Percorrer instruções lógicas sem perder a localização física. Respeitar aspas duplicadas, apóstrofo, comentário Rem no início de instrução, separador dois-pontos e continuação por espaço e sublinhado fora de literal ou comentário. Não confundir := com separador. Suportar identificadores acentuados, dígitos internos, sublinhados e sufixo de tipo de função. Uma assinatura continuada deve apontar para a linha real do nome.

Reconhecer cabeçalhos no início da instrução, inclusive sem parênteses. Excluir Declare Sub/Function, Event, chamadas, End e Attribute. Preservar Get, Let e Set separadamente. Para rotina incompleta com nome, usar o próximo cabeçalho ou fim do arquivo como limite provisório. Não consumir a rotina seguinte. Na mesma linha, distinguir instruções pela coluna. Processar ramos de #If como texto e não executar expressões.

## Tarefas

- [x] T01 Escrever testes das assinaturas, exclusões, blocos incompletos e posições, incluindo a amostra de 05.
- [x] T02 Definir em C1–C4 os tipos compartilhados do renderer, os campos do scanner, as posições e o contrato de navegação.
- [x] T03 Implementar scanProcedures e conferir intervalos, duplicatas, recuperação e entradas vazias.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Private Static Sub, Public Function e três acessores de mesmo nome | Analisar texto com caixa variada | Cinco entradas independentes com categoria e modificadores | Testes de assinatura |
| Comentários, Declare, atributo, string com aspas duplicadas e Caption | Analisar | Zero rotinas falsas | Testes negativos |
| Function com nome após continuação e Sub em uma linha | Resolver coordenadas | Nome físico correto e término na própria linha quando aplicável | Testes de posição |
| Sub sem End Sub seguida de Function | Reanalisar durante digitação | Duas rotinas sem intervalos sobrepostos | Teste de recuperação |

## Encerramento

T01–T03 exigem npm test e npm run typecheck na raiz. Registrar as assinaturas exportadas no painel. 02 resolve vínculos de eventos e 03 usa somente os tipos para construir a interface. A amostra integrada de 05 volta a conferir os offsets.
