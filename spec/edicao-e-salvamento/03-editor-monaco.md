# 03 — Edição no Monaco e proteção do rascunho

## Objetivo e cobertura

Editar o documento ativo e controlar o que acontece ao sair. Cobre HU-1 a HU-3, FR-001 a FR-005, NFR-001 e NFR-003 do [README](README.md).

## Execução e liberação

Etapa 2, depende de 01. Pode avançar em paralelo com 02 usando o contrato compartilhado. Reserva exclusiva de `src/renderer/src/App.vue:24`, `src/renderer/src/CodeViewer.vue:36`, `src/renderer/src/main.ts:7`, `src/renderer/src/style.css`, `src/renderer/src/document-state.ts` **(novo)** e `tests/document-state.test.ts` **(novo)**. O processo principal e o preload pertencem a 02.

## Desenho

- Manter um modelo por documento ativo. Carregar o conteúdo uma vez e evitar que o observador de propriedades reescreva o modelo durante a digitação. Conservar histórico de desfazer e refazer após salvar. Tratar o corpo bruto, inclusive atributos e metadados, como texto.
- Trabalhar com LF na visão lógica. Associar separadores originais às quebras sobreviventes, aplicar alterações do Monaco em ordem decrescente de posição e restaurar separadores em desfazer/refazer. Tratar colagens, alterações simultâneas e quebra final. Usar a política de 01 para inserções.
- Exibir codificação, BOM, modo de quebra e indicador de alteração. Comparar com a última base salva. Ctrl+S e botão Salvar usam o mesmo comando. Enquanto grava, bloquear nova gravação e transições. Caso a digitação continue, confirmar apenas a versão enviada e manter alterações posteriores pendentes.
- Antes de trocar componente ou projeto, fechar, sair ou recarregar a janela, oferecer Salvar, Descartar e Cancelar. Autorizar a transição uma única vez. Adiar descarte até confirmar o destino. Cancelar o seletor, falhar ao abrir ou selecionar o próprio componente conserva o modelo. Impedir respostas atrasadas de substituir o conteúdo atual.
- Para conflitos, manter o rascunho disponível para cópia e oferecer recarregamento com descarte explícito. Para outros erros, mostrar o motivo, permitir correção e nova tentativa. Remover listeners ao desmontar.

## Tarefas

- [x] T01 Cobrir mudança, retorno à base, salvamento em curso, falha, cancelamento e edição de quebras mistas com testes de estado.
- [x] T02 Integrar leitura, edição, seleção de codificação conforme README, indicador e comando de salvamento ao Monaco.
- [x] T03 Proteger transições, tratar conflitos e ligar a solicitação de fechamento ao preload.

## Aceite e testes

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Documento editado | Desfazer até a base | Desaparece o indicador e salvar fica inativo | `npm test` e QA |
| Salvamento pendente | Chega nova edição ou segundo Ctrl+S | O rascunho mais recente continua disponível e só há uma escrita simultânea | `npm test` |
| Rascunho ativo | Cancelar a troca ou falhar ao salvar na saída | Janela e texto permanecem disponíveis | Estado e roteiro de 04 |
| Arquivo com quebras mistas | Inserir, desfazer e refazer | Quebras sobreviventes mantêm o separador original | `npm test` e comparação de bytes |

Encerramento de T01–T03 junto com 02 conforme o README. A verificação com Electron e arquivos reais descartáveis pertence a 04.
