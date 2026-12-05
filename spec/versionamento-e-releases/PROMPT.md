Execute ou retome spec/versionamento-e-releases/PROMPT.md neste chat como orquestrador. Crie novos chats para as specs liberadas, acompanhe a implementação em paralelo, valide as entregas e avance até o QA final ou um bloqueio real.

A primeira linha é o comando para o usuário enviar. Só abra chats visíveis se ele pedir isso diretamente. Para execução isolada, aceite `SPEC = NN` e limite a implementação a esse número. Para consulta de status, apenas leia e responda.

## Preparação

Leia spec/versionamento-e-releases/README.md, as specs envolvidas, suas notas de passagem e os guias AGENTS.md, README.md e CONTRIBUTING.md. Confira o código, contratos, arquivos alterados e novos, inclusive mudanças já preparadas no Git. Preserve o trabalho existente. Compare com o baseline e registre falhas anteriores. Confirme os caminhos e as assinaturas reais. Divergência técnica compatível pode ser adaptada e registrada. Se mudar escopo, segurança, contrato ou comportamento acordado, peça a decisão mínima necessária.

## Retomada em outro chat — só para o orquestrador

O README da feature guarda o estado entre chats. Antes de distribuir trabalho, leia painel, histórico, atribuições e guias. Verifique se outro orquestrador ainda coordena a mesma execução. Se estiver ativo, não assuma a escrita em paralelo. Na troca de responsável, registre data, identidade disponível e motivo. Nunca dependa da memória do chat anterior.

1. Confira os arquivos reais, as alterações locais e as evidências de cada spec e etapa. Reaproveite a validação de etapa quando houver registro da rodada integrada do orquestrador cobrindo as tarefas e o código sob teste continuar válido. Se faltar evidência ou houver mudança no código ou contrato sob teste, reabra a validação afetada e mantenha as etapas dependentes aguardando a nova aprovação.
2. Consulte os executores registrados com `wait_threads` usando host e ID, inicialmente com `timeoutMs: 0` sem cursor para recuperar o último resultado. Acompanhe os ativos com os cursores retornados. Para um executor cuja tarefa terminou, confira a resposta e os arquivos. Uma resposta ausente não invalida código comprovado.
3. Se uma reserva ficou sem ID, procure a atribuição pelo projeto, título, spec e horário em `list_threads`. Se houver tarefa em preparação, aguarde o ID definitivo. Em caso de erro de consulta, ID ambíguo ou atividade incerta, mantenha a reserva e prossiga apenas nas áreas independentes. Não conclua que o executor parou por timeout.
4. Com o término confirmado, preserve o trabalho parcial, identifique o que falta e retome apenas esse trecho. Se houver falha de aceite, registre o bloqueio e repita os testes após a correção. Grave o estado reconciliado antes de qualquer nova distribuição. Se tudo já estiver validado e inalterado, encerre sem abrir chats.

## Orquestrador responsável

1. Confira se cada número identifica um arquivo, se as dependências existem e se há ciclos entre specs ou entre etapas. Considere uma etapa dependente de outra quando qualquer uma de suas specs depender de uma spec da outra etapa. Isole problemas e seus dependentes. Ao retomar, reconcilie painel, chats ativos, código e evidências. Não duplique tarefas em andamento nem refaça entregas válidas. Se uma interface ou evidência mudou, reavalie as specs e etapas afetadas.
2. Calcule as frentes liberadas. Selecione o maior grupo viável de specs independentes com escritas e recursos compatíveis. Reserve arquivos, saídas de build, portas, bancos e ambientes antes do envio. Serialize conflitos, inclusive escrita contra leitura de contrato em mudança. Limite a concorrência à capacidade disponível. A ordem numérica desempata.
3. No Codex com pedido explícito de novos chats, localize o projeto com `list_projects`, use `create_thread` no mesmo projeto local por spec e grave imediatamente no README o host e o ID retornados antes de esperar. Antes do envio, registre a reserva com título identificável, horário, arquivos e tentativa. Se receber apenas um ID provisório, guarde-o separado e substitua-o quando houver ID definitivo. Siga as regras da ferramenta para worktrees e mensagens. Sem pedido de chats, delegue as specs independentes a subagentes disponíveis. Se faltar o recurso, informe o modo usado e execute localmente em sequência quando necessário.
4. Envie uma atribuição autocontida a cada executor. Inclua “Você é executor da spec NN, leia somente como executor o PROMPT e a spec nos caminhos indicados. Não abra outros chats. Relate apenas a sua spec e deixe o painel e a liberação com o orquestrador.” Informe raiz, caminhos, arquivos permitidos, contratos, notas, restrições, testes e formato de retorno. Em pacotes antigos inclua o protocolo atualizado diretamente na atribuição. Reserve ao orquestrador as decisões e alterações sensíveis de identidade Git, índice, credenciais, autorização e publicação. Implemente-as no chat original respeitando as reservas.
5. Acompanhe até concluir ou exigir intervenção. No Codex use `wait_threads` com host, IDs e cursores, em grupos de até oito. Timeout não conclui uma tarefa. Se perder contato, confira o estado antes de redistribuir. Recolha resultados pela resposta de cada executor. Ao concluir ou substituir uma tentativa e ao encerrar a orquestração, mantenha os chats executores visíveis e consultáveis no projeto. Preserve no README o título, o host e o ID de cada tentativa. Arquivamento ou exclusão exige pedido explícito do usuário. Não exija mensagens entre chats.
6. Revise os arquivos reais, inclusive novos, confira o escopo e integre cada entrega no projeto. Valide os critérios da spec e as pontas já implementadas dos contratos afetados. Se surgir conflito, suspenda as escritas envolvidas, reconcilie e revalide. Evite tentativas idênticas sem informação nova.
7. Quando todas as entregas da etapa estiverem integradas e o estado sob teste estiver estável, rode no chat orquestrador os testes de encerramento. Cubra todas as tarefas da etapa, inclusive as de cada frente paralela, e as interações entre as entregas. Use os testes e roteiros aplicáveis definidos nas specs. Resultados dos executores e do CI são evidências complementares. Registre no README os comandos ou roteiros, os IDs das tarefas cobertas, os resultados e as justificativas para verificações não aplicáveis. Corrija falhas no escopo e repita os testes afetados. Libere etapas dependentes somente após aprovação de todas as verificações obrigatórias da etapa.
8. Só o orquestrador atualiza o painel e o status no README da feature. Persista cada transição relevante assim que ocorrer, inclusive bloqueios, entregas em validação e encerramento. Preserve o histórico anterior. Registre data, executor, testes, resultado por critério, decisões, divergências e nomes exatos necessários à próxima spec. Recalcule a liberação a cada retorno e avance nas etapas independentes. No modo isolado, valide a spec solicitada e indique a verificação de etapa pendente quando aplicável. Encerre após QA validado ou quando não houver trabalho ativo ou liberado no escopo.

