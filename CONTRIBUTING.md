# Contribuir com a IDE VB6

## Preparar o ambiente

Use Windows, Git e Node.js 24 ou superior. Após clonar, execute na raiz do projeto.

```powershell
npm ci
npm run git:setup
npm run verify
```

O segundo comando configura `core.hooksPath` apenas neste clone. Se você já tem hooks locais, integre o validador de mensagens ao seu fluxo antes de alterar essa configuração. Confira [AGENTS.md](AGENTS.md) para as regras comuns a pessoas e agentes.

## Mudanças

1. Consulte a spec em andamento. Planeje mudanças de produto com `planejar-spec` e siga as dependências do painel.
2. Parta de uma main atualizada. Use branches curtas como `codex/busca-por-simbolo`, `feat/procedimentos` ou `fix/encoding`.
3. Escreva testes, implemente e execute `npm run verify`. Para a interface e IPC, rode `npm start` e teste em cópias descartáveis. Não suba projetos de clientes nem capturas com dados reais.
4. Confira `git diff --cached --check` e revise os arquivos preparados. Envie um PR para main com o título no formato de commit, a spec e as evidências. Prefira squash com título revisado quando houver commits intermediários.

## Conventional Commits

Usamos `tipo(escopo)!: descrição`. Escopo e exclamação são opcionais. Use descrição objetiva em português e escopo em minúsculas. Indique mudanças incompatíveis com `!` e explique a migração no corpo em um rodapé `BREAKING CHANGE:`.

| Tipo | Uso |
| --- | --- |
| feat, fix, perf | Funcionalidade, correção ou desempenho |
| refactor, style | Reestruturação ou formatação |
| docs, test | Documentação ou testes |
| build, ci, chore, revert | Dependências, automação, manutenção ou reversão |

Exemplos válidos incluem `feat(editor): lista procedimentos` e `fix(ipc): rejeita revisão vencida`. O hook valida o título localmente. O CI confere os commits sem merge da alteração e o título do PR.

## Versões e releases

Use SemVer com tags anotadas `vMAJOR.MINOR.PATCH`. Corrija defeitos em PATCH, acrescente funcionalidades compatíveis em MINOR e reserve MAJOR para incompatibilidades. Durante 0.x, documente incompatibilidades em uma nova MINOR. A versão 1.0 representa o primeiro contrato estável.

1. Defina a versão de publicação e atualize package.json e package-lock.json juntos com `npm version 0.2.0 --no-git-tag-version`, usando a versão planejada. Escreva uma seção `## 0.2.0` no [changelog](CHANGELOG.md). Registre funcionalidades, correções e limitações relevantes.
2. Faça um commit como `chore(release): prepara v0.2.0`. Integre em main após revisão e validação. Confira o QA da spec e exija uma árvore limpa.
3. Com autorização para publicar, valide o conteúdo com `node scripts/release-notes.mjs v0.2.0`. No commit aprovado de main, execute `git tag -a v0.2.0 -m "IDE VB6 v0.2.0"` e `git push origin refs/tags/v0.2.0`.
4. Acompanhe o workflow no GitHub Actions. Ele verifica a versão e a origem da tag, repete os testes e o build no Windows e publica as notas na GitHub Release. O GitHub fornece os arquivos de código-fonte. Ainda não há instalador.
5. Confira a release publicada, o commit e as notas. Em falha transitória, reexecute o workflow. Corrija defeitos em uma nova versão. Não mova tags publicadas.
