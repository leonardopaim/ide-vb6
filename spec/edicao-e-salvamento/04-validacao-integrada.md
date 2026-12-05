# 04 — Validação integrada e documentação

## Objetivo e cobertura

Validar FR-001 a FR-005, NFR-001 a NFR-003 e CS-1 a CS-3 do [README](README.md) no aplicativo compilado.

## Execução e liberação

Etapa 3, após 01, 02 e 03 validadas. Reservar `README.md` da raiz, a saída de build `out/`, a janela do Electron e uma pasta descartável exclusiva. Só o orquestrador atualiza o painel. A documentação atual apresenta o modo de leitura em `README.md:3`.

## Tarefas

- [x] T01 Reexecutar os testes, conferir os tipos, compilar e inspecionar as duas pontas do IPC e os destinos permitidos.
- [x] T02 Executar o roteiro abaixo, registrar a comparação de bytes, as falhas induzidas e a inspeção visual. Identificar seletores simulados e passos manuais.
- [x] T03 Atualizar o README da raiz com formatos, escopo, Ctrl+S, cancelamento, conflitos e limites de detecção. Conferir links e registrar evidências.

## Roteiro desktop

1. Preparar um grupo com dois projetos de teste, componentes compartilhados e recursos binários de exemplo. Guardar cópias independentes dos bytes iniciais e esperados. Incluir um caminho relativo fora da pasta do projeto. Usar só dados descartáveis.
2. Executar `npm start`. Abrir grupo e projeto isolado. Para cada extensão editável, alterar uma palavra de um procedimento, salvar pelo botão ou Ctrl+S, fechar e reabrir. Conferir visualmente indicador, codificação e resultado. Comparar os bytes com os esperados, inclusive cabeçalho, propriedades, atributos, espaços e quebra final.
3. Variar Windows-1252 com euro, UTF-8 com e sem BOM, UTF-16 LE e BE com BOM, ASCII puro e arquivo vazio. Incluir CRLF, LF, CR e mistura. Testar a política de ambiguidade do README, cancelamento e caractere incompatível. Conferir que salvar sem mudanças não altera a data de modificação.
4. Testar desfazer, refazer, Ctrl+S repetido, mudança rápida de seleção e as três ações de saída ao trocar componente, abrir projeto e fechar a janela. Cancelar o seletor de outro projeto. Verificar que falha de gravação cancela a saída.
5. Alterar externamente o fonte, removê-lo e bloquear a substituição em tentativas separadas. Verificar que o rascunho sobrevive e que é possível recuperar ou tentar novamente. Testar ID antigo, caminho arbitrário e destino redirecionado. Confirmar que manifestos e binários conservam os hashes iniciais.

## Aceite e testes da etapa

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Entrega integrada | Executar T01 | Testes, tipos e build aprovados, autorizações inspecionadas | `npm test`, `npm run typecheck`, `npm run build` e revisão |
| Matriz descartável | Executar T02 | Bytes coincidem com os esperados e erros conservam o rascunho | Roteiro 1–5 e comparação binária |
| README atualizado | Executar T03 | Comandos e política coincidem com o aplicativo | Revisão de instruções e links |

As três verificações são obrigatórias. HTTP de serviço, publicação e compilação dos programas VB6 ficam fora do fluxo local de edição.
