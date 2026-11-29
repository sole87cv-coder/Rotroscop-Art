# PROGRESS.md — Rotroscop-Art

Registro para que outra sessão continue sem depender da memória da conversa.

## Estado atual

- **Fase:** S2 concluído — aguardando aprovação para S3
- **Sprints concluídos com evidências:** S0 (tag `s0`), S1 (tag `s1`), S2 (tag `s2`)
- **Data da última atualização:** 2026-11-29
- **Roteiro oficial:** README.md §9 (checklist de sprints + regras de método)

## Feito no S2

- **Bottom sheet** (`src/components/ControlsSheet.tsx` + module.css): abre
  só pela alça (toque ou swipe ≥ 40 px; sem botão fechar); duas vistas no
  MESMO sheet — Controles e Paletas (a segunda substitui o corpo); recolhido
  mostra 82 px (alça + título) sobre o visor
- **Sliders** (`src/components/ParamSlider.tsx`): `role=slider` acessível
  (setas ±1, PageUp/Down ±10, Home/End), arraste com pointer capture, alvo
  48 px; Laranja-Tinta só no slider em manipulação (um por vez)
- **Paletas** (`src/components/PaletteList.tsx`): 5 linhas com amostras
  reais dos hex de `src/effect/palettes.ts`; seleção = borda laranja + check;
  Vigília usa tira "cores da cena"
- **Ponte tempo real** (`src/hooks/useEffectControls.ts`): muta o MESMO
  objeto compartilhado que o loop lê (identidade estável); espelho React só
  para a UI
- **Persistência** (`src/settings/settingsStore.ts`): contrato Settings v1
  em localStorage, debounce 250 ms, retorno seguro (corrompido/versão
  antiga/fora de faixa → padrões + clamp)
- **Restaurar look de fábrica**: botão neutro → `DEFAULT_EFFECT_PARAMS`
- **Extras travados no design:** botão quadrado trocar câmera (ícone) no
  topo-direito; métricas de diagnóstico acima do sheet recolhido; ícones
  inline derivados do lucide (`src/components/icons.tsx`, sem dependência
  nova)
- **Palco NÃO entra** (é S4; regra 2 — sem botão morto)

## Evidências (regra 2 — quatro níveis)

**Testado ao vivo (navegador, `?demo=1`, 390×844):**

- Alça abre/fecha (`aria-expanded` true/false); 6 sliders com defaults do
  contrato (65/8/55/35/35/40)
- Resposta em tempo real: Água +5 setas → `window.__rotroscopParams.water`
  = 40 no objeto do loop, sem rebuild
- Paleta Trem Noturno aplicada (`palette` no objeto do loop) e campo passa a
  exibi-la
- Persistência: reload → água 40 e trem-noturno restaurados do storage
- Restaurar look → água 35, paleta Vigília (fábrica)
- Zero erros de console; métricas visíveis acima do sheet (130 fps · leve ·
  512×910 · ~14,9 MB — desktop, software)

**Verificado em build/teste automatizado:**

- typecheck, oxlint (0 warnings), **43/43 testes** (13 novos em
  `tests/components.test.tsx`), build ok
- Deploy Pages validado ao vivo: workflows `Rotroscopia_Art` #1/#2 verdes;
  fontes `Syne-var.ttf`/`Inter-var.ttf` respondem **200** em
  `/Rotroscop-Art/fonts/` (Vite 8 reescreve `url()` do public com `base`;
  a suspeita de 404 do S1 foi estimativa desmentida por medição)

**Implementado, não testado:**

- Arraste por toque em aparelho real (pointer capture funciona no mouse;
  gesto de polegar no sheet ainda não validado no emulador)
- Swipe vertical na alça (lógica pronta, não provocada ao vivo)

**Não feito (próximos sprints):** captura S3, Palco S4, áudio S5,
importação S6, estabilização S7.

## Decisões registradas nesta sessão

- Deploy GitHub Pages: workflow `.github/workflows/pages.yml` +
  `base: '/Rotroscop-Art/'` no Vite; site = ambiente de **testes e
  diagnósticos** (README §3), não lançamento
- `tests/setup.ts` registra `cleanup()` do RTL (Vitest sem globals não faz
  auto-cleanup; sem isso o DOM acumula entre testes)
- Palco omitido no S2 (S4); botão de troca de câmera virou ícone quadrado
  conforme design travado
- Paletas: hex continuam [proposta] até aprovação do responsável

## Pendências / próximos passos

1. Usuário aprova S2 (ou pede ajustes de aparência dos controles)
2. **S3**: foto PNG + gravação ≤ 60 s (MP4→WebM por `isTypeSupported`),
   share/download; aceite: arquivos abrem fora do app; troca de câmera não
   corrompe
3. Testar swipe/toque do sheet no emulador Android (pendência acima)
4. Aparelho real continua "não testado" até confirmação do usuário

## Como voltar

- `git log --oneline` → `git revert <commit>`; tags: `s0`, `s1`, `s2`
- Deploy: cada push na `main` publica em
  https://sole87cv-coder.github.io/Rotroscop-Art/ (workflow Rotroscopia_Art)
