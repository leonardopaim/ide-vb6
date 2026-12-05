# Abas e Salvar todos

## Painel de execução

**Próxima etapa — concluída. As cinco specs passaram no QA.**

| Etapa | Status | Tarefas | Testes da etapa |
| --- | --- | --- | --- |
| 1 · Sessão | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Editor e lote | 🟢 | **6** · 01:🟢 · 02:🟢 · 03:🟢 · 04:🟢 · 05:🟢 · 06:🟢 | 🟢 3/3 |
| 3 · Integração | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 4/4 |
| 4 · QA e documentação | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

| Situação | Specs e ação |
| --- | --- |
| Validadas | 01 a 05 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas ou com refinamento pendente | Nenhuma |

⚪ indica tarefa ou verificação pendente. Para executar, consulte o [PROMPT.md](PROMPT.md).

## Problema e objetivo

A [entrega anterior](../edicao-e-salvamento/README.md) já protege o arquivo ativo. Em `src/renderer/src/App.vue:158`, selecionar outro componente inicia a saída do rascunho atual. Em `src/renderer/src/CodeViewer.vue:73`, desmontar o editor libera o modelo e seu histórico.

```text
Hoje     Editar A → decidir o destino do rascunho → abrir B
Proposto Editar A → editar B → voltar a A → Salvar todos → revisar pendências
```

O desenvolvedor poderá trabalhar em vários fontes do mesmo projeto ou grupo, preservar o contexto de cada um e gravar as alterações em uma ação.

## Histórias de usuário

| ID | Prioridade | História | Verificação independente |
| --- | --- | --- | --- |
| HU-1 | P1 | Quero alternar entre um formulário e seus módulos sem perder texto ou posição. | Editar A e B, voltar a A e desfazer apenas em A. |
| HU-2 | P1 | Quero gravar os arquivos alterados e localizar eventuais falhas. | Salvar A, B e C com conflito em B. Conferir A e C no disco. |
| HU-3 | P1 | Quero revisar o que ainda está pendente ao sair. | Abrir a confirmação com duas alterações e cancelar. |

## Requisitos funcionais

- **FR-001** — O explorador deve abrir em aba cada fonte suportado e ativar a aba existente ao reencontrar o mesmo destino, inclusive em grupos.
- **FR-002** — Cada aba deve conservar texto, revisão, codificação, BOM, quebras, histórico, seleção, cursor, rolagem, indicação de alteração e erro próprio.
- **FR-003** — Salvar e Ctrl+S devem atuar na aba ativa. Salvar todos e Ctrl+Shift+S devem enviar uma vez cada documento alterado no início do lote, inclusive abas inativas.
- **FR-004** — O lote deve continuar após falhas e apresentar o resultado por arquivo com motivo, acesso à aba afetada e possibilidade de tentar de novo.
- **FR-005** — Fechar uma aba alterada deve oferecer Salvar, Descartar e Cancelar para aquela aba. Alternar abas deve conservar os rascunhos sem pedir decisão.
- **FR-006** — Ao sair, recarregar a janela ou trocar de projeto com várias alterações, a IDE deve exibir uma lista única de pendências com Salvar todos, Descartar todos e Cancelar.
- **FR-007** — A IDE deve interromper a saída se houver falha ou novas alterações após salvar e conservar a sessão se o seletor for cancelado ou a abertura falhar.

## Requisitos não funcionais

- **NFR-001** — Cada escrita deve usar o ID e a revisão autorizados, conferir o destino e preservar a codificação e as garantias de substituição da entrega anterior. Manifestos e binários devem permanecer intactos.
- **NFR-002** — Cada aba deve manter um modelo independente. O fechamento deve liberar modelo, inscrições e referências de visualização. Uma resposta atrasada deve afetar somente a sessão e o documento de origem.
- **NFR-003** — A IDE deve evitar sobreposição de gravações e manter pendentes as edições posteriores à versão enviada. Arquivos limpos devem receber zero escritas.

## Critérios de sucesso

- **CS-1** — Cinco extensões abertas, dez alternâncias e zero perdas de texto, posição ou histórico. Duas referências ao mesmo caminho canônico resultam em uma aba.
- **CS-2** — Com A, B e C alterados, B em conflito e D limpo, A e C recebem os bytes esperados, B preserva as duas versões e D mantém bytes e data. Após resolver B, apenas documentos pendentes voltam ao lote.
- **CS-3** — Todos os cenários de saída de 05 preservam os rascunhos quando cancelados ou interrompidos e liberam recursos quando concluídos.

## Decisões fechadas e limites

