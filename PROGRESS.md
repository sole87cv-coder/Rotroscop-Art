# PROGRESS.md — Rotroscop-Art

Registro para que outra sessão continue sem depender da memória da conversa.

## Estado atual

- **Fase:** 1 (plano entregue) — aguardando aprovação do usuário
- **Sprint:** nenhum iniciado (S0 pronto para começar após aprovação)
- **Data da última atualização:** 2026-11-29

## Feito

- Fase 0: pasta criada em `C:\Users\sole8\OneDrive\Documentos\GitHub\Rotroscop-Art`
  (dentro do OneDrive — ver risco de sincronização no PLANO.md §1)
- Estrutura de diretórios criada com `.gitkeep` (src/components, camera,
  effect/shaders, audio, capture, import, export, performance, diagnostics,
  contracts, tests, public, .vscode)
- PLANO.md (Fase 1): arquitetura, contratos, orçamento de desempenho calculado,
  matriz de compatibilidade, identidade, paletas com hex [proposta],
  dependências [proposta], riscos, cronograma S0–S7, primeiros passos
- README.md inicial; .gitignore; .nvmrc (Node 22 LTS)
- Git inicializado (`main`) com commit inicial

## Verificações reais executadas nesta sessão

- `git --version` → 2.54.0.windows.1 (identidade configurada: solemanuel-create)
- Nada de desempenho foi medido — todos os números do PLANO.md §4 são
  estimativas calculadas

## Decisões registradas

- Nome da pasta: `Rotroscop-Art` (nome exato do produto)
- Scaffold Vite e instalação de dependências **não** executados: regra 8 do
  prompt mestre exige aprovação do plano antes de qualquer código
- Recomendação de suavização: bilateral separável (PLANO.md §4) — a confirmar

## Pendências / próximos passos

1. Usuário aprova (ou ajusta) o PLANO.md e as [propostas]: dependências,
   paletas, defaults, limite de 60 s, Node 22
2. Executar **S0**: scaffold Vite react-ts, tsconfig estrito, contratos +
   testes, fontes hospedadas, .vscode, README S0, commit + tag `s0`, relatório
3. Após aceite do S0 → S1 (câmera + pipeline)
