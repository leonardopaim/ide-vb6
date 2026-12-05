# 04 — Integração da janela e proteção de saída

## Objetivo e cobertura

Ligar a sessão, a barra, o Monaco e os comandos à janela. Cobre HU-1 a HU-3, FR-001 a FR-007 e NFR-001 a NFR-003 do [README](README.md).

## Execução e liberação

Etapa 3, depende de 01, 02 e 03. Escrita exclusiva em `src/renderer/src/App.vue`, `src/renderer/src/style.css`, `src/renderer/src/CodeViewer.vue`, `src/renderer/src/tab-transitions.ts` **(novo)** e `tests/tab-transitions.test.ts` **(novo)**. Reservar a janela Electron e a saída de build. Manter os canais de fechamento de `src/main/index.ts:76`.

## Desenho

- Substituir o estado único em `App.vue:41` pela sessão. Ligar explorador, barra e editor sem remontar o editor ao alternar. Atualizar destaque, rodapé, formato, erro e comandos da aba ativa. Remover a interface transitória de 02 que ficar sem uso.
- Ligar Salvar, Salvar todos e seus atalhos ao coordenador de 03. Desabilitar comandos sem pendências aplicáveis ou já em execução. Permitir digitar e alternar abas durante o lote. Impedir fechamento, reinterpretação e troca de catálogo enquanto há gravação em curso. Responder negativamente a um token de saída nesse intervalo.
- Mostrar quantos arquivos foram gravados e quais continuam pendentes. Listar cada falha com identificação inequívoca, motivo e acesso à aba, sem mudar o foco por iniciativa própria. Ao corrigir e salvar, remover o erro correspondente. Preservar a recarga explícita por conflito e a reinterpretação por aba.
- Fechar pelo botão ou Ctrl+W afeta só a aba indicada. Com alterações, oferecer Salvar, Descartar e Cancelar. Salvar exige sucesso e ausência de edição posterior. Descartar em aba inativa não altera o foco da ativa.
- Em `App.vue:125` e `:178`, verificar todas as abas para abrir outro projeto, sair ou recarregar. Com zero pendências, prosseguir. Com uma, manter o diálogo individual. Com várias, listar apenas as alteradas e oferecer Salvar todos, Descartar todos e Cancelar, com foco inicial em Cancelar e Escape equivalente.
- Após salvar, recalcular todas as alterações antes de autorizar a saída. Falha ou edição posterior cancela a transição, preserva as abas e informa o resultado. Descartar todos só libera os rascunhos quando o novo destino estiver confirmado. Impedir alterações durante a troca efetiva de catálogo. Cancelamento ou erro no seletor mantém a sessão com os sucessos de gravação já confirmados.
- Resolver cada token uma vez, inclusive em cancelamento e erro. Proteger a janela contra diálogos sobrepostos e contra resultados atrasados.

## Tarefas

- [x] T01 Testar decisões de zero, uma e várias pendências, transições concorrentes, falha parcial e cancelamento após descarte.
- [x] T02 Integrar abas, atalhos, editor, resultados por arquivo e comandos de correção.
- [x] T03 Integrar confirmação individual e coletiva a todas as saídas e verificar o fluxo compilado.

## Aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| A limpa e B alterada | Ativar A | Salvar inativo, Salvar todos disponível | Ensaio Electron |
| Duas abas alteradas | Fechar apenas uma e cancelar | Ambas mantêm texto e histórico | Testes e ensaio |
| Três pendências | Salvar todos ao sair e uma falhar | Janela permanece, sucessos limpos e falha acessível | Testes e ensaio |
| Descartar todos para abrir outro projeto | Cancelar o seletor ou receber erro | Abas, posições e alterações permanecem | Testes e ensaio |

Encerrar T01–T03 com testes, tipos, build e `npm start` em amostras descartáveis. Editar A e B, alternar, salvar só A, salvar o restante e cancelar uma saída com duas novas alterações. A matriz completa pertence a 05.
