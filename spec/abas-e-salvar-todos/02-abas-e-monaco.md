# 02 — Barra de abas e modelos Monaco

## Objetivo e cobertura

Criar os componentes de navegação e preservar o contexto visual. Cobre HU-1, FR-001, FR-002, FR-005 e NFR-002 do [README](README.md).

## Execução e liberação

Etapa 2, depende de 01. Paralela a 03. Reservar em `src/renderer/src/` os arquivos `TabBar.vue` **(novo)**, `editor-models.ts` **(novo)** e `CodeViewer.vue`, além de `tests/editor-models.test.ts` **(novo)**. Usar estilos locais. Preservar a entrada atual do editor até a integração de 04. Build integrado reservado ao orquestrador.

## Desenho

- A barra recebe as abas e a chave ativa da sessão. Emite pedidos de ativação e fechamento por chave. Exibir nome, indicador de alteração, falha e botão de fechar com nome acessível. Diferenciar homônimos por pasta ou projeto e disponibilizar caminho completo. Permitir rolagem horizontal e manter a ativa visível.
- Oferecer navegação por teclado, foco visível e seleção anunciada. Fechar uma aba inativa não deve ativá-la antes da confirmação. Tratar a última aba e a ausência de documentos.
- Em `CodeViewer.vue:36` e `:73`, separar a vida do editor visual da vida do modelo. Usar um editor, um modelo por aba e geração, `saveViewState`, `setModel` e `restoreViewState`. Evitar recriar texto ou limpar o histórico na troca.
- Associar cada evento de edição à chave e geração de origem, inclusive desfazer e refazer. Preservar LF lógico e o U+FEFF inicial do corpo. Desanexar antes de liberar inscrições e modelos. Trocar a geração apenas após releitura bem-sucedida.
- Disponibilizar os componentes para integração em 04 sem alterar `App.vue` nesta etapa. Testar a gestão de recursos com adaptador controlável e confirmar o Monaco real em 05.

## Tarefas

- [x] T01 Criar testes de alternância, retenção de contexto e descarte de modelos.
- [x] T02 [P] Implementar a barra e os eventos de navegação e fechamento.
- [x] T03 [P] Implementar a gestão dos modelos e adaptar o editor mantendo a entrada de documento único funcional.

## Aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| A e B com posições distintas | Alternar dez vezes | Dois modelos, contexto próprio e uma inscrição por modelo | Teste do adaptador e QA |
| Nomes iguais e largura reduzida | Ativar ou fechar pelo teclado | Destinos distinguíveis e aba ativa visível | Inspeção em 04 e 05 |
| Aba fechada ou reinterpretada | Chegar evento da geração anterior | Evento ignorado e modelo antigo liberado uma vez | `npm test` |

Encerrar T01–T03 com os três comandos da etapa 2. O orquestrador confere as duas interfaces produtoras antes da ligação com a janela.
