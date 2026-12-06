# Histórico de versões

## 0.3.0

### Ir para definição e voltar

- Posicione o cursor sobre um nome e pressione **F12** para localizar rotinas, propriedades, parâmetros, variáveis, constantes, tipos e seus membros. A busca considera as alterações ainda não salvas nas abas abertas.
- Em grupos `.vbg`, a busca começa no projeto da aba ativa. Use **Escopo da definição** para escolher outro projeto ou pesquisar em todos.
- Quando houver mais de uma definição, escolha pela lista com projeto, arquivo, tipo e linha. Se algum arquivo não puder ser lido, a IDE avisa e pede confirmação mesmo quando há um único resultado.
- Pressione **Alt+Esquerda** para voltar à posição anterior com a seleção e a rolagem preservadas, inclusive entre abas.

### Limites conhecidos

A busca analisa o texto dos fontes do catálogo e não consulta bibliotecas COM. O histórico guarda até 50 posições em memória, ignora origens de abas fechadas, editadas ou reinterpretadas e é limpo ao trocar de projeto ou grupo.

### Como executar

Esta versão distribui o código-fonte, sem instalador. No Windows com Node.js 24, execute na pasta do projeto.

```powershell
npm ci
npm run build
npm start
```

## 0.2.0

### Navegação no editor

- Use os seletores **Objeto** e **Procedimento** para ir a uma Sub, Function ou Property Get, Let ou Set. A barra acompanha o cursor e as alterações da aba ativa.
- Pressione **Ctrl+Shift+O** para filtrar as rotinas da aba. Use as setas e Enter para navegar ou Esc para voltar à seleção anterior.
- A associação de eventos usa os nomes dos objetos e das rotinas. A IDE mostra eventos implementados e não cria código.

### Gerar EXE no Windows

- Selecione o **VB6.EXE** da instalação original no Explorador. A IDE guarda a escolha no perfil local.
- Salve as alterações e clique em **Gerar EXE** para compilar um projeto do tipo Exe ou o projeto inicial de um grupo. Cada tentativa usa uma pasta nova e a IDE informa o resultado.
- A compilação requer o Visual Basic 6 instalado e as dependências do projeto. O fluxo foi testado com um compilador simulado. A validação com o VB6 original permanece pendente.

### Como executar

Esta versão distribui o código-fonte, sem instalador. No Windows com Node.js 24, execute na pasta do projeto.

```powershell
npm ci
npm run build
npm start
```

## 0.1.0

Primeira versão pública da IDE VB6 para Windows. Esta entrega inclui código-fonte e instruções de execução com Node.js 24. Ainda não há instalador.

### Funcionalidades

- Abertura de projetos .vbp e grupos .vbg com explorador de componentes.
- Edição no Monaco com abas, histórico independente e salvamento individual ou em lote.
- Preservação de Windows-1252, UTF-8, UTF-16, BOM e quebras de linha, com detecção de conflitos.
- Pesquisa literal por projeto ou grupo, navegação até a ocorrência e prévia de substituições.

### Limites conhecidos

O editor trabalha com os fontes existentes. O designer visual e a compilação VB6 ainda estão fora do escopo. Evite salvar simultaneamente o mesmo fonte em dois editores.

### Como executar

```powershell
npm ci
npm run build
npm start
```
