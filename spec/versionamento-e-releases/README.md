# Versionamento e releases

## Painel de execução

**Concluída — repositório público e primeira release verificados.**

| Etapa | Status | Tarefas | Verificações |
| --- | --- | --- | --- |
| 1 · Base Git e agentes | 🟢 | 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Publicação | 🟢 | 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

## Objetivo e critérios

Publicar a IDE existente com histórico rastreável e um fluxo de contribuição comum a pessoas e agentes. O proprietário autorizou os commits e a configuração de tags e releases no repositório indicado. O remoto estava vazio. Usar a versão 0.1.0 já declarada no pacote.

- FR-001 · O repositório deve incluir código, testes, documentação e especificações com títulos de commit convencionais.
- FR-002 · Agentes devem consultar [AGENTS.md](../../AGENTS.md) como referência comum e seguir o [guia de contribuição](../../CONTRIBUTING.md).
- FR-003 · A tag anotada deve corresponder à versão do pacote e do lockfile e a uma seção do changelog. A GitHub Release deve apontar para o commit validado.
- NFR-001 · O histórico público deve excluir credenciais, IDs locais de chats, projetos privados, caches e builds.
- NFR-002 · O CI deve executar testes, tipos e build no Windows antes de publicar. Somente a etapa de publicação recebe permissão de escrita.

## Ordem e histórico

1. [Base Git e agentes](01-base-git.md) reúne as regras e os commits iniciais.
2. [Publicação e QA](02-publicacao.md) depende de 01. O responsável pela publicação é o orquestrador.

Em 05/12/2026 a IDE tinha 107 testes aprovados, build e QA desktop validados. O GitHub não tinha branches ou tags. Escopo inicial de distribuição por código-fonte. Instalação empacotada, regras administrativas de proteção da branch e publicação no npm ficam fora desta entrega.

01 aprovada. Índice e histórico revisados, identificadores de chats preservados apenas no armazenamento local e hooks ativos. 02 T01 aprovada. npm run verify concluiu tipos e build. O teste de junção pulado no sandbox passou na repetição completa com 111/111. Notas da versão 0.1.0 validadas.

02 T02 aprovada no [CI da main](https://github.com/leonardopaim/ide-vb6/actions/runs/47581491115). A tag anotada v0.1.0 aponta para o commit 1859b8c, confirmado no remoto.

02 T03 aprovada. O [workflow da tag](https://github.com/leonardopaim/ide-vb6/actions/runs/47581593969) validou a origem e a versão, rodou as verificações no Windows e publicou a [release v0.1.0](https://github.com/leonardopaim/ide-vb6/releases/tag/v0.1.0). A API pública confirmou que a versão é definitiva e que as notas coincidem com o changelog.
