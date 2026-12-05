# Histórico de versões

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
