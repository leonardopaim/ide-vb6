# 01 — Formato original e contrato de edição

## Objetivo e cobertura

Reconstruir os bytes de um fonte após uma edição localizada. Cobre HU-1, HU-2, FR-002, FR-003, NFR-001 e NFR-003 do [README](README.md).

## Execução e liberação

Etapa 1, sem dependências. Reservar `src/shared/workspace.ts:29`, `src/main/vb6-project.ts:23`, `src/main/source-format.ts` **(novo)** e `tests/source-format.test.ts` **(novo)**. Reservar também `package.json` e `package-lock.json` se o codec exigir uma dependência direta. O orquestrador consolida os tipos antes de liberar 02 e 03.

## Desenho

- Preservar o retorno de `readVbText` usado por manifestos e pelos testes em `tests/vb6-project.test.ts:40`. Compartilhar a decodificação com o leitor de documentos. Declarar os tipos do README sem tornar a API de salvamento obrigatória no preload antes de 02. Declarar uma interface de edição separada para uso no preload de 02 e na tipagem de window.workspace de 03.
- Fazer `decodeSource(bytes)` registrar os bytes da assinatura separadamente do corpo, a ordem dos bytes, as interpretações possíveis sem perda e os separadores. Tratar somente a assinatura inicial como BOM. Rejeitar conteúdo malformado com BOM ou binário incompatível. Confirmar que recodificar o original reproduz os bytes exatos antes de habilitar escrita.
- Fazer `encodeSource(text, format)` produzir o formato confirmado, validando o retorno ao mesmo texto. Recusar Unicode inválido ou caractere sem representação com posição e código Unicode. Cobrir o euro e as aspas tipográficas de Windows-1252, que exigem tabela própria. Evitar substituição silenciosa por interrogação ou caractere de reposição.
- Reconhecer CRLF como uma quebra, além de LF e CR. Para quebras novas usar o separador predominante, com desempate pelo primeiro e padrão CRLF se ausente. Preservar os separadores existentes e a presença ou ausência de quebra final salvo edição explícita. Manter espaços, tabulações, caracteres combinados e atributos.

- Testar explicitamente ASCII vazio ou puro, C3 A7 ambíguo, E7 e a reabertura voluntária em UTF-8. Seguir a prioridade definida no README. A reabertura altera a interpretação na sessão, sem converter o arquivo.

## Tarefas

- [x] T01 Criar casos de bytes esperados literais para formatos, ambiguidades, quebras e erros.
- [x] T02 Implementar leitura reversível, recodificação estrita e metadados de linhas, preservando o explorador.
- [x] T03 Publicar os tipos de edição e conferir a compatibilidade com os consumidores existentes.

## Aceite e testes

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Windows-1252, UTF-8 com ou sem BOM e UTF-16 LE/BE com BOM | Recodificar sem editar | Os bytes são idênticos, inclusive em arquivo vazio e só com BOM | `npm test` |
| Texto com CRLF, LF, CR ou mistura | Editar uma palavra | Somente o trecho editado muda | `npm test` |
| Windows-1252 com euro e aspas curvas | Inserir emoji | O codec recusa com posição, sem produzir bytes parciais | `npm test` |
| BOM com corpo inválido ou sequência Unicode truncada | Abrir ou codificar | A operação falha sem conversão silenciosa | `npm test` |

Encerrar T01–T03 com `npm test` e `npm run typecheck`. Os quatro testes originais devem continuar passando. O QA confirma os mesmos casos após a passagem pelo Monaco.