| Origem | Decisão | Motivo |
| --- | --- | --- |
| Usuário | Continuar após erro e mostrar quais arquivos falharam. | Permitir que os demais sejam gravados na mesma ação. |
| Usuário | Uma lista de pendências e três ações globais ao sair ou trocar de projeto. | Revisar o conjunto em uma única confirmação. |
| Planejamento | Salvar em sequência na ordem das abas, com sucesso independente por arquivo. | Reaproveitar a proteção por revisão e preservar os sucessos parciais. |
| Planejamento | Ctrl+Shift+S salva todos. Ctrl+W fecha a aba ativa. Com uma única pendência, usar a confirmação individual existente. | Manter Ctrl+S e o fluxo já conhecido para um documento. |
| Planejamento | Manter abas em memória no catálogo atual. | A troca de projeto encerra a sessão somente após confirmação e abertura bem-sucedida. |

Ficam fora desta entrega restauração após reiniciar, recuperação de falha do processo, autosave, fixação e arraste de abas, painéis divididos, Salvar como e reversão conjunta de gravações. Persiste o intervalo entre a última conferência no disco e a substituição por outro programa.

## Contratos entre componentes

- `SourceDocument` em `src/shared/workspace.ts` ganha `documentKey: string` **(novo)**, opaca e estável por destino canônico no catálogo. A chave agrupa abas. O processo principal continua autorizando escrita por ID e revisão. Caminhos distintos para hard links continuam sujeitos à invalidação de revisões do armazenamento.
- `TabSession` e `OpenTab` **(novos)** em `src/renderer/src/tab-session.ts` expõem a lista ordenada, chave ativa e uma aba com chave, arquivo de origem, IDs associados, geração do modelo e `DocumentState`. A geração muda na reabertura efetiva. O estado de visualização pertence ao adaptador Monaco.
- `saveTabs(tabs, saveSource)` **(novo)** em `src/renderer/src/save-tabs.ts` usa as operações existentes de `DocumentState` e `EditingWorkspaceApi.saveSource`. Retorna resultados ordenados por chave com estado `saved`, `failed` ou `changed` e erro tipado em caso de falha. O estado `changed` indica edição posterior à captura que ainda precisa de gravação. A interface recalcula todas as pendências ao final.
- O preload mantém os canais atuais. `onCloseRequested` e `resolveClose` negociam uma única resposta por token para a sessão inteira. A mudança de projeto invoca `openWorkspace` após a decisão do usuário. A nova sessão só substitui a anterior com catálogo válido.

## Ordem de execução

| Etapa | Spec | Depende de | Reserva de escrita | Cobertura |
| --- | --- | --- | --- | --- |
| 1 | [01 · Sessão](01-sessao-de-abas.md) | — | Tipos, armazenamento, sessão e respectivos testes | FR-001, FR-002, NFR-001, NFR-002 |
| 2 | [02 · Abas e Monaco](02-abas-e-monaco.md) | 01 | Barra, modelos, estilos locais e testes de visualização | FR-001, FR-002, FR-005, NFR-002 |
| 2 | [03 · Salvar todos](03-salvar-todos.md) | 01 | Coordenador de gravação e testes | FR-003, FR-004, NFR-001, NFR-003 |
| 3 | [04 · Integração e saída](04-integracao-e-saida.md) | 01, 02, 03 | Janela, atalhos, diálogos e testes de transição | FR-001 a FR-007, NFR-001 a NFR-003 |
| 4 | [05 · QA](05-validacao-integrada.md) | 01–04 | Build, Electron, amostras temporárias e README raiz | Todos os requisitos e CS-1 a CS-3 |

01 encerra com `npm test` e `npm run typecheck`. 02 e 03 podem avançar em paralelo com os contratos de 01 congelados. O orquestrador executa os dois comandos e `npm run build` sobre o conjunto. A etapa 3 repete os três e acrescenta um ensaio de edição, lote e saída no Electron. A etapa 4 reúne as três verificações de 05.

## Baseline e documentação

Em 05/12/2026, `npm run typecheck` passou. No sandbox, `npm test` teve 39 aprovações e uma junção do Windows pulada. Na execução completa fora do sandbox, passaram 40/40, sem falhas ou testes pulados. Build e janela não foram medidos no planejamento. A pasta continua sem repositório Git. A spec 05 atualizará o [README de operação](../../README.md).

## Status e histórico

