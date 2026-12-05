# Explorador de projetos VB6

Primeira entrega da IDE desktop para quem precisa navegar pelo código de projetos Visual Basic 6 existentes.

## Painel de execução

**Próxima etapa — concluída. O explorador foi validado com um grupo de exemplo na janela compilada do Electron.**

| Etapa | Status | Tarefas | Testes da etapa |
| --- | --- | --- | --- |
| 1 · Leitura de projetos | 🟢 | **2** · 01:🟢 · 02:🟢 | 🟢 1/1 |
| 2 · Explorador desktop | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 3 · Validação integrada | 🟢 | **2** · 01:🟢 · 02:🟢 | 🟢 2/2 |

| Situação | Specs e ação |
| --- | --- |
| Validadas | 01, 02 e 03 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas | — |
| Precisa de refinamento | Nenhuma |

O [PROMPT.md](PROMPT.md) orienta a retomada.

## Problema

O projeto começou em uma pasta vazia. O fluxo atual depende da IDE original ou da abertura individual de arquivos.

```text
Projeto VB6 existente → IDE original ou editor de texto
```

## Objetivo

Permitir que o desenvolvedor abra um projeto ou grupo local no Windows, encontre seus componentes e leia seu código, inclusive antes de configurar a instalação do VB6 para compilar.

```text
Selecionar .vbp ou .vbg → escolher um componente → consultar o código
```

## Escopo

Esta entrega cobre leitura de manifestos, navegação pelos componentes e visualização do código. Salvamento, compilação com o VB6, designer de formulários, ActiveX, depuração, IntelliSense e conectores terão suas próprias specs.

## Histórias de usuário

| ID | Prioridade | História | Como testar sozinha |
| --- | --- | --- | --- |
| HU-1 | P1 | Como desenvolvedor VB6, quero abrir um projeto e ler seus módulos, classes, formulários e controles. | Abrir um `.vbp` com esses quatro tipos e selecionar um item. |
| HU-2 | P2 | Como mantenedor de uma solução VB6, quero identificar os projetos de um grupo e seu projeto de inicialização. | Abrir um `.vbg` com dois projetos, um deles de inicialização. |
| HU-3 | P2 | Como mantenedor, quero identificar referências ausentes sem perder acesso aos componentes legíveis. | Abrir um grupo com um caminho ausente. |

## Requisitos funcionais

- **FR-001** — A aplicação deve abrir um manifesto `.vbp` local e listar formulários, módulos, classes, controles e designers declarados.
- **FR-002** — A aplicação deve abrir um grupo `.vbg` local, resolver os caminhos relativos ao grupo e identificar o projeto de inicialização.
- **FR-003** — A aplicação deve exibir o conteúdo do componente selecionado no Monaco, com números de linha e realce básico de Visual Basic.
- **FR-004** — A aplicação deve sinalizar manifestos inválidos e caminhos indisponíveis e permitir continuar a consultar projetos válidos do grupo.

## Requisitos não funcionais

- **NFR-001** — A aplicação deve ler manifestos e fontes sem gravar nos arquivos de origem nem iniciar a execução de código VB6.
- **NFR-002** — O processo principal deve conceder ao renderer acesso somente aos componentes da seleção ativa, com isolamento de contexto e sandbox habilitados.
- **NFR-003** — A leitura deve aceitar UTF-8 e UTF-16 com BOM e usar Windows-1252 quando o arquivo sem BOM for inválido em UTF-8.

## Critérios de sucesso

- **CS-1** — Um exemplo de grupo com dois projetos abre na janela desktop, identifica o projeto inicial e exibe corretamente o texto acentuado de um componente.
- **CS-2** — Os arquivos do exemplo mantêm os mesmos bytes após a consulta.

