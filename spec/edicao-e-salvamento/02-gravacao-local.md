# 02 — Gravação local e autorização por documento

## Objetivo e cobertura

Salvar uma revisão autorizada do componente, preservando o original em caso de falha anterior à substituição. Cobre HU-1, HU-3, FR-003, FR-005, NFR-001 a NFR-003 do [README](README.md).

## Execução e liberação

Etapa 2, depende de 01. Pode avançar com 03 após estabilizar os tipos. Reserva exclusiva de `src/main/index.ts:15`, `src/preload/index.ts:4`, `src/main/source-store.ts` **(novo)** e `tests/source-store.test.ts` **(novo)**. Usar diretórios temporários próprios. O orquestrador responde pela autorização e pela substituição no disco.

## Desenho

- Implementar os contratos do README nas duas pontas do IPC. Validar remetente, estrutura, revisão opaca emitida para aquela leitura, vínculo com a janela, catálogo, ID e destino. Recusar campos de caminho, extensões estranhas e documentos sem leitura prévia. Revalidar ao mudar de projeto, inclusive durante solicitações pendentes.
- Registrar bytes ou hash SHA-256, identidade do arquivo, caminho canônico e formato no processo principal. Resolver aliases do mesmo destino. Recusar redirecionamento por link trocado, destino removido, arquivo especial ou somente leitura. Nunca criar um fonte ausente.
- Serializar gravações por destino e a troca do catálogo. Validar o texto com 01 antes de tocar no original. Se o conteúdo coincidir com a base, dispensar escrita. Se houver alteração externa, retornar conflito e preservar o rascunho.
- Gravar em temporário exclusivo no mesmo diretório, sincronizar, fechar e conferir novamente identidade e conteúdo imediatamente antes da substituição. Usar substituição atômica suportada no Windows, sem truncar nem apagar antes o original. Limpar somente o temporário da tentativa. Atualizar a revisão após sucesso e impedir que pedidos antigos sobrescrevam o resultado.
- A comparação prévia tem uma janela de corrida com escritores externos. Documentar esse limite, testar bloqueios no Windows e evitar prometer exclusão mútua entre programas.

- Implementar também a negociação de saída do README, com uma solicitação pendente por janela. Coordenar menu, atalhos, fechamento e saída do aplicativo. Validar o token antes de liberar a transição.

## Tarefas

- [x] T01 Escrever testes de gravação sucessiva, concorrência, ID inválido, troca de catálogo, alias, conflito e falha antes da substituição.
- [x] T02 Implementar armazenamento de revisões e escrita segura com o codec de 01.
- [x] T03 Ligar o armazenamento ao IPC, validar mensagens e manter a autorização durante abertura cancelada ou falha.

## Aceite e testes

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Dois pedidos para a mesma revisão | Ambos tentam mudar o arquivo | Uma revisão vence e a outra fica obsoleta | `npm test` |
| Arquivo alterado externamente com mesmo tamanho ou removido | Salvar | Preservar a versão externa ou a ausência | `npm test` |
| Acesso negado ou falha de substituição | Salvar | Original íntegro, erro recuperável e tentativa seguinte possível | Teste com falha induzida e QA em Windows |
| Caminho arbitrário ou ID de catálogo anterior | Invocar IPC | Recusar antes da escrita | Testes de autorização e roteiro de 04 |

Encerramento de T01–T03 junto com 03 conforme o README. O QA integrado verifica a janela real e um projeto descartável.
