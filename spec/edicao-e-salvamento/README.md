# Edição e salvamento de fontes VB6

## Painel de execução

**Próxima etapa — concluída. As quatro specs passaram no QA integrado.**

| Etapa | Status | Tarefas | Testes da etapa |
| --- | --- | --- | --- |
| 1 · Formato e contratos | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Gravação e editor | 🟢 | **6** · 01:🟢 · 02:🟢 · 03:🟢 · 04:🟢 · 05:🟢 · 06:🟢 | 🟢 3/3 |
| 3 · QA e documentação | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

| Situação | Specs e ação |
| --- | --- |
| Validadas | 01, 02, 03 e 04 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas ou com refinamento pendente | Nenhuma |

🟢 indica validação concluída. A contagem é de verificações de encerramento, separada do baseline. Consulte o [prompt de execução](PROMPT.md).

## Problema e objetivo

O [explorador](../explorador-vb6/README.md) abre fontes em modo de leitura. Hoje, `src/main/vb6-project.ts:23` devolve texto e codificação, sem distinguir UTF-8 com e sem assinatura. O Monaco bloqueia edição em `src/renderer/src/CodeViewer.vue:36`. A troca de componente em `src/renderer/src/App.vue:47` libera o documento anterior antes de confirmar a leitura do novo.

```text
Hoje    Abrir projeto → consultar componente → editar em outro programa
Proposto    Abrir → conferir formato → editar → salvar → reabrir com os bytes esperados
```

O desenvolvedor deve conseguir alterar um procedimento sem reformatar o restante do arquivo ou perder o rascunho em caso de erro.

## Histórias de usuário

| ID | Prioridade | História | Verificação independente |
| --- | --- | --- | --- |
| HU-1 | P1 | Quero corrigir um procedimento na IDE e salvar no próprio fonte. | Alterar um módulo, salvar e reabrir. |
| HU-2 | P1 | Quero manter acentos, assinatura e quebras do legado. | Alterar uma palavra e comparar o resultado com bytes conhecidos. |
| HU-3 | P1 | Quero conservar meu trabalho se o arquivo mudar fora da IDE ou se eu sair por engano. | Alterar por outro editor e tentar salvar ou cancelar a saída. |

## Requisitos funcionais

- **FR-001** — A IDE deve permitir edição do texto integral de `.bas`, `.cls`, `.frm`, `.ctl` e `.dsr` do catálogo ativo, inclusive declarações, atributos e blocos de designer.
- **FR-002** — A IDE deve mostrar codificação, assinatura BOM e quebras, assumir Windows-1252 nos casos ambíguos e permitir reabrir um fonte sem BOM como UTF-8 válido.
- **FR-003** — A IDE deve indicar alterações, permitir desfazer/refazer e salvar explicitamente pelo botão Salvar ou Ctrl+S, dispensando escrita quando o conteúdo coincidir com a base.
- **FR-004** — A IDE deve oferecer Salvar, Descartar e Cancelar antes de perder um rascunho ao trocar de arquivo, projeto, interpretação, recarregar ou sair.
- **FR-005** — A IDE deve explicar erros de representação, conflito, acesso ou gravação e manter o rascunho recuperável até sucesso ou descarte explícito.

## Requisitos não funcionais

- **NFR-001** — A gravação deve preservar codificação e BOM da interpretação ativa, ordem dos bytes, quebras e trechos intocados, inclusive espaços e atributos. Deve recusar perdas de caracteres.
- **NFR-002** — O processo principal deve restringir a escrita à revisão lida do componente autorizado da janela e do catálogo ativos. Manifestos e recursos binários devem permanecer intactos.
- **NFR-003** — O salvamento deve detectar mudanças externas na conferência anterior à substituição, serializar gravações locais e preservar o original diante de falha anterior à substituição.

## Critérios de sucesso

- **CS-1** — Todas as amostras de referência de 04 produzem os bytes esperados, incluindo cinco extensões e cinco variantes de codificação.
- **CS-2** — Zero gravações em documentos limpos, destinos não autorizados ou casos de conflito detectado e caractere incompatível.
- **CS-3** — Todas as transições de 04 preservam o rascunho em cancelamento ou erro e só prosseguem após sucesso ou descarte confirmado.