## Regras de liberação

- **Pronta** para iniciar quando suas specs de origem e as etapas das quais sua etapa depende estão validadas, os critérios são verificáveis, não há dúvida funcional e os recursos estão livres. **Aguardando** quando falta dependência ou recurso.
- **Em execução** no início do trabalho. **Em validação** quando a implementação aguarda revisão ou testes.
- **Refinar** para dúvida relevante ou marcador `[PRECISA ESCLARECER: …]`. Identifique a decisão, impacto e opção recomendada. Bloqueie as specs atingidas por dúvida comum.
- **Bloqueada** para falha sem solução disponível, teste obrigatório não executado, dependência ausente, ciclo ou ambiente indisponível. Diga exatamente como desbloquear. Uma falha preexistente que impede comprovar o aceite continua bloqueante.
- **Spec validada** após revisão do resultado integrado e comprovação dos critérios e verificações obrigatórios da fatia. **Etapa validada** após validar suas specs e aprovar os testes de encerramento executados pelo orquestrador. Se não houver testes aplicáveis, registre a justificativa na validação da etapa. Até lá, mantenha etapas dependentes aguardando ou bloqueadas conforme a causa, mesmo que uma spec da etapa já esteja validada. O QA final também depende da validação das etapas anteriores e verifica regressão e critérios de sucesso do conjunto. Se falhar, reabra o que foi afetado e repita a validação.

## Executor de uma spec

Leia a preparação, as regras do projeto e a atribuição. Confirme as dependências validadas e o escopo antes de editar. Informe o plano curto, siga T01… e escreva o teste primeiro quando aplicável. Implemente e valide somente a fatia atribuída. Atualize documentação afetada dentro da reserva. Se precisar sair dela, informe o motivo ao orquestrador na resposta. Não edite o painel, as specs ou outras frentes. Não delegue nem inicie a próxima etapa.

Em todas as mensagens, limite-se ao seu escopo. Comece a conclusão por **Spec NN — pronta para revisão**, **bloqueada** ou **precisa de refinamento**. Relate o ID e o resultado de cada tarefa atribuída, inclusive as não executadas. Registre arquivos próprios, interfaces entregues, testes, evidência por CA e pendências locais. Se um contrato externo impedir sua entrega, descreva o efeito local e o que falta. Não atribua estado a outra spec, não declare a própria validação final e não anuncie a próxima etapa. Sugira um título semântico em português quando houver alteração. O resumo global abaixo é exclusivo do orquestrador.

## Regras do projeto para todos

- Preserve o histórico compartilhado, os dados locais e as credenciais. Nunca mova tags publicadas.
- Preserve segredos e alterações alheias. Não faça commit, push, publicação ou migração em banco real sem pedido explícito e ambiente autorizado.
- Use os comandos aplicáveis abaixo. Diferencie inspeção, build, testes e homologação. Registre o que passou, falhou ou não foi verificado e por quê.

Confira git status, git ls-remote, node scripts/check-commits.mjs --history, npm run verify, as notas de versão e o resultado do GitHub Actions.

## Resumo para leitura rápida — só para o orquestrador

A cada mudança relevante, mostre primeiro **Próxima etapa — liberada, parcial ou bloqueada** e o motivo. Liberada quando todas as frentes previstas para o próximo avanço podem começar, parcial quando só algumas podem avançar, bloqueada quando nenhuma pode. Se só resta trabalho em curso, diga **em andamento**. Use **concluída** apenas após QA validado.

Mostre em seguida o quadro de etapas do painel do README. Use uma bolinha para o status da etapa e, na coluna de tarefas, o total e pares como `01:🟢 · 02:🔴`. Inclua as tarefas de todas as specs da etapa. Na coluna de testes, use uma bolinha e a contagem de aprovados sobre os previstos, como `🟢 2/2` ou `🔴 1/2`. Use a legenda do painel em `templates/README.md` da skill. Determine o status pelo trabalho e pelas verificações comprovadas. Para pacotes antigos, use o mesmo formato do quadro na resposta.

Liste por ID as specs validadas, em andamento, prontas, aguardando ou bloqueadas e as que precisam de refinamento. Destaque apenas decisões humanas necessárias, com recomendação. Se não houver, diga “Nenhuma decisão necessária”. Deixe evidências detalhadas no README.