| Data | Responsável | Registro |
| --- | --- | --- |
| 05/12/2026 · BRT | Chat de planejamento | Decisões de lote e saída confirmadas. 01 pronta. 02–05 aguardam as dependências. Nenhum executor iniciado. |
| 05/12/2026 16:09 -03:00 | Orquestrador local | Tentativa 1 · 01 · Sessão de abas VB6. Reserva de sessão e testes ao executor, chave, armazenamento e contrato ao orquestrador. Baseline 40/40 e tipos aprovados. Chats locais com pasta de entrega própria pois list_projects retornou vazio. |
| 05/12/2026 16:09 -03:00 | Orquestrador local | 01 · tentativa 1 · local · abas-e-salvar-todos-chat-01 |
| 05/12/2026 16:16 -03:00 | Orquestrador local | 01 T01–T03 validadas na raiz, npm test 55/55 e npm run typecheck aprovado. Tentativa 1 · 02 · Abas e Monaco VB6 reserva TabBar, CodeViewer, editor-models e testes. 03 · Salvar todos VB6 reserva save-tabs e testes. Orquestrador define a captura por versão e reserva o build da raiz. |
| 05/12/2026 16:16 -03:00 | Orquestrador local | 02 · tentativa 1 · local · abas-e-salvar-todos-chat-02 |
| 05/12/2026 16:16 -03:00 | Orquestrador local | 03 · tentativa 1 · local · abas-e-salvar-todos-chat-03 |
| 05/12/2026 16:20 -03:00 | Orquestrador local | 03 T01–T03 entregues e revisadas. Testes de lote e armazenamento integrados na raiz. Etapa 2 aguarda a barra e os modelos de 02. |
| 05/12/2026 16:27 -03:00 | Orquestrador local | 02 e 03 T01–T03 aprovadas na raiz. npm test 65/65, npm run typecheck e npm run build passaram. Adaptador e lote compatíveis com OpenTab. Tentativa 1 · 04 · Integração das abas VB6 reserva App.vue, CodeViewer.vue e estilos ao executor. Orquestrador reserva tab-transitions.ts, testes de transição, proteção de saída e ensaio integrado. |
| 05/12/2026 16:27 -03:00 | Orquestrador local | 04 · tentativa 1 · local · abas-e-salvar-todos-chat-04 |
| 05/12/2026 16:36 -03:00 | Orquestrador local | 04 T01–T03 em validação integrada. Corrigidos o erro residual após desfazer e o bloqueio de cliques rápidos em arquivos distintos. A sessão ordena as leituras e a janela espera todas antes de sair. |
| 05/12/2026 16:38 -03:00 | Orquestrador local | 04 T01–T03 aprovadas. npm test 71/71 sem pulos, npm run typecheck, npm run build e npm start passaram. Electron compilado com seletor simulado e arquivos temporários reais confirmou abertura rápida, Ctrl+S, lote, conflito, saída cancelada e troca segura. Tentativa 1 · 05 · QA de abas VB6. Executor revisa o conjunto e atualiza README raiz em cópia. Orquestrador reserva build, Electron e matriz desktop na raiz. |
| 05/12/2026 16:38 -03:00 | Orquestrador local | 05 · tentativa 1 · local · abas-e-salvar-todos-chat-05 |
| 05/12/2026 16:39 -03:00 | Orquestrador local | 05 T01 e T02 aprovadas na raiz. npm test 71/71 sem pulos, npm run typecheck, npm run build e npm start aprovados. Revisados ID e revisão por catálogo, descarte dos modelos e filtro de eventos por geração. T03 em revisão. |
| 05/12/2026 16:39 -03:00 | Orquestrador local | CS-1 a CS-3 · Electron compilado, Monaco e IPC reais. Seletor nativo simulado, gravação atrasada sob controle e bloqueio real pelo Windows em pasta temporária. Inspeção visual de janela estreita, conflito e lista de saída. Grupo, alias, homônimos, 10 alternâncias, navegação, desfazer e última aba passaram. Seleção, rolagem e contagem de modelos cobertas pelos testes e pelo ensaio isolado de 02. |
| 05/12/2026 16:39 -03:00 | Orquestrador local | Matriz de 05 · bytes conferidos para Windows-1252, UTF-8 com e sem BOM e UTF-16 LE/BE, quebras mistas e controles VBP/VBG/FRX/CTX intactos. Ctrl+S isolou A. Ctrl+Shift+S gravou A e C apesar do conflito em B, D intacto, botão repetiu só B. Edição em lote atrasado permaneceu pendente. Confirmados os três caminhos em fechamento, F5 e troca, inclusive falha parcial, Escape, cancelamento do seletor e rejeição esperada do manifesto inválido. Nenhuma ação manual necessária. |
| 05/12/2026 16:41 -03:00 | Orquestrador local | 05 T03 aprovada. README de operação integrado, 17 links locais e comandos conferidos. Segunda execução na cópia com suporte a links NTFS também passou 71/71. QA final encerrado com 15 tarefas concluídas, sem bloqueios. |