## Decisões fechadas e limites

| Origem | Decisão | Motivo |
| --- | --- | --- |
| Usuário | Editar todos os fontes exibidos, inclusive o texto bruto de formulários e designers. | Cobrir os componentes já disponíveis no explorador. |
| Usuário | Preferir Windows-1252 quando os bytes forem ambíguos. | Privilegiar o legado VB6, inclusive em ASCII puro e arquivo vazio. |
| Proposta do planejamento | Mostrar “Windows-1252 presumido” quando houver ambiguidade. Permitir reabrir em UTF-8 sem BOM, validando os bytes originais. | Uma sequência pode ter duas interpretações válidas. A escolha vale para a abertura atual e seus salvamentos. |
| Proposta do planejamento | Manter um documento ativo e salvamento explícito. | Aproveitar o fluxo atual e tornar a gravação intencional. |

O BOM reconhecido determina UTF-8, UTF-16 LE ou UTF-16 BE. Sem BOM, quando só uma interpretação for reversível, usá-la. Se ambas forem possíveis, os bytes `C3 A7` aparecem inicialmente como `Ã§`. Reabrir em UTF-8 exibe `ç` e mantém a ausência de BOM. Acrescentar `ç` a ASCII puro com o padrão produz `E7`. A prioridade vale para fontes editáveis. A leitura dos caminhos em `.vbp` e `.vbg` mantém o comportamento atual.

Ficam fora do escopo a edição de manifestos e binários como `.frx` e `.ctx`, criação de arquivos, Salvar como, conversão de codificação, autosave, múltiplas abas, mesclagem automática, designer visual e compilação. A edição bruta permite modificar metadados deliberadamente. A IDE não valida a semântica do formulário.

## Contratos entre componentes

Tipos **(novos)** em `src/shared/workspace.ts:29`. Manter `VbText` para leitura de manifestos. Todos os canais abaixo passam pelo preload e validam o remetente no processo principal.

- `workspace:read-source` → `readSource(id, interpretation?)` devolve `SourceDocument` com `text` bruto, `encoding`, `bom` booleano, `assumed` booleano, `eol` (CRLF, LF, CR, misto ou ausente) e `revision` opaca. A interpretação opcional aceita UTF-8 ou Windows-1252 apenas para fonte sem BOM reversível. Reinterpretar relê o arquivo e passa pela proteção de rascunho. A leitura não grava.
- `workspace:save-source` **(novo)** → `saveSource({ id, revision, text })`. O texto contém as quebras reconstruídas. O processo principal retém o destino, a base e o formato. Sucesso retorna `{ ok: true, revision, written, eol }`. Falha retorna `{ ok: false, code, message, line?, column? }` com `unrepresentable`, `conflict`, `forbidden`, `invalid` ou `io`. Posições começam em 1. A falha não consome o rascunho.
- `workspace:request-close` e `workspace:resolve-close` **(novos)** → o processo principal segura a saída e emite um pedido com token de uso único. O preload oferece `onCloseRequested(handler)` com função de remoção e `resolveClose(token, allow)`. Cancelamento e falha negam a saída. Interceptar também recarga pelos menus e atalhos. Impedir reentrada e respostas de outra janela.
- A abertura de projeto continua em `workspace:open`. Resolver a proteção de rascunho antes de invalidar o catálogo. Um seletor cancelado ou leitura malsucedida conserva a seleção anterior.

## Ordem de execução

| Etapa | Spec | Depende de | Reserva de escrita | Cobertura |
| --- | --- | --- | --- | --- |
| 1 | [01 · Formato](01-formato-original.md) | — | Tipos, leitor, codec, testes e dependências | FR-002, FR-003, NFR-001, NFR-003 |
| 2 | [02 · Gravação](02-gravacao-local.md) | 01 | Processo principal, preload e testes do armazenamento | FR-003, FR-005, NFR-001 a 003 |
| 2 | [03 · Editor](03-editor-monaco.md) | 01 | Renderer e testes de estado | FR-001 a 005, NFR-001, NFR-003 |
| 3 | [04 · QA](04-validacao-integrada.md) | 01, 02, 03 | Build, janela, dados temporários e README raiz | Todos os requisitos e critérios |