## Decisões fechadas

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Electron, Vue, TypeScript e Monaco | Seguir a arquitetura discutida na conversa de origem. |
| D2 | Primeira entrega em modo de leitura | Conferir a compatibilidade de leitura antes de definir o contrato de salvamento. |
| D3 | Projetos locais no Windows, com Windows-1252 como fallback | Cobrir o ambiente inicial e o legado em português. Outras páginas de código precisarão de um critério explícito. |
| D4 | Validação desktop com um projeto de exemplo | Exercitar a integração local sem depender da instalação do VB6. |

## Contratos entre componentes

`src/shared/workspace.ts` **(novo)** define `Workspace`, `Project`, `SourceFile`, `VbText` e `WorkspaceApi`. IDs de componentes são opacos para o renderer. O leitor `openWorkspace(path)` produz o catálogo. O processo principal usa o catálogo da seleção ativa para atender `readSource(id)`. O preload publica `openWorkspace()` e `readSource(id)` em `window.workspace`. Cancelar o seletor retorna `null` e mantém a seleção; erros recuperáveis de membros do grupo aparecem em `issues`.

## Documentação afetada

- `README.md` na raiz **(novo)** contém os comandos de instalação, execução, teste e os limites de compatibilidade.

## Ordem de execução

| Etapa | # | Spec | Depende de | Escrita e recursos exclusivos | Cobre |
| --- | --- | --- | --- | --- | --- |
| 1 | 01 | [Leitura de projetos](01-leitura-de-projetos.md) | — | Leitor, tipos compartilhados e teste de domínio | FR-001, FR-002, FR-004, NFR-001, NFR-003 |
| 2 | 02 | [Explorador desktop](02-explorador-desktop.md) | 01 | Configuração, main, preload, Vue e Monaco | FR-001 a FR-004, NFR-001, NFR-002 |
| 3 | 03 | [Validação integrada](03-validacao-integrada.md) | 01, 02 | Aplicativo local, documentação e painel | FR-001 a FR-004, NFR-001 a NFR-003, CS-1, CS-2 |

## Baseline de validação

Em 05/12/2026, a pasta inicialmente não tinha código de produto nem repositório Git. Node 24.15.0 estava disponível. O manifesto `package.json` e o teste `tests/vb6-project.test.ts` foram criados no início deste chat. `node --test tests/vb6-project.test.ts` falhou como esperado pela ausência do módulo de leitura. A instalação npm foi concluída depois de liberar o acesso necessário ao registro.

## Status de execução

Responsável atual — chat de origem, 05/12/2026, horário de Brasília.

| Spec | Estado | Evidência ou impedimento |
| --- | --- | --- |
| 01 | Validada | `npm test` aprovou 4 testes. O leitor também abriu `HistoryDemo.vbp` e listou seus dois formulários. |
| 02 | Validada na etapa | `npm run typecheck` e `npm run build` passaram. O cenário integrado de interface pertence à etapa 3. |
| 03 | Validada | `npm test` (4/4), `npm run typecheck` e `npm run build` passaram. A janela compilada mostrou o grupo, o projeto inicial, o aviso e o código acentuado com realce e números de linha. O IPC recusou ID externo ao catálogo e os bytes do módulo permaneceram iguais. O roteiro injetou a seleção e o cancelamento na fronteira do seletor nativo. |

### Histórico de execução

| Data e fuso | Etapa | Evento | Evidência |
| --- | --- | --- | --- |
| 05/12/2026 · BRT | 1 | Leitor integrado ao catálogo compartilhado | `npm test` e leitura local de `HistoryDemo.vbp`. |
| 05/12/2026 · BRT | 2 | Aplicação compilada com Vue e Monaco | `npm run typecheck` e `npm run build`, ambos com saída 0. |
| 05/12/2026 · BRT | 3 | Verificação desktop iniciada | O processo Electron encerrou no sandbox antes de carregar a janela. |
| 05/12/2026 · BRT | 3 | Verificação integrada encerrada | T01 aprovada com os três comandos npm. T02 aprovada na janela compilada fora do sandbox do Codex, com isolamento do aplicativo ativo, comparação de bytes e inspeção visual da captura. A interação direta com a janela nativa de arquivos ficou disponível no roteiro manual. |
