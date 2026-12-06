# Gerar EXE pelo Visual Basic 6

## Painel

| Etapa | Dependência | Aceite | Estado |
|---|---|---|---|
| [01 · Compilação](01-compilacao.md) | Catálogo VB6 existente | Configuração, execução segura e UI | 🟢 3/3 |
| [02 · QA](02-qa.md) | 01 | Suíte e janela com simulação | 🟢 3/3 |

Responsável exclusivo pelo código, testes, janela e documentação — chat orquestrador, branch codex/gerar-exe. Entrega independente da navegação.

Como desenvolvedor, quero gerar o EXE do projeto salvo sem abrir outra IDE. O único compilador é uma instalação local confiável do VB6 original para Windows. O renderer não fornece caminhos ou argumentos. A compilação real com dependências da empresa fica para homologação do usuário.

## Histórico

05/12/2026 · Planejamento aprovado no chat de origem e encaminhado a este chat. Base limpa de main. Sem novos chats.

05/12/2026 · 01 T01–T03. Teste negativo detectou que ExeName32 era ignorado pelo leitor. Corrigido o reconhecimento de chaves numéricas. npm run verify passou 114/114, tipos e build. O main seleciona o alvo e valida o ID, a revisão, o compilador e o artefato. Liberado QA.

05/12/2026 · 02 T01–T03. npm start abriu e fechou uma janela responsiva no Windows. Primeiro ensaio aguardou a inicialização no nível superior do módulo e foi encerrado. Repetição assíncrona no Electron compilado passou com diálogos e execFile simulados, IPC e interface reais. Conferidos cancelamento e escolha inválida, persistência após recarregar, VBG com DLL e EXE inicial, VBP avulso, argumentos separados em caminho com espaços e &, bloqueio durante o processo e com rascunho, falha simulada, sucesso e bytes de todos os manifestos e fontes. Inspeção visual e guia concluídos. A validação do artefato verifica criação, confinamento e cabeçalho MZ. Não prova que o programa funciona. Nenhum projeto real foi compilado nesta entrega.

## QA integrado com a navegação

05/12/2026 · Branch codex/integracao-vb6. A [navegação](../navegacao-por-procedimentos/README.md) e a compilação passaram juntas em npm run verify com 147 testes, sem pulos, tipos e build. npm start abriu uma janela responsiva no Windows. No Electron, o compilador simulado bloqueou a barra durante a execução e a liberou ao terminar. Ctrl+Shift+O voltou ao procedimento da mesma aba. Um rascunho impediu nova compilação. Conferidos 16 saltos e a janela de 730 × 490 com pesquisa. A homologação com o VB6 original permanece pendente.
