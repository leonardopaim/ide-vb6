# 01 · Compilação com o VB6 original

Sem dependência da navegação. Reservas do orquestrador em src e tests.

- [x] T01 Testar antes de implementar. Aceitar apenas .vbp Type=Exe do catálogo ativo ou um único StartupProject em .vbg. Recusar alvo antigo, alteração do manifesto, nomes de saída inseguros e compilador trocado.
- [x] T02 Selecionar VB6.EXE com diálogo nativo, verificar arquivo e persistir escolha local. Validar frame e identidade no main. Invocar /MAKE com argumentos separados, /out e /outdir novos por execução, sem shell. Exigir conclusão e EXE novo na pasta restrita. Nunca iniciar o resultado.
- [x] T03 Expor apenas operações específicas. Mostrar destino, progresso, cancelamento da escolha e resultado. Bloquear compilação com pendências, concorrência, gravações e troca de projeto durante o processo. Não salvar implicitamente.

Apenas o VB6 selecionado pelo usuário é confiável para compilar seus projetos. Metadados e hash ajudam a identificar trocas e não autenticam o fornecedor. Sem compiladores alternativos. Validar contratos com npm run verify.
