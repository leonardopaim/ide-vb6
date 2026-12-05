# 03 — Salvamento individual e em lote

## Objetivo e cobertura

Gravar cada documento pendente de forma independente e apresentar resultados confiáveis. Cobre HU-2, FR-003, FR-004, NFR-001 e NFR-003 do [README](README.md).

## Execução e liberação

Etapa 2, depende de 01. Paralela a 02. Reservar `src/renderer/src/save-tabs.ts` **(novo)** e `tests/save-tabs.test.ts` **(novo)**. Usar os tipos de 01 e a API de edição atual. A interface visual pertence a 04.

## Desenho

- Usar o contrato `saveTabs` do README para uma aba ou o conjunto. Selecionar as sujas na ordem visual, uma vez por chave. Capturar todas as versões no início com `DocumentState.beginSave()` de `src/renderer/src/document-state.ts:138`. Evitar que alterações realizadas enquanto outro arquivo grava entrem inesperadamente no lote.
- Passar somente o pedido individual existente a `saveSource`. Capturar erros retornados e exceções IPC separadamente por documento. Finalizar cada tentativa com `finishSave` mesmo em erro e prosseguir até o último item. Evitar dupla submissão, inclusive ao repetir o atalho.
- Vincular a resposta à instância e revisão enviadas. Preservar edição posterior, inclusive em aba que já concluiu a gravação. Uma aba limpa ao iniciar que se torne suja durante o lote fica para a próxima ação. Recalcular pendências ao terminar.
- Conservar os sucessos. Em nova tentativa, incluir somente os documentos ainda alterados. Reutilizar codificação, verificação de conflito, escrita atômica por arquivo e retorno de posição de caractere incompatível. Evitar passar caminhos ou formatos escolhidos pelo renderer.

## Tarefas

- [x] T01 Escrever testes controlando a ordem e a conclusão das promessas, inclusive rejeição IPC.
- [x] T02 Implementar o coordenador de gravação compartilhado pelos dois comandos e o retorno por chave.
- [x] T03 Validar com o armazenamento de produção e fontes temporários em formatos diferentes, incluindo conflito intermediário.

## Aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| A, B e C sujos e D limpo | B falha ou lança exceção | A e C salvos, B pendente com motivo, D sem escrita | `npm test` |
| Lote em curso | Editar C antes da vez dele e repetir o atalho | Uma gravação da versão capturada e edição nova preservada | Teste com promessas controladas |
| B corrigido após falha | Salvar todos outra vez | Apenas B é enviado se os demais estão limpos | `npm test` |
| Arquivos em formatos distintos | Salvar e comparar bytes | Cada arquivo mantém seu próprio formato | Teste integrado de armazenamento |

Encerrar T01–T03 com os três comandos da etapa 2. O QA de 05 confere os mesmos resultados no Electron.
