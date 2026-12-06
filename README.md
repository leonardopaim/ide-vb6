# IDE VB6

Aplicativo desktop para abrir projetos existentes de Visual Basic 6 no Windows, navegar pelos componentes e editar seus fontes no Monaco.

[Releases](https://github.com/leonardopaim/ide-vb6/releases) · [Histórico de versões](CHANGELOG.md) · [Contribuição](CONTRIBUTING.md) · [Instruções para agentes](AGENTS.md)

## Rodar no Windows

Com Node.js 24 ou superior, execute na raiz do projeto.

```powershell
npm ci
npm run dev
```

Clique em **Abrir projeto** ou pressione **Ctrl+O** e selecione um projeto `.vbp` ou um grupo `.vbg` local. Na primeira execução, o pacote Electron pode baixar seu executável. O VB6 pode permanecer fechado durante a edição.

## Editar e salvar

1. Selecione no explorador um módulo `.bas`, uma classe `.cls`, um formulário `.frm`, um controle `.ctl` ou um designer `.dsr`. Cada fonte abre em uma aba com o texto integral, incluindo declarações, propriedades e atributos. Em um grupo, referências ao mesmo destino ativam a aba existente. Fontes homônimos em pastas diferentes têm abas próprias.
2. Alterne entre abas para continuar de onde parou. Cada aba mantém as edições, a seleção, o cursor, a rolagem e o histórico de **Ctrl+Z** e **Ctrl+Y**. Um ponto indica alterações pendentes na aba, e o rodapé mostra a codificação, a presença de BOM e o tipo de quebra de linha do fonte ativo.
3. Clique em **Salvar** ou pressione **Ctrl+S** para gravar o fonte da aba ativa. Clique em **Salvar todos** ou pressione **Ctrl+Shift+S** para gravar, na ordem das abas, os fontes que tinham alterações no início do lote, inclusive os de abas inativas. Arquivos limpos ficam intactos.

Com o foco na barra de abas, use **←** e **→** para alternar, **Home** e **End** para ir à primeira e à última aba e **Delete** para fechar a aba em foco. Clique no **×** de uma aba para fechá-la ou pressione **Ctrl+W** para fechar a aba ativa. Se ela tiver alterações pendentes, as opções **Salvar**, **Descartar** e **Cancelar** se aplicam somente a essa aba. Uma falha ao salvar mantém a aba aberta com o rascunho.

Se uma gravação falhar durante o lote, a IDE continua com os outros arquivos. O resultado mostra os arquivos pendentes e o motivo de cada falha. Clique no caminho para ativar a aba correspondente. Corrija o problema e use **Salvar** na aba ou **Salvar todos** para tentar novamente com as pendências atuais. As gravações anteriores permanecem no disco. Edições feitas durante o lote continuam pendentes quando forem diferentes da versão gravada.

O editor grava apenas fontes do catálogo ativo. Manifestos `.vbp` e `.vbg` e recursos binários, como `.frx` e `.ctx`, ficam intactos. O aplicativo permite edição textual dos blocos de designer. Criação de fontes, **Salvar como**, gravação automática e designer visual ficam fora do escopo.

## Gerar EXE no Windows

Use uma instalação confiável e licenciada do Visual Basic 6 original, com as referências, bibliotecas e controles do projeto disponíveis. Compile apenas projetos confiáveis. O compilador externo roda com as permissões do usuário.

1. No Explorador, clique em **VB6.EXE…** e selecione o executável da instalação. Expanda **Compilador** para conferir o caminho. A opção fica salva no perfil local e pode ser trocada pelo mesmo botão. Se o arquivo mudar, selecione-o novamente.
2. Abra um projeto `.vbp` do tipo `Exe` ou um grupo `.vbg` com um único projeto inicial desse tipo. Confira o nome acima da árvore. O grupo não recompila as dependências.
3. Salve os rascunhos que deseja incluir. Com alterações pendentes, **Gerar EXE** fica desativado. O comando usa os arquivos em disco.
4. Clique em **Gerar EXE**. Se ainda faltar configurar o compilador, escolha-o na janela que abrir. A IDE chama `/MAKE` com limite de dez minutos. Cada tentativa recebe uma pasta nova `VB6-*` no diretório de dados da IDE. Copie o caminho exibido no resultado para localizar o EXE ou o relatório `build.log`, se produzido. A IDE não executa o binário.

Para homologar na máquina com VB6, use uma cópia do projeto e de suas dependências. Verifique o projeto inicial, o relatório, o EXE gerado e a integridade dos fontes antes de usar o resultado. Consulte a [spec de compilação](spec/gerar-exe/README.md).

## Navegar por objetos e procedimentos

Com um fonte aberto, use a barra acima do código ou abra a lista rápida.

1. Na barra, escolha um **Objeto** para filtrar os destinos. Use **Tab** para passar de **Objeto** a **Procedimento** e a **Ir**. Ao escolher um procedimento, o cursor vai para o início do identificador e o foco volta ao editor. O botão **Ir** leva novamente ao destino selecionado. A barra acompanha a posição do cursor.
2. Com o foco no editor, pressione **Ctrl+Shift+O**. A lista **Ir para procedimento** reúne as rotinas da aba ativa, independentemente do objeto escolhido na barra. Digite parte do nome da rotina, do objeto ou do tipo de procedimento. Use **↑** e **↓** para percorrer os resultados e **Enter** para ir à declaração. Use **Esc** para cancelar e voltar ao foco anterior, preservando a posição, a seleção e a rolagem. **Ctrl+O** continua abrindo projetos e grupos.

**(Geral)** reúne as rotinas sem associação a um evento e oferece **(Declarações)** para ir ao início das declarações. Nos demais objetos, a lista mostra os eventos implementados. Controles, menus e variáveis `WithEvents` reconhecidos podem aparecer com a indicação **Sem eventos implementados**. Um array de controles aparece uma vez. Os acessores aparecem em entradas separadas, como `Total (Get)` e `Total (Let)`.

A IDE reconhece `Sub`, `Function` e `Property Get`, `Let` e `Set`, inclusive com assinaturas continuadas. A associação de eventos é textual e usa o prefixo do nome da `Sub`. Rotinas com associação ambígua ficam em **(Geral)**, assim como as rotinas de um designer cuja raiz não foi reconhecida. As rotinas dos vários ramos de compilação condicional podem aparecer juntas, pois a IDE não avalia as diretivas.

A navegação usa o rascunho atual da aba em memória. Ela não consulta metadados de bibliotecas COM, não gera código de eventos e não grava arquivos.

## Ir para definição e voltar

1. Posicione o cursor sobre um nome no editor e pressione **F12** ou clique em **Ir para definição**. Se a busca for completa e encontrar um único destino, a IDE vai ao início da declaração e abre o fonte se necessário.
2. Em um grupo `.vbg`, use **Escopo da definição** para escolher um projeto ou **Todos os projetos**. A opção inicial, **Projeto da aba ativa**, usa o projeto pelo qual a aba foi aberta. A escolha vale até trocar de projeto ou grupo. Em um `.vbp` avulso, a busca usa o único projeto e o seletor fica oculto. Um mesmo fonte referenciado por vários projetos é analisado uma vez por consulta.
3. Em **Escolher definição**, confira o projeto, o arquivo, o tipo e a linha de cada destino. Clique na opção desejada ou use **↑** e **↓** e confirme com **Enter**. Se algum fonte estiver ilegível, a IDE avisa e exige escolha mesmo que só haja um resultado. Use **Esc** ou **Cancelar** para fechar a lista e voltar ao editor. Durante a leitura, use **Cancelar busca** ou **Esc** com o foco no editor ou na barra de navegação.
4. Pressione **Alt+←** com o foco no editor ou clique em **Voltar** para restaurar a seleção, o cursor e a rolagem de antes do último salto. Cada retorno consome uma origem válida, inclusive dentro da mesma aba. A IDE guarda até 50 origens em memória e ignora as de abas fechadas, editadas ou reinterpretadas. Ao trocar de projeto ou grupo, o histórico é limpo.

A busca textual ignora diferenças de maiúsculas e minúsculas e considera rotinas, acessores `Property Get`, `Let` e `Set`, parâmetros, variáveis, constantes, `Type`, `Enum`, seus membros e nomes de componentes declarados em `VB_Name`. Para nomes sem qualificador, as declarações locais à rotina têm prioridade, seguidas pelas do componente. `Private` fica restrito ao componente que declara o nome e `Friend` ao projeto de origem. A busca pode reunir declarações de vários ramos de compilação condicional e se limita aos fontes do catálogo. Bibliotecas COM e vinculação tardia ficam fora da resolução.

A IDE consulta os rascunhos atuais das abas abertas e lê os demais fontes sob demanda. A navegação preserva os arquivos em disco, as alterações pendentes e o histórico de desfazer e refazer.

## Pesquisar e substituir no projeto

Clique em **Pesquisar** ou pressione **Ctrl+Shift+F** para abrir o painel de pesquisa. Use **Substituir** ou **Ctrl+Shift+H** para mostrar também o campo **Reposição**. No Monaco, **Ctrl+F** e **Ctrl+H** continuam pesquisando e substituindo na aba ativa.

1. Digite um **Termo** e pressione **Enter** ou clique em **Pesquisar**. A busca usa texto literal de uma única linha, com espaços significativos. **Diferenciar maiúsculas** e **Palavra inteira** começam desmarcados. Com **Palavra inteira**, a IDE considera letras, marcas Unicode, números e sublinhados como parte da palavra.
2. Em um grupo `.vbg`, o escopo inicial é **Todos os projetos**. Use **Escopo** para restringir a pesquisa a um projeto. A busca inclui comentários, strings e o texto bruto dos designers nos fontes `.bas`, `.cls`, `.frm`, `.ctl` e `.dsr` do catálogo. O conteúdo atual da aba, incluindo rascunhos e reinterpretações de codificação, tem prioridade. A IDE lê os outros fontes sem abrir abas e conta uma vez cada destino compartilhado.
3. Confira o total e os resultados agrupados por caminho, com linha, coluna e trecho destacado. Clique numa ocorrência ou vá até ela com **Tab** e pressione **Enter**. A IDE abre ou ativa a aba, seleciona o trecho e devolve o foco ao Monaco. A lista continua disponível. Use **Anterior** e **Próxima** quando houver mais de uma página.

Para alterar o texto, informe uma **Reposição** literal de uma única linha. Deixe o campo vazio para excluir o trecho encontrado. Escolha **Substituir ocorrência** junto ao resultado ou **Substituir todos** para preparar as trocas da pesquisa completa. A prévia mostra o antes e o depois e o total de trocas e arquivos, incluindo outras páginas. Ela omite ocorrências cujo texto já é igual à reposição. Use **Cancelar** ou **Esc** para sair da prévia sem alterar as abas ou o disco.

Ao **Confirmar**, a IDE confere os alvos e aplica as trocas como rascunhos. Ela abre as abas necessárias e preserva as edições anteriores. **Ctrl+Z** desfaz a substituição em uma operação por aba. Para gravar, use **Salvar** ou **Salvar todos**. O salvamento continua sujeito às verificações de codificação e conflito de cada fonte.

Use **Cancelar pesquisa** para interromper a leitura. Em uma pesquisa cancelada ou incompleta, os resultados válidos ainda podem ser usados individualmente. **Substituir todos** exige uma pesquisa completa. Se houver falhas de leitura, abra a lista de **Arquivos ignorados** para conferir caminhos e motivos. Se os resultados ficarem desatualizados ou um alvo mudar antes da confirmação, clique em **Pesquisar** novamente e revise a nova prévia. Uma falha durante a aplicação pode deixar alterações nas abas já processadas. O aviso identifica os arquivos alterados e os pendentes.

A pesquisa se limita aos fontes do catálogo aberto. Expressões regulares, termos com quebras de linha, renomeação semântica, manifestos e recursos binários ficam fora desse fluxo.

## Sair, recarregar ou trocar de projeto

Ao fechar a janela, sair com **Ctrl+Q**, recarregar com **F5** ou **Ctrl+R**, ou abrir outro projeto ou grupo com **Abrir projeto** ou **Ctrl+O**, a IDE verifica as alterações pendentes. Com um único arquivo alterado, oferece **Salvar**, **Descartar** e **Cancelar**. Com dois ou mais, mostra uma única lista de caminhos e oferece **Salvar todos**, **Descartar todos** e **Cancelar**.

**Cancelar** mantém a sessão e os rascunhos. Se houver falha ou se restarem alterações após gravar, a ação fica interrompida. Ao trocar de projeto, **Descartar** ou **Descartar todos** só elimina os rascunhos quando o novo projeto ou grupo abre com sucesso. Se você cancelar o seletor ou se a abertura falhar, as abas e os rascunhos ainda pendentes permanecem na sessão atual.

## Codificação e quebras de linha

- Um BOM reconhecido identifica UTF-8, UTF-16 LE ou UTF-16 BE. A gravação mantém a codificação e o BOM do fonte aberto.
- Para fontes sem BOM, a IDE adota a única interpretação textual que preserva os bytes, quando houver apenas uma. Por preferência do usuário, a IDE assume **Windows-1252** quando tanto Windows-1252 quanto UTF-8 são interpretações válidas, inclusive em arquivos vazios e ASCII puro. O rodapé indica **Windows-1252 presumido**.
- Se um fonte sem BOM estiver em UTF-8, use **Reabrir como UTF-8**. Por exemplo, os bytes `C3 A7` aparecem como `Ã§` na interpretação presumida e como `ç` em UTF-8. A escolha vale para o documento reaberto e seus salvamentos, mantendo o arquivo sem BOM. Se a aba tiver alterações pendentes, a IDE pede **Salvar**, **Descartar** ou **Cancelar** antes de reabrir. Uma interpretação inválida mantém o documento anterior e exibe o erro.
- O salvamento preserva espaços, quebras de linha e trechos intocados. Novas quebras seguem o tipo predominante, com desempate pela primeira ocorrência. Em um arquivo sem quebras, a primeira é CRLF.
- Se um caractere for incompatível com a codificação ativa, o aplicativo recusa o salvamento e indica onde corrigir o texto. A gravação mantém a codificação atual. Para ler os manifestos, a IDE continua tentando UTF-8 primeiro quando o arquivo está sem BOM e usa Windows-1252 se UTF-8 for inválido.

## Conflitos e erros de gravação

A IDE compara a identidade, o caminho resolvido e os bytes do destino com a versão lida e repete a conferência antes de substituir o arquivo. Se o fonte mudou, foi removido ou passou a apontar para outro destino, a IDE avisa e mantém o rascunho quando detecta o conflito.

Para reconciliar versões, copie as alterações que quiser preservar e clique em **Recarregar do disco…**. Escolha **Descartar e recarregar** para abrir a versão atual ou **Cancelar** para continuar com o rascunho. Em caso de erro de acesso, restaure a permissão de escrita e tente salvar de novo.

Ainda existe uma janela de corrida entre a última conferência e a substituição. Uma gravação de outro editor nesse intervalo pode ser sobrescrita. Evite salvar simultaneamente o mesmo fonte em dois editores.

## Validação

```powershell
npm run verify
npm start
```

O comando `npm run verify` executa os testes, a checagem de tipos e o build. Use `npm start` para abrir o build e seguir os roteiros de validação no Windows.

O [pacote de abas e Salvar todos](spec/abas-e-salvar-todos/README.md) contém os requisitos e a matriz de validação integrada. O roteiro usa cópias descartáveis de projetos e grupos VB6.

O [pacote de pesquisa e substituição](spec/pesquisa-e-substituicao/README.md) reúne os requisitos, e a [matriz de validação da pesquisa](spec/pesquisa-e-substituicao/05-validacao-integrada.md) descreve os cenários desktop com um grupo VB6 descartável.

O [pacote de navegação por procedimentos](spec/navegacao-por-procedimentos/README.md) reúne os requisitos. A [matriz de validação da navegação](spec/navegacao-por-procedimentos/05-validacao-integrada.md) cobre os saltos, os atalhos e a preservação dos fontes em um projeto VB6 descartável.

A [matriz de validação de Ir para definição](spec/ir-para-definicao/05-qa.md) descreve a amostra VB6 e os cenários de escopo, ambiguidades, retorno e regressão dos atalhos.

O [pacote de edição e salvamento](spec/edicao-e-salvamento/README.md) contém os requisitos e o roteiro de validação. O [pacote do explorador](spec/explorador-vb6/README.md) registra a entrega inicial. Para novas mudanças, siga o [fluxo de trabalho do projeto](AGENTS.md).
