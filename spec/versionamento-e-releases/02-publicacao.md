# 02 — Publicação e QA

Etapa 2 após 01. Cobre FR-003, NFR-001 e NFR-002 do [painel](README.md). Reservar CI, main, tag e GitHub Release ao orquestrador. Não sobrescrever referências existentes.

- [x] T01 Validar a versão do pacote, notas, testes, tipos e build.
- [x] T02 Publicar main e verificar o CI no GitHub.
- [x] T03 Criar e enviar a tag anotada no commit aprovado e verificar a publicação.

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Versão 0.1.0 | Validar localmente | Testes, tipos, build e notas aprovados | npm run verify e node scripts/release-notes.mjs v0.1.0 |
| main publicada | Rodar workflow | Aprovação no Windows | GitHub Actions |
| Tag v0.1.0 | Finalizar publicação | Referência correta e release pública | git ls-remote e GitHub Releases |

Se o CI falhar, registrar a causa antes de prosseguir. Não alterar uma tag publicada. A validação de uma nova versão segue o [guia](../../CONTRIBUTING.md).
