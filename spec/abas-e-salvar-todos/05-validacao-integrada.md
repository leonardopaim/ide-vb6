# 05 — QA de abas e salvamento em lote

## Objetivo e cobertura

Verificar HU-1 a HU-3, FR-001 a FR-007, NFR-001 a NFR-003 e CS-1 a CS-3 do [README](README.md).

## Execução e liberação

Etapa 4, depende de 01, 02, 03 e 04. Reservar `README.md` da raiz, saída de build, Electron e diretório temporário exclusivo. Somente o orquestrador registra resultados no painel. Usar cópias descartáveis e preservar os fontes de trabalho.

## Tarefas

- [x] T01 Rodar `npm test`, `npm run typecheck` e `npm run build`. Inspecionar autorização, revisões, eventos atrasados e descarte de modelos. Registrar eventuais testes pulados e repetir os aplicáveis em ambiente compatível.
- [x] T02 Rodar `npm start` e executar a matriz desktop abaixo. Conferir visualmente os estados e comparar os bytes com amostras independentes. Identificar diálogos simulados e ações manuais.
- [x] T03 Atualizar o README raiz sobre abas, atalhos, falhas parciais, nova tentativa e confirmação global. Verificar comandos, caminhos e links.

## Matriz desktop e aceite

| Dado | Quando | Então | Evidência |
| --- | --- | --- | --- |
| Grupo com dois projetos, fonte compartilhado, homônimos e cinco extensões | Abrir tudo, clicar duas vezes no mesmo item e alternar dez vezes | Uma aba por destino, homônimos distintos, texto, seleção, rolagem e desfazer independentes | CS-1, inspeção e testes de modelos |
| Muitas abas em janela estreita | Navegar por teclado e fechar aba inativa, ativa e última | Foco previsível, ativa visível e modelos liberados | CS-1, inspeção visual e contagem de modelos |
| A e B sujos | Salvar A com Ctrl+S e alternar | Somente A muda no disco e B mantém indicador | Comparação de bytes e data |
| A, B e C sujos e D limpo | Alterar B externamente e usar Ctrl+Shift+S | A e C gravados no formato próprio, B com rascunho e conflito, D intacto | CS-2, bytes e data |
| Falha em B | Corrigir, repetir pelo botão e repetir com tudo limpo | Só B volta ao lote e a última ação não escreve | CS-2, contagem de escritas |
| Windows-1252, UTF-8 com e sem BOM, UTF-16 LE e BE, quebras mistas | Variar caractere incompatível, bloqueio de arquivo e reinterpretação | Falha isolada, posição ou motivo disponível, demais formatos preservados | CS-2, bytes, hashes de manifestos e recursos binários |
| Lote com resposta atrasada | Editar durante gravação, repetir atalho e solicitar saída | Sem duplicidade, edição recente pendente e sessão preservada | CS-2 e CS-3, teste controlado e janela |
| Uma aba alterada entre várias | Tentar fechá-la pelas duas entradas | Salvar, Descartar e Cancelar afetam só o alvo | CS-3, roteiro individual |
| Duas ou mais pendências | Sair, recarregar ou trocar o projeto, repetindo cada ação global | Uma lista por tentativa, saída bloqueada em falha ou cancelamento e confirmada em sucesso | CS-3, roteiro coletivo |
| Descarte coletivo escolhido | Cancelar seletor, abrir manifesto inválido e depois abrir projeto válido | As duas primeiras tentativas conservam os rascunhos. A última libera a sessão anterior | CS-3, verificação da janela |

As três verificações de encerramento correspondem a T01, T02 e T03. Reabrir a etapa afetada em caso de regressão. HTTP de serviço, publicação e compilação VB6 ficam fora deste fluxo desktop local.
