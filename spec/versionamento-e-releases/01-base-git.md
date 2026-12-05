# 01 — Base Git e agentes

Etapa 1 sem dependências. Cobre FR-001, FR-002 e NFR-001 do [painel](README.md). Reservar o índice Git, documentação, scripts e configurações do repositório ao orquestrador.

- [x] T01 Conferir remoto, definir main, configurar identidade local privada e proteger dados locais.
- [x] T02 Definir instruções comuns aos agentes, hook e testes de Conventional Commits.
- [x] T03 Revisar o conteúdo preparado e criar commits separados por finalidade.

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Mensagens válidas e inválidas | Validar título | Aceitar somente os tipos e formatos acordados | node --test scripts/check-commits.test.mjs |
| Histórico local | Inspecionar arquivos e assuntos | Sem material privado e com títulos válidos | git ls-files, git diff --cached --check e node scripts/check-commits.mjs --history |