A etapa 1 exige `npm test` e `npm run typecheck`. A etapa 2 admite 02 e 03 em paralelo, com tipos congelados. O orquestrador roda `npm test`, `npm run typecheck` e `npm run build` sobre o conjunto, conferindo o encaixe das mensagens. A etapa 3 exige a suíte integrada, o roteiro desktop e a revisão documental de 04.

## Baseline e documentação

Em 05/12/2026, `npm test` passou nos quatro testes existentes e `npm run typecheck` terminou com código 0. Build e janela ficam para a execução. A pasta ainda não é um repositório Git. A spec 04 atualizará o [README de operação](../../README.md).

## Status e histórico de execução

| Data | Responsável | Evento |
| --- | --- | --- |
| 05/12/2026 · BRT | Chat de planejamento | Pacote planejado. 01 pronta, 02–04 aguardando dependências. Nenhum executor iniciado. |
| 05/12/2026 14:43 -03:00 | Orquestrador local | Tentativa 1 · 01 · Formato original VB6. Reserva de tipos, leitor, codec, testes e dependências. O catálogo de projetos está vazio. Chat local com raiz informada explicitamente. |
| 05/12/2026 14:43 -03:00 | Orquestrador local | 01 · tentativa 1 · local · edicao-e-salvamento-chat-01 |
| 05/12/2026 14:49 -03:00 | Orquestrador local | 01 T01–T03 validadas na raiz com npm test (17/17) e npm run typecheck (saída 0). Tentativa 1 · 02 · Gravação local VB6 reserva armazenamento e testes. 03 · Editor Monaco VB6 reserva renderer e testes de estado. Orquestrador reserva IPC, autorização, substituição e saída. |
| 05/12/2026 14:49 -03:00 | Orquestrador local | 02 · tentativa 1 · local · edicao-e-salvamento-chat-02 |
| 05/12/2026 14:49 -03:00 | Orquestrador local | 03 · tentativa 1 · local · edicao-e-salvamento-chat-03 |
| 05/12/2026 14:57 -03:00 | Orquestrador local | 02 T01–T03 integradas ao IPC e ao callback de produção. Primeiro ensaio local passou em 32/32 testes e na tipagem, incluindo junção do Windows. Aguardando integração com 03. |
| 05/12/2026 15:01 -03:00 | Orquestrador local | 02 e 03 T01–T03 integradas e validadas. npm test 40/40, npm run typecheck e npm run build com saída 0. Ensaio Electron com IPC real conferiu sete arquivos, erros e cancelamento. Tentativa 1 · 04 · QA integrado VB6 reserva README raiz e verificação independente em cópia. Orquestrador reserva build e Electron da raiz. |
| 05/12/2026 15:02 -03:00 | Orquestrador local | 04 · tentativa 1 · local · edicao-e-salvamento-chat-04 |
| 05/12/2026 15:06 -03:00 | Orquestrador local | 04 T01 e T02 · 40/40 testes sem skips, tipos e build aprovados. Corrigido alerta ao fechar durante a navegação inicial. npm start aprovado no fechamento imediato e normal. Electron com seletor simulado e IPC real confirmou sete reaberturas, cinco extensões, todos os formatos e quebras, byte a byte. Testados Ctrl+S repetido, reinterpretação, seleção rápida, caminho relativo compartilhado, conflito, remoção, bloqueio pelo Windows, nova tentativa, ID obsoleto, caminho arbitrário e proteção ao sair. Capturas do editor e do conflito inspecionadas. |
| 05/12/2026 15:08 -03:00 | Orquestrador local | 04 T01–T03 e CS-1 a CS-3 aprovados. Matriz final de oito fontes com bytes esperados e reabertura, incluindo ASCII não vazio, ambiguidade, arquivo vazio, euro, BOM e quebras mistas. Verificados redirecionamento de junção pelo IPC, opções Salvar/Descartar/Cancelar na reinterpretação, troca, saída e hashes equivalentes por comparação integral dos controles. Seletor nativo simulado. Documentação integrada e links conferidos. Permanece a janela de corrida externa descrita no README da raiz. |
