# 05 — Validação integrada e documentação

## Objetivo e cobertura

Verificar HU-1 a HU-3, FR-001 a FR-008, NFR-001 a NFR-003 e CS-1 a CS-3 sobre o aplicativo compilado. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 4 após validação de 01, 02, 03 e 04. Reservar build, Electron e diretório temporário exclusivo.

Escrita exclusiva em `README.md` da raiz. Apenas o orquestrador atualiza o painel da feature.

## Desenho e riscos

Montar grupo .vbg descartável com P1 e P2. P1 declara A.bas, B.cls, D.ctl. P2 referencia o mesmo A.bas, outro A.bas em pasta diferente e E.dsr. Adicionar F.frm a P2. Criar manifestos válidos seguindo `tests/vb6-project.test.ts`. Nenhum outro trecho deve conter o termo de controle.

- A.bas compartilhado em Windows-1252 com CRLF e LF, inicialmente sem acertos. Abrir em P1 e inserir `Preço Preço` em uma linha inédita sem salvar.
- B.cls em UTF-8 com BOM, com `😀Preço preço` na segunda linha. Colunas 3 e 9. O outro A.bas em UTF-16 LE tem `PREÇO` uma vez.
- D.ctl em UTF-16 BE contém `meuPreço` e `Preço_2`. E.dsr em UTF-8 sem BOM e F.frm com acentos em Windows-1252 não contêm o termo. Incluir recursos .frx e .ctx.
- Consulta de controle `Preço` com palavra inteira ligada e caixa desligada. Esperar 5 acertos no grupo, 4 em P1 e 3 em P2. Com caixa ligada no grupo, 3. Sem os dois filtros, 7. Recriar a amostra entre cenários destrutivos.

Registrar comandos, contagens, limites da automação, diálogos simulados e inspeções visuais. Conferir bytes com expectativas independentes. Para situações sem automação seguir manualmente as linhas abaixo. Não homologar com arquivos reais de trabalho.

## Tarefas

- [x] T01 Rodar npm test, npm run typecheck e npm run build. Revisar IPC, controle de revisões, descarte de dados e regressões das abas. Repetir testes pulados em ambiente compatível.
- [x] T02 Rodar npm start e executar toda a matriz desktop, com evidências por critério.
- [x] T03 Atualizar o manual da raiz com atalhos, opções, escopo, rascunhos, prévia, erros e limitações. Conferir caminhos, comandos e links.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Grupo de controle | Buscar e alternar filtros | Totais previstos, abas inalteradas, alias único, homônimos distintos e Ctrl+S ainda válido | CS-1, contagem e gravação isolada |
| B.cls fechado | Clicar e usar Enter nas duas ocorrências | Uma aba, linha 2 e seleção nas colunas 3 e 9 | CS-2, inspeção Monaco |
| Texto literal, termo vazio, HTML, 101 acertos e janela estreita | Pesquisar e paginar com teclado | Estados corretos, destaque seguro, último acerto acessível, total integral na prévia | Inspeção visual |
| Leitura atrasada ou fonte removido | Cancelar, repetir, mudar projeto e provocar falha de leitura | Retorno antigo ignorado, falha explícita, lote indisponível em consulta incompleta | IPC controlado e janela |
| ID externo ou catálogo revogado | Consultar via ponte e verificar handler | Sem acesso, sem nova revisão e sem vazamento em logs | Ensaio IPC e inspeção |
| Prévia de uma ocorrência | Cancelar, depois confirmar exclusão e desfazer | Cancelamento sem efeito, remoção exata e restauração do rascunho | CS-3, texto e disco |
| Prévia dos cinco acertos | Editar uma aba ou alterar externamente o último fechado antes de confirmar | Nenhum alvo editado, aviso de atualização, navegação antiga recusada | CS-2 e CS-3 |
| Controle original | Trocar Preço por Valor, desfazer e refazer em cada aba | 5 trocas em 3 abas, histórico prévio intacto, zero gravações | CS-3, bytes e modelos |
| Três abas alteradas | Cancelar saída, usar Salvar todos e reabrir | Preservar BOM, quebras, bytes intocados, manifestos e binários | Comparação binária |
| Nova consulta e reposição incompatível com Windows-1252 | Salvar todos | Erro isolado, rascunho preservado e demais arquivos salvos | Teste de regressão |
| Aba local e painel fechado | Usar Ctrl+F, Ctrl+H, Ctrl+S, Ctrl+W e confirmação coletiva | Fluxos existentes preservados | Roteiro de teclado |

## Encerramento

Contar três verificações de etapa, uma por tarefa. T01 exige toda a suíte, tipos, build e revisão. T02 exige inicialização e matriz. T03 exige manual válido. Reabrir a etapa afetada e repetir o QA em caso de regressão. HTTP de serviço, publicação e compilação VB6 não se aplicam ao aplicativo desktop local.
