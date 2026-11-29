# Rotroscop-Art

**ROToSCOPIA AO VIVO** — para artistas visuais.

App web mobile que transforma, ao vivo, o que a câmera do celular vê em
animação com aparência de rotoscopia artesanal onírica: linhas que respiram,
aquarela viva e imagem que escuta o som.

Público: cineastas experimentais, animadores, artistas audiovisuais, VJs e
performers.

## O que este app não faz

- Não usa IA, segmentação inteligente nem rotoscopia vetorial. É uma
  aproximação estilizada em GPU (WebGL2 + GLSL).
- Não tem backend, analytics ou CDN. Tudo roda local, no navegador.
- Não modifica nem apaga mídia do usuário.

## Status atual

- **Fase 0 concluída** (inspeção) e **Fase 1 em aprovação**: veja [PLANO.md](PLANO.md).
- Nenhum código foi escrito ainda. O progresso por sprint é registrado em
  [PROGRESS.md](PROGRESS.md).

## Como o projeto se organiza

- `src/contracts/` — tipos e contratos (câmera, efeito, áudio, captura, desempenho)
- `src/effect/` — pipeline WebGL2; shaders separados em `src/effect/shaders/`
- `src/camera/`, `src/audio/`, `src/capture/`, `src/import/`, `src/export/`
- `src/components/` — UI React (bottom sheet, controles, palco, medidores)
- `src/performance/`, `src/diagnostics/` — níveis adaptativos e painel de diagnóstico
- `tests/` — testes de cálculos, contratos, estados e configurações

A documentação completa (instalação passo a passo, cada arquivo, cada
dependência, manutenções manuais e problemas comuns) será escrita no sprint
S0, como exige o prompt mestre.

## Regras do projeto (resumo)

1. Só APIs reais do navegador, com detecção em runtime.
2. Recurso não suportado fica invisível — nenhum botão morto.
3. Número medido e número estimado ficam sempre separados.
4. 100% local; fontes hospedadas no app.
5. Pausar e perguntar antes de adicionar dependência ou mudar tecnologia.
