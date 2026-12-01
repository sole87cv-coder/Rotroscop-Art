# PROGRESS.md — Rotroscop-Art

Registro para que outra sessão continue sem depender da memória da conversa.

## Estado atual

> **Estado em 2026-12-01:** S0–S9 ✅, **P1 ✅** e **proposta 1 ✅** aprovados
> pelo V1su4rt no Realme C67 (tags `s0`…`s9` + `p1`; a proposta 1 é acréscimo
> ao S9 e não ganha tag). **Logo novo no mesmo dia:** ícone **Tsuki-Tsuru**
> (`design/2_Tsuki-Tsuru.png`) com assinatura **S0le** discreta em tinta
> sumi, gerado por `scripts/make-icons-from-logo.mjs`. **Arte da tela
> inicial:** manchas de aquarela estilo Japão antigo (`public/hero.svg`,
> `scripts/make-hero-art.mjs`) + título em Syne (estética oriental só no
> tratamento). Cache `v4`. Aguardando a olhada no aparelho: tela inicial
> nova e ícone Tsuki-Tsuru. As seções históricas abaixo registram o que
> estava "pendente" naquele dia; o desfecho final está sempre neste topo —
> não reescrevi o histórico.

## Bugfix — troca frontal/traseira no Android (2026-12-01, 🟡)

- Commit `710a82c` libera a track atual e repete a solicitação quando o
  dispositivo retorna `NotReadableError`/`TrackStartError`; se a segunda
  tentativa falhar, tenta restaurar a câmera anterior. Trocas simultâneas são
  ignoradas para evitar corridas.
- **Publicado:** GitHub Actions #53 ✅; deploy do Pages concluído.
- **Verificação local:** typecheck ✅, lint ✅, 153/153 testes ✅, build ✅.
- **Pendente:** teste da troca no celular físico; os testes automatizados
  simulam o navegador e não comprovam o funcionamento no Realme C67. Sem tag,
  por ser uma correção de confiabilidade e não um sprint.

- **Fase:** S0–S8 ✅ (tags `s0`…`s8`); **cor/pingos reativos ✅** (acréscimo ao
  S5, aprovados no celular Realme C67 em 2026-11-30); **S7 (Estabilização) ✅**
  fechado com tag `s7` e **S8 (Enquadramento) ✅** fechado com tag `s8` — o
  V1su4rt aprovou no aparelho o vídeo importado cabendo inteiro na tela.
  **S9 (Aquarela) ✅ aprovado** (A+B+C+D — borda fibrosa com halo de
  água, gota que cai e seca, mancha que segue o contorno, papel japonês;
  `pipeline.ts` + `wet.frag.glsl` + `finish.frag.glsl` + `tests/dropS9.test.ts`),
  aceito no celular, com tag `s9`. **S9.1 (poética da gota
  japonesa) também implementado** — temperamento da gota (grave = grande e
  calma, agudo = pequena e nervosa), sombra que recai 2,1 s depois com ~30%
  da energia, secagem do centro para fora com anel fantasma, halo em dois
  tons. 127/127 testes verdes (8 no dropS9). **URL de teste:**
  https://sole87cv-coder.github.io/Rotroscop-Art/?demo=1&diag=1
  **ACEITE (2026-11-30):** o V1su4rt testou no celular e aprovou — S9+S9.1
  fechados com a tag `s9`. Próximo sprint: P1 da PWA (instalação nos
  dispositivos). Em seguida veio o P1 da PWA: publicado em 2026-12-01 no commit `1c795aa` (Actions #46 ✅) e medido no laptop; status 🟡, aguardando **aceite no celular** — único item em aberto. Tag `p1` não criada. Checklist no README §11.4.

## Feito no P1 — instalação no dispositivo (2026-12-01, ✅ aceite)

> **ACEITE (2026-12-01, Realme C67):** "P1 aprovado verificado" — V1su4rt.
> Tag `p1` criada. **Logo novo no mesmo dia (sem nova tag):** ícone do app
> trocado para o desenho **Tsuki-Tsuru** do V1su4rt
> (`design/2_Tsuki-Tsuru.png`) com assinatura **S0le** discreta em tinta
> sumi (`rgba(43,33,69,0.38)`, fonte Syne 800), gerado por
> `scripts/make-icons-from-logo.mjs` (192/512/180/maskable) e favicon PNG.
> Cache subiu para `v3`. Verificação: typecheck ✅, lint ✅, **150/150
> testes**, build ✅. O ícone novo aguarda a olhada no aparelho.

- **Regra repetida em código e documentação:** CELULAR = resultado final;
  LAPTOP = só teste visual. O que foi medido no laptop não vira aceite.
- **Sem dependência nova:** `public/manifest.webmanifest` (nome, ícones 192/512/
  maskable/Apple, `display: standalone`, `start_url`/`scope` = `./`),
  `public/icons/icon.svg` + `icon-maskable.svg` e PNGs gerados por
  `scripts/make-icons.mjs` (Chrome headless já instalado; PNGs versionados).
- **Service worker manual** em `public/sw.js`: `CACHE_VERSION = v1` na
  publicação (hoje `v2`, por causa da proposta 1), pré-cache
  do shell + JS/CSS/fontes do build (lista injetada por
  `scripts/inject-sw-assets.mjs` no `npm run build`), navegação rede-primeiro
  com volta ao `index.html` offline, arquivos cache-primeiro com refresh em
  segundo plano. `cache.match(..., { ignoreVary: true })` é necessário porque
  o preview manda `Vary: Origin`; sem isso o app não abria offline.
- **Registro** (`src/pwa/register.ts`) só em produção, com URL/escopo vindos de
  `import.meta.env.BASE_URL` (funciona no laptop e no Pages). No `npm run dev`
  não há SW, por decisão deliberada.
- **Botão "Instalar app"** (`src/pwa/install.ts`, `useInstallPrompt.ts`,
  `InstallAction.tsx`) na tela inicial: prompt nativo quando existe; cartão de
  instrução no iPhone (Compartilhar → Adicionar à Tela de Início) e no Android
  sem prompt (menu ⋮ → Instalar app); some quando já roda em standalone e no
  desktop sem prompt (regra 2). Efeito, paletas, controles, Palco e Escuta 0
  intactos.
- **`index.html` habilitado para teste local no laptop:** links do manifest e
  do ícone Apple com caminho absoluto (`/manifest.webmanifest`,
  `/icons/apple-touch-icon.png`). Com `%BASE_URL%` o dev gerava
  `/Rotroscop-Art/Rotroscop-Art/...`; agora dev e build saem iguais.
  `http://localhost:5173/` redireciona para `/Rotroscop-Art/`.
- **Scripts npm novos:** `test:local` (build + preview com abertura) e `icons`.
- **Verificado no laptop (não no celular):** typecheck ✅, lint ✅, **143/143
  testes** (16 arquivos: 3 novos de PWA, 2 de UI do botão, 3 de celular),
  build ✅. No preview `localhost:4173`: manifest 200 (`Rotroscop-Art`,
  `standalone`, 3 ícones), SW ativo no escopo `/Rotroscop-Art/`, cache
  `rotroscop-art-v1` com shell + 4 arquivos do build, reload com internet
  desligada montando a tela inicial com **0 erros de console e 0 requisições
  falhas**; UA Android emulado mostra o botão e a ajuda do menu ⋮. Ícones
  conferidos por pixels (centro violeta, cantos escuros, maskable na zona
  segura). CDP não emula `display-mode`; o estado "já instalado" é coberto só
  por teste unitário com `matchMedia`. No dev: 0 SW, 0 erros.
- **Publicação (medida em 2026-12-01):** commit `1c795aa` enviado para `main`;
  Actions `Rotroscopia_Art` #46 terminou **success**. No Pages, o HTML veio com
  manifest/ícone Apple e o JS novo (`index-DqM_umXg.js`); `manifest.webmanifest`
  e `sw.js` (com `BUILD_ASSETS` injetado) responderam 200. Nada disso é aceite.
- **Pendência do P1:** aceite no celular (Realme C67) — botão aparece, instala,
  abre em tela cheia pelo ícone, abre offline depois de um reload online e o
  efeito segue igual ao aprovado. Refazer com o build `v2`. Só com o aceite do
  V1su4rt marcar ✅ e criar a tag `p1`. Checklist em README §11.4.
- `npm run format:check` segue falhando em 42 arquivos (pré-existente, fora
  deste sprint).

## Proposta 1 — gota ancorada ao contorno (2026-12-01, 🟡 sem aceite)

- **Pedido do V1su4rt:** das 3 propostas, executar só a 1 — "a gota cai onde a
  imagem tem borda". Ele está desenhando o logo enquanto esta é executada;
  o ícone do app **não** foi tocado.
- **Como funciona:** `src/effect/dropAnchor.ts` recebe 32x32 luminâncias e o
  ponto sorteado, mede a mudança de claridade nos 4 vizinhos e escolhe a borda
  mais forte dentro de um raio de 0,28 uv, com desempate fixo. `strength` baixa
  = imagem chapada = manter o sorteio. `pipeline.ts` exporta `applyDropAnchor`
  (deriva máx. ~0,013 uv, mesmos limites do S9.1 para gota e sombra) e
  `advanceDropState` passa a devolver `'gota' | 'sombra' | null` e aceitar a
  âncora como 8º argumento opcional — quem chama sem âncora segue igual ao S9.1.
- **Desempenho:** a miniatura é lida por um canvas 2D `willReadFrequently`
  **uma vez por nascimento**, não por quadro; sem `readPixels`/`getError` na GPU.
  Se `drawImage` falhar (vídeo sem quadro, origem estranha), devolve null e a
  gota cai no ponto antigo.
- **Limites preservados:** Escuta 0 e Água 0 nem chegam à leitura; queda, dedos,
  maré, secagem, paletas, traço, grão, controles e Palco intactos. Nenhum
  uniforme novo no shader — a mancha já seguia `shapeDir` no `wet.frag.glsl`.
- **Verificado no laptop (não no celular):** typecheck ✅, lint ✅,
  **150/150 testes** (17 arquivos; 7 novos em `tests/dropAnchor.test.ts`:
  imagem chapada não atrai, borda perto atrai, borda longe não atrai,
  determinismo, âncora forte/fraca, batida com âncora sem mudar energia e
  Escuta 0 sem gota), build ✅ (JS `index-CBDptC2q.js`), `dist/sw.js` com
  `CACHE_VERSION = v2` e 4 arquivos no pré-cache.
- **Falta:** aceite no Realme C67 — a gota pousa sobre o desenho, o app não
  engasga e nada mais mudou. Guia didático em README §11.5.

## Feito no S9 (código, sem aceite ainda)

- **Gota guiada por tempo real e batidas fortes** (`advanceDropState`/
  `createDropState` em `pipeline.ts`): Escuta 0 nunca cria gota — só envelhece
  o estado; batida forte com cor reativa faz nascer a gota (4 testes em
  `tests/dropS9.test.ts`).
- **Shaders:** `wet.frag.glsl` reescrito (borda fibrosa + halo de água limpa +
  mancha seguindo o contorno), `finish.frag.glsl` com papel japonês.
- **Coerência com regra 10 (revisado em 2026-11-30):** o S5 aprovava reação
  ao som mesmo com Escuta > 0 mas cor reativa em 0. Os uniformes de áudio do
  passe wet (fluxo, difusão, dissolve, energy) agora são multiplicados por
  `uPaletteMix` — Escuta 0 volta a deixar o passe EXATAMENTE como antes, e o
  áudio do passe úmido só age quando a mancha de cor está ligada. Os passes
  trace/finish (S5 puro) ficam intocados.
- **S9.1 (implementado em 2026-11-30, aceite junto com o S9):**
  1. Gota com temperamento — `DropState.temperamento` (0 = grande e calma,
     1 = pequena e nervosa) escolhido pela banda low; uniforme `uDropT` no
     wet variia queda, espalhamento, dedos e maré.
  2. Sombra — 2,1 s após o nascimento, a mesma gota reencena com ~30% da
     energia e pouso deslocado perto do original (`sombraFeita` garante
     UMA por ciclo).
  3. Anel fantasma — a secagem passa a ser do centro para fora, deixando
     um anel fraco por ~2 s.
  4. Contraste sumi — o halo passa por dois tons (meio-tom antes do papel).
- Pendências do ritual: publicar no Pages → teste no aparelho (V1su4rt) →
  aceite → tag `s9`. Propostas de aprimoramento (só depois do aceite):
  (1) granulação da mancha proporcional ao sub-bass; (2) segunda gota em
  oitava (duas batidas seguidas = duas gotas menores); (3) linha de maré
  persistente com alpha próprio para sobreviver à secagem; (4) escurecer o
  rim da poça pela banda low em vez do centroide. Nada implementado.
- **Sprints concluídos com evidências:** S0 (tag `s0`), S1 (tag `s1`), S2 (tag `s2`), S3 (tag `s3`), S4 (tag `s4`), S5 (tag `s5`), S6 (tag `s6`), S7 (tag `s7`), S8 (tag `s8`)
- **Aceite humano no aparelho (V1su4rt, 2026-11-30):** todos os testes feitos
  fisicamente até o S7 foram aprovados por ele no **Realme C67**, incluindo
  o reforço de áudio, os pingos de aquarela, o som do vídeo importado e a
  reação da imagem a esse som. No S7: 10 min contínuos com gravação + áudio e
  10 ciclos de câmera+microfone sem vazamento observado — "tudo certo". Depois
  do aceite ele pediu só mais opacidade no menu (86% → **94%**, `blur(16px)`
  mantido). Nenhum valor numérico do painel foi informado; nenhum número de
  aparelho é inventado neste registro.
- **S5 marcado concluído por decisão do V1su4rt em 2026-11-29:** aceite
  declarado após a aprovação do efeito reativo no celular. Não foram medidos
  nesta sessão o som do clipe nem a comparação Escuta 0 — cobertos por testes
  automatizados, sem número inventado de aparelho.
- **Data da última atualização:** 2026-11-30
- **Ritual de conclusão (regra nova no README §9, item 5):** verificar local →
  publicar → atualizar README §9 + PROGRESS com ✅/🟡/⬜ e pedir teste no
  aparelho → só após o aceite marcar `[x]` e criar a tag → relatório curto →
  **PARE**. README e PROGRESS são atualizados no mesmo dia, sempre.
- **Roteiro oficial:** README.md §9 (checklist de sprints + regras de método)
- **Ambiente principal de teste em celular:** https://sole87cv-coder.github.io/Rotroscop-Art/?demo=1 (Pages, HTTPS pronto)
- **Câmeras — duas realidades (não misturar):** celular = alvo real do app,
  frontal/traseira por `facingMode`; laptop = SÓ teste visual do efeito,
  HD User Facing (principal) ↔ EOS Webcam Utility (secundária) por rótulo/
  deviceId. O ramo de laptop nunca roda no aparelho.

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

## Feito no S3

- **Foto PNG** (`loop.requestPhoto` + snapshot no mesmo task do render —
  `preserveDrawingBuffer` continua false, zero custo por quadro):
  `src/capture/filenames.ts` (`rotroscop-AAAAMMDD-HHMMSS.png`) +
  `src/capture/saveFile.ts` (Web Share de arquivos quando suportado,
  senão download; share cancelado cai para download)
- **Clipe ≤ 60 s** (`src/capture/recorder.ts` — `ClipRecorder`): máquina de
  estados do contrato `CaptureState` (ociosa→preparando→gravando→
  finalizando→salva|erro), MP4→WebM por `isTypeSupported` (escolha real
  medida: Chrome desktop gravou `avc1` MP4), auto-stop em
  `RECORDING_LIMIT_MS`, **blob sempre entregue ao salvamento via `onSaved`**
  (inclusive no auto-stop)
- **Proteção do arquivo** (aceite "troca de câmera não corrompe"): durante a
  gravação o loop trava o nível adaptativo (`setRecordingLock`) — o canvas
  não muda de tamanho — e o botão trocar câmera fica desabilitado
- **UI** (`src/components/CaptureBar.tsx`): foto + gravar no centro da linha
  de ações (botões quadrados 48 px do design); gravando: botão vira parar,
  Laranja-Tinta + cronômetro `Ns / 60s`; status honesto
  (nome real + tamanho real); botão de gravar invisível sem suporte (regra 2)

## Feito no S4

- **Modo Palco** (`src/contracts/stage.ts`, `src/hooks/useStageGestures.ts`,
  `src/components/CameraStage.tsx`): tela sem nenhuma interface (só o quadro
  do efeito); entrada por toque longo ≥ 300 ms, saída por toque longo ≥ 500 ms
  OU swipe ≥ 60 px; ignora safe areas do sistema (32 px das bordas).
- **Sem conflito com bottom sheet** (regra 5 do PLANO): gestos desabilitados
  quando o sheet está aberto; o hook recebe `sheetOpen` do ControlsSheet via
  `onOpenChange`.
- **Funciona durante gravação**: variável `recording` não bloqueia gestos de
  Palco; troca de câmera permanece desabilitada só pela gravação, não pelo Palco.
- **Contratos e testes**: `StageMode`, `StageGestureConfig`, `isStageMode`,
  `clampStageMode` em `src/contracts/stage.ts`; 3 testes em `tests/contracts.test.ts`.
- **Build/testes**: typecheck, lint, 62/62 testes, build OK.

## Bugfix — "câmera liga mas não grava" no Android (2026-11-29, noite)

**Causa raiz (medida no emulador Android, não estimada):** share/download
eram disparados ASSÍNCRONOS depois do toque (onstop → blob → salvar). O
Chrome do Android exige ativação de gesto no momento do salvamento e
BLOQUEIA silenciosamente quando o blob nasce tarde — o app dizia "salva"
mas nada chegava. No desktop o mesmo bloqueio apareceu como `downloads: []`
no QA (evidência secundária).

**Correção:**

- O app agora GUARDA o blob (foto e clipe) e mostra um **chip de arquivo**
  ("rotroscop-….webm · 910 KB") na barra de ações; o salvamento
  (compartilhar no celular / baixar no desktop) acontece **no toque do
  chip**, com ativação válida
- `ClipRecorder.start()` tenta cada MIME suportado e, se `start(1000)`
  falhar, tenta `start()` puro (Androids reais recusam MP4 na construção ou
  timeslice — emulador gravou webm pelo fallback)
- Chip quebra para a segunda linha em telas estreitas (320 px do emulador
  flagrou overflow: chip cortado na borda)

**Evidência (emulador Android 35, Chrome, toque real via CDP):**
gravar → parar → chip presente → tocar → **diálogo nativo "Choose where to
download" com o arquivo de 909,71 KB** ✓ · 59/59 testes (2 novos de
fallback + chip) · typecheck/lint/build verdes

## Bugfix — `?demo=1` mostrava o padrão demo mesmo com a câmera ligada

**Causa:** `getSource()` do loop priorizava o flag da URL, não a escolha do
usuário — com `?demo=1`, "Iniciar câmera" ligava a câmera (track live,
permissão gasta) mas o visor/gravação seguiam com o padrão sintético.
**Correção (`b402a79`):** a fonte passa a seguir o MODO ESCOLHIDO
(demo→padrão; câmera→vídeo); badge "demo" só aparece sem câmera ativa.

**Verificado no laptop (webcam real, navegador automatizado):**

- Pages `?demo=1`: métricas `1067×600`/`1280×720` (paisagem = câmera; antes
  era `720×1280` do demo), badge some ao ligar a câmera, botão trocar
  câmera religa sem perder o estado, 144 fps, 0 erros ✓
- dev (`:5173`) e build local (`npm run preview` `:4173`): idêntico ✓
- Nota do laptop: Chrome resolve as duas facing para a câmera default
  (aqui, a virtual EOS); a webcam física se escolhe com
  `?cam=HD User Facing` / `npm run test:webcam`. No celular as facing são
  as duas câmeras reais. `file://` não testar: câmera exige contexto
  seguro (use preview).

## Fora de sprint — encerramento do dia (2026-11-29, noite)

- **Câmera testável no Pages com `?demo=1`:** o estado pré-câmera passou a
  mostrar _Rodar demo_ **e** _Iniciar câmera_ (antes, o flag demo escondia a
  câmera); alternância **dianteira/traseira** pelo botão quadrado (já existia
  com câmera ativa)
- **Marca @V1su4rt:** crédito discreto no estado pré-câmera e no visor
  (cinza-baixa, só decorativo); queimada na foto PNG (tamanho relativo ao
  quadro, sombra sutil); vídeo sem marca — documentado no README §1
- **README §3:** rota principal do celular agora é o link do Pages (HTTPS
  nativo); túnel/cloudflared rebaixado a método de desenvolvimento

## Evidências (regra 2 — quatro níveis)

**Testado em aparelho real (responsável, 2026-11-29, via link do Pages):**

- Arraste dos sliders e abertura/fechamento do sheet por toque e swipe —
  **OK no celular real** usando https://sole87cv-coder.github.io/Rotroscop-Art/?demo=1
- (S3 ainda não testado no celular — foto/share/gravar via Pages ficam para
  a próxima rodada do usuário no aparelho)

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

**Testado ao vivo — S3 Captura (navegador, `?demo=1`):**

- Foto: PNG real de 1.076.882 bytes; magic `89 50 4E 47 0D 0A 1A 0A` ✓;
  decodificado fora do app — imagem é o quadro processado (regiões
  chapadas + traço + grão) ✓
- Clipe: MP4 `video/mp4;codecs=avc1.42e01e` escolhido por isTypeSupported;
  caixas `ftyp`+`moov`+`mdat` presentes ✓; extensão real no nome do arquivo ✓
- Trava de gravação: durante o clipe, métricas permaneceram `leve · 512×910`;
  após parar, adaptativo voltou a promover (`medio · 600×1066`) — o canvas
  não mudou de tamanho durante o arquivo ✓
- Bug pego pelo QA e corrigido: o blob do clipe era criado só para medir
  bytes e descartado (status dizia "salva" sem arquivo); agora `onSaved`
  entrega o blob ao share/download sempre, com teste dedicado
- Zero erros de console em todo o fluxo

**Verificado em build/teste automatizado:**

- typecheck, oxlint (0 warnings), **104/104 testes** (S2: 13 em
  `tests/components.test.tsx` + 3 da barra de captura; S3/bugfix: 14 em
  `tests/capture.test.ts`; S4: 3 em `tests/contracts.test.ts` + 5 em
  `tests/stageGestures.test.tsx`; câmera do laptop: 5 em `tests/camera.test.ts`;
  S5: 10 em `tests/audio.test.ts` + 5 em `tests/loopAudio.test.ts`
  + 2 em `tests/audioUi.test.tsx`;
  permissões: 4 em `tests/permissions.test.tsx`; S6: 6 em `tests/import.test.ts`
  + 2 em `tests/importUi.test.tsx`), build ok (sem warnings; pingos reativos:
  2 asserções novas, build `assets/index-CjvzjFhF.js`)
- Deploy Pages validado ao vivo: workflows `Rotroscopia_Art` #1–#6 verdes
  (#6 = fix do chip de salvamento, 33 s);
  fontes `Syne-var.ttf`/`Inter-var.ttf` respondem **200** em
  `/Rotroscop-Art/fonts/` (Vite 8 reescreve `url()` do public com `base`;
  a suspeita de 404 do S1 foi estimativa desmentida por medição)

**Implementado, não testado:**

- Web Share de arquivos no celular real (no desktop o caminho testado foi
  download; o share é o esperado no Android — validar na próxima rodada
  via Pages)
- Botão trocar câmera desabilitado durante gravação com CÂMERA REAL
  (no demo o botão nem aparece; lógica e atributo `disabled` prontos)
- Gravação em aparelho real (codec/limite podem diferir do desktop)

**Implementado nesta sessão (S5, sem tag ainda):**
- `src/audio/analyzer.ts` + `src/audio/modulation.ts` + uniforms nos shaders:
  4 bandas, centroide, fluxo espectral, matriz e cenas já rodavam.
- Corrigido: com **Escuta 0** o loop passava o frame real aos shaders (traço,
  água e grão mudavam com o som) — agora passa `getIdleAudioFrame()`.
- Corrigido: trocar cena não limpava o attack/release das rotas —
  `clearModulationState()` passa a ser chamado em `handleAudioSceneChange`.
- Corrigido: o clipe saía sem áudio — `ClipRecorder` recebe a stream do mic
  e anexa a track crua (sem processamento); `hasAudio` reflete a presença;
  CaptureBar mostra "sem som" quando o mic não foi concedido.
- Corrigido: a stream do microfone não era liberada na desmontagem — agora
  `audioStreamRef` para as tracks no cleanup.
- **Corrigido o erro "This site can't ask for your permission" no Chrome do
  celular:** `checkAudioSupport()` chamava `getUserMedia({audio:true})` na
  MONTAGEM (sem gesto do usuário) — o Chrome Android bloqueia e passa a negar
  também a câmera. Agora a capacidade é calculada no `useState` inicial (sem
  pedir permissão), a câmera é pedida primeiro em `handleStart` e o mic
  depois, ambos dentro do toque. Loop e clipe leem `audioStreamRef.current`
  (sem closure velha). Ordem do pedido invertida: câmera → mic → loop.

**Implementado nesta sessão (S6, sem tag ainda):**
- `src/contracts/import.ts` + `src/import/localVideo.ts`: o arquivo escolhido
  é só apontado por `URL.createObjectURL`; `File` nunca é lido/copiado/
  reencodeado/escrito. Metadados (duração, largura, altura) vêm do `<video>`.
- `CameraStage`: botão **Importar vídeo** na tela inicial (mesmo estilo dos
  botões já travados), vídeo em loop na mesma fonte do pipeline, botão para
  sair, mensagem curta em caso de falha, URL revogada no cleanup.
- `tests/import.test.ts` (6): tipos/extensões, metadados, nenhuma leitura do
  arquivo (`arrayBuffer`/`stream`/`slice` nunca chamados), falha libera URL e
  `dispose` pausa/solta/revoga.
- `tests/importUi.test.tsx` (1): o vídeo importado esconde os botões da tela
  inicial e o botão **Sair** devolve ao modo anterior, parando o loop e
  revogando a URL. Corrigido no mesmo movimento: overlay e selo "demo" não
  ficam por cima do vídeo; ícone de saída é um **X**, não o de trocar câmera.

**Som do vídeo importado — bug relatado e corrigido em 2026-11-30 (S6, sem tag):**
- Relato do V1su4rt no Realme C67: "Testo S6 aprovado, mas não está captando o
  áudio dos vídeos que subo na opção de Importar vídeo; quero que os vídeos
  tenham som e reajam também."
- Causa, em linguagem simples: era como ligar o cabo de imagem e esquecer o
  cabo de som. O `<video>` era criado com `muted=true` e o analisador só
  escutava o microfone. Além disso, ao entrar no grafo Web Audio o vídeo para
  de tocar direto — era preciso ligar a saída de novo.
- Medido no laptop antes de mexer: com `muted=true` o analisador lia **RMS
  0,000**; com o som ligado lia **0,355** (tom de 440 Hz gerado no navegador).
- Correção: `play()` liga o som antes de tocar (com fallback para mudo se o
  autoplay bloquear); `initVideoAudioAnalyzer()` liga o áudio do `<video>` ao
  **mesmo analisador** e ao alto-falante, mais uma stream para o clipe; o loop
  escolhe `fonte=video` enquanto o vídeo está na tela e volta ao mic ao sair;
  `createMediaElementSource` é reaproveitado para não criar nó duplicado; as
  tracks da stream de saída são encerradas ao trocar de fonte (sem vazamento).
- Arquivos: `src/import/localVideo.ts`, `src/audio/analyzer.ts`,
  `src/effect/loop.ts`, `src/components/CameraStage.tsx`. Traço, água, grão,
  paletas, controles, Palco e **Escuta 0** seguem intactos — nenhum uniform ou
  passe novo.
- Verificado no laptop (não no aparelho): 110/110 testes, typecheck ✅, lint 0
  avisos, build ✅; navegador com clipe gerado contendo áudio: **Escuta 100 →
  `fonte=video`, `ctx=running`, `rms=0,351`**; ao voltar a 0 a imagem segue a
  regra aprovada e o som continua tocando. Nenhum número foi medido no celular.
  A aparência e o som no **Realme C67** seguem pendentes do re-teste do
  V1su4rt. Por isso a tag `s6` **não** foi criada.

**Reação visual do vídeo importado — segundo relato e correção em 2026-11-30:**
- Relato do V1su4rt depois do re-teste: "sim agora tem som mas não reagem as
  visuais. eu quero que seja reativo tambem a o som, vc consegue?"
- Causa, em linguagem simples: o som já entrava no efeito, mas **Escuta nasce
  em 0** — e 0 é a tranca que congela a imagem para preservar o visual
  aprovado. Era como abrir a torneira com o registro fechado: a água chegava
  até o registro, mas não passava.
- Decisão dele (pergunta feita antes de mexer): **só no vídeo importado**.
  `CameraStage` guarda o Escuta anterior, sobe para 100 ao importar e devolve
  o valor ao sair com **X**. Câmera, demo e o padrão 0 continuam intactos.
  Se o arquivo não tiver áudio, `rms=0` e a imagem segue igual à aprovada.
- Cadeia confirmada sem mudança: `getAudioFrame()` → `applyModulation()` →
  `getColorReaction()` → `renderFrame(..., colorMix)` → `uPaletteMix` nos
  passes úmido e de acabamento. Nenhum uniform, passe, traço, água, grão,
  paleta, controle ou Palco foi alterado.
- Verificado no laptop (não no aparelho): 111/111 testes, typecheck ✅, lint 0
  avisos, build ✅; navegador com clipe de imagem+som importado: ao abrir,
  **`escuta=100 ctx=running fonte=video rms=0,352`**; ao sair com **X**,
  **`escuta=0 ctx=— fonte=— rms=0,000`**. Nenhum número foi medido no celular.
  A reação no **Realme C67** segue pendente do olhar do V1su4rt; a tag `s6`
  **não** foi criada.

**Teste no celular — S5 ✅ e pingos ✅ aprovados pelo V1su4rt no Realme C67
em 2026-11-30 (aceite humano, sem valores de painel informados); S6 pendente):**

1. Abrir https://sole87cv-coder.github.io/Rotroscop-Art/?demo=1&diag=1 e tocar
   **Iniciar câmera** (se aparecer aviso de permissão, fechar bolhas/overlays
   e permitir câmera + mic em Chrome ▸ Configurações do site para o domínio).
2. **S5 ✅ no aparelho:** o V1su4rt subiu **Escuta** e confirmou que o efeito
   reativo funcionou. Os valores exatos do painel (`ctx`, `mic`, `rms`, `hz`,
   `quadro`) não foram informados; por isso nenhum número é inventado aqui.
3. **Pingos de aquarela ✅ aprovados:** com **Água > 0** (padrão 35) e
   **Escuta** 60–80, o V1su4rt aprovou os pingos no Realme C67; ao voltar
   Escuta a 0, a imagem voltou ao visual aprovado. A paleta usada e os valores
   do painel não foram informados.
4. **S5 opcional:** gravar falando e ouvir o som no clipe; trocar de cena e
   conferir que o parâmetro não dá salto.
5. **S6 — parte já aprovada:** o V1su4rt tocou **Importar vídeo**, escolheu um
   vídeo e confirmou o efeito no clipe e o **X** para sair; arquivo original
   intacto. O que faltou foi o som (item 6).
6. **S6 — re-teste do som e da reação:** escolher um vídeo **com áudio**.
   **Escuta já sobe para 100 sozinha** — conferir que o som toca e que os
   pingos de cor aparecem/respiram com o som. No painel `?diag=1` deve aparecer
   `escuta=100`, `fonte=video` e `rms` acima de zero. Gravar um clipe curto e
   ouvir o som dele. Baixar **Escuta** a 0: a imagem deve voltar ao visual
   aprovado (o som continua tocando). Sair com **X**: Escuta volta ao valor
   anterior e o app volta ao estado anterior.
7. **S6 ✅ e tag `s6` criados em 2026-11-30:** o V1su4rt confirmou no Realme
   C67 os itens 5 e 6. Marcar ✅ no README §9 e criar a tag no commit deste
   registro — feito. S7 começa agora.

**Bug relatado no celular e corrigido nesta rodada (S5):**
- Sintoma do V1su4rt: câmera frontal/traseira OK, mas "a imagem não reage ao
  microfone".
- Causa: `startLoop()` era chamado com `listen`/`audioScene` do render da
  criação; como o loop nunca é recriado (`loopRef` guarda o único handle), o
  slider de Escuta mudava no React mas o loop continuava lendo 0.
- Correção: `listenRef`/`audioSceneRef` sincronizados por effect e lidos a
  cada quadro; `getAudioStream()` também passa a ser lido ao vivo (mic concedido
  depois do início também entra); `audioInitializing` evita dois
  `initAudioAnalyzer` simultâneos. `startLoop` agora depende só de `getSource`.
- Prova: `tests/audioUi.test.tsx` move o slider **com o app já rodando** e
  confere o nível lido pelo loop; `tests/loopAudio.test.ts` cobre Escuta
  mudando e stream chegando depois. 97/97 verdes, lint sem warnings.

**Diagnóstico completo de S5 em 2026-11-30 (sem mudar o visual aprovado):**
- Possíveis erros no aparelho identificados por auditoria, não medidos aqui:
  (1) `new AudioContext({ sampleRate: 48000 })` pode ser recusado em Android;
  (2) contexto pode nascer `suspended` e devolver silêncio para sempre;
  (3) negar mic escondia o slider de Escuta para sempre; (4) falha de init
  deixava estado morto e podia repetir aviso a cada quadro; (5) track de mic
  encerrada/revogada mantinha analisador preso; (6) importar vídeo não pedia
  mic; (7) ao voltar Escuta a 0, attack/release das rotas não era limpo;
  (8) não havia leitura do estado do áudio no aparelho.
- Correções: `src/audio/analyzer.ts` remove taxa fixa, chama `stopAudioAnalyzer`
  no início/falha, retoma contexto suspenso, guarda último quadro e expõe
  `getAudioDiagnostic()`; `src/effect/loop.ts` detecta tracks encerradas e
  limita retry para 1 s; `CameraStage` tem `ensureMic()` com nova tentativa,
  pede mic na importação, limpa modulação ao zerar Escuta e mostra painel só
  em `?diag=1`; `ControlsSheet` mostra dica de mic negado com **Tentar mic**.
- Reforço das provas: contexto suspenso, falha de init, diagnóstico, mic
  encerrado + retry espaçado, nova tentativa após negação, mic na importação.
  **102/102 testes**, typecheck ✅, lint 0 warnings, build ✅; navegador local
  `?demo=1` e `?demo=1&diag=1` com 0 erros de console e 0 requisições falhas.
- **Medido no aparelho pelo V1su4rt em 2026-11-30 (Realme C67):** ao abrir a
  página com `?diag=1`, antes de ligar a câmera e com Escuta em 0, o painel
  mostrou `ctx=-`, `mic=não`, `rms=0.000`, `hz=-`, `quadro=0ms` — estado
  esperado, não é falha (o analisador só liga com Escuta > 0 e um quadro
  processado).
- **Confirmado no aparelho pelo V1su4rt em 2026-11-30 (Realme C67):** ao subir
  **Escuta**, o efeito reativo funcionou. Outros valores numéricos do painel
  não foram informados.

**Pingos de aquarela reativos (2026-11-30, acréscimo ao S5):**

- A ideia, em linguagem simples: o som pinga tinta na **mesma folha úmida**
  que o efeito já usa. Pense em tinta caindo no papel: o contorno não é
  círculo de régua — tem lobos largos, médios e finos, borda onde o pigmento
  se acumula e um fio curto descendo; depois a água difunde e seca o rastro.
  Não é camada nova. O matiz vem da paleta escolhida; na **Vigília** (padrão,
  sem hex fixo), de deslocamentos da própria tinta.
- Referências visuais consultadas em 2026-11-30: **borda de aquarela**
  (pigmento se acumula no limite da área úmida — CLIP STUDIO TIPS),
  **bloom/backrun** (água empurra o pigmento e cria contorno em flor —
  ArtGraphica / Paul Cheney) e **granulação** (partículas assentam de forma
  irregular no papel — rFoxPhoto). Nada foi copiado como textura: são só
  referências para o desenho do contorno.
- O que **muda**: com Água > 0 e Escuta > 0, quatro poças aparecem e acompanham
  o som (tamanho, cor e brilho; centroide/onset mais a rota `paletteMix` da
  cena Voz). O rastro viaja no alpha da memória úmida e seca devagar.
- O que **continua igual**: traço, água, grão, paletas, controles, Palco,
  painel `?diag=1` e — principalmente — **Escuta 0 manda `uPaletteMix=0`**,
  desliga o pingo no mesmo quadro e não deixa rastro, mantendo o visual
  aprovado em 2026-11-29 (regra 10). Nenhum hex foi trocado.
- Código: curva exponencial em `getColorReaction()` (`src/audio/modulation.ts`)
  para voz fraca acender sem estourar o teto; em `wet.frag.glsl`, quatro poças
  com contorno de três ondas angulares + ruído angular contínuo (sem costura
  em ±180°), micro-borda e fio curto para baixo (`vUv.y` cresce para cima),
  com o rastro no alpha; passagem extra da tinta com `uPaletteMix` em
  `finish.frag.glsl`; 6º argumento em `renderFrame()` (`src/effect/loop.ts` →
  `src/effect/pipeline.ts`), que também zera o alpha inicial dos FBOs úmidos e
  reaproveita o buffer da paleta em `palettes.ts`. Nenhum uniform ou passe
  novo: a mudança ficou só no formato da máscara dentro do passe úmido.
- **Verificado no laptop (não no celular):** 104/104 testes, typecheck ✅,
  lint 0 avisos, build ✅ (`assets/index-DrJL9r54.js`). Com cena parada e mic
  simulado (depois de a aquarela assentar, ~10 s), **7–8% dos pixels ganharam
  cor** e **5–6% mudaram de RGB** (contra ~0,1–0,3% no controle sem som) —
  a mesma faixa da versão circular. O brilho do pingo chegou a **0,71** com
  Escuta 80 (`rms≈0,426`, `ctx=running`) e ficou em **0 em todos os quadros
  com Escuta 0**, inclusive depois de voltar a 0. 0 erros de console.
  Comparação A/B (circular × irregular) foi feita no mesmo cenário; tentei
  também medir a circularidade por raio angular, mas o halo difuso impediu
  isolar as gotas — **nenhum número de formato foi inventado**.
- **Aprovado no celular (V1su4rt, Realme C67, 2026-11-30):** os pingos foram
  aprovados a olho humano, sem valores numéricos informados. Status: **✅**.
- **Validação final do S7:** aprovada pelo V1su4rt em 2026-11-30 no Realme C67
  — 10 min contínuos com gravação + áudio e 10 ciclos de câmera+microfone sem
  vazamento observado. Nenhum número de aparelho foi medido ou inventado.

## Feito no S7 (2026-11-30)

- **Auditoria de vazamento em ciclos:** dois vazamentos reais encontrados e
  corrigidos.
  - `src/capture/recorder.ts`: `canvas.captureStream(30)` era criado a cada
    clipe e a track de vídeo nunca era parada (10 gravações = 10 tracks vivas
    capturando o canvas). Nova `releaseCaptureStream()` para **só** as tracks
    de vídeo criadas pelo gravador, chamada em `onstop`, `onerror`, falha de
    todos os formatos e `dispose()`. As tracks de áudio são emprestadas do mic
    (S5) ou do analisador do vídeo importado (S6) — pará-las cortaria o som do
    app, então seguem intactas.
  - `src/camera/cameraController.ts`: em `attachStream()`, se `video.play()`
    falhasse, a stream nova não era parada porque `this.stream` ainda apontava
    para a anterior. Agora a falha para as tracks da stream nova, devolve
    `video.srcObject` para a câmera que funcionava e propaga o erro (o `start`
    cai em `erro`; a troca mantém a câmera original).
- **Testes novos (6):** `tests/capture.test.ts` cobre 10 ciclos sem track viva,
  formato recusado, desmontagem no meio da gravação e áudio emprestado não
  parado; `tests/camera.test.ts` cobre `play()` bloqueado no `start` e na troca.
- **Verificado no laptop (não no aparelho):** typecheck ✅, lint 0 avisos,
  118/118 testes, build ✅. Nenhum número de celular foi medido ou inventado.
- **Interface (pedido do V1su4rt em 2026-11-30):** tela cheia com botão no
  topo-direito (só onde a API existe; Esc também sai); saída visível em um
  toque, liberando câmera, mic e gravador; bottom sheet em vidro fosco
  (`color-mix` + `backdrop-filter`) com a mesma alça, título e posição;
  _Rodar demo_ → **Pintar Lienzo** → **Abrir Lienzo** (ajuste pós-`s7`); selo
  `demo` → **Por V1su4rt Rotroscopic** no canto superior esquerdo. Créditos
  `@V1suart` corrigidos para `@V1su4rt`.
  A tela inicial passou a desaparecer quando o efeito começa (antes ficava
  sobreposta no demo). Teste novo em `tests/audioUi.test.tsx` cobre
  entrar/sair da tela cheia e o botão de sair. Conferido no navegador Chrome
  headless a 390×844: botões do topo na mesma linha, sheet com `blur(16px)`,
  fullscreen dentro/fora confirmado, 0 erros de console e 0 requisições
  falhas. Após o aceite no aparelho, a opacidade subiu para **94%**
  (`background ... / 0.94`), conferida no navegador. **Nada disso foi medido
  no celular; o aparelho só confirmou "tudo certo".**
  Nenhuma paleta, traço, água, grão ou Escuta 0 foi alterado.
- **Visual:** nenhuma mudança em traço/água/grão, paletas, controles, Palco ou
  Escuta 0. O efeito aprovado em 2026-11-29 permanece a referência.
- **Aceite (V1su4rt, Realme C67, 2026-11-30):** ✅ "fiz Test no meu Celular
  tudo certo" — 10 min contínuos com gravação + áudio e 10 ciclos de
  câmera+microfone sem vazamento observado. README §9 marcado ✅ e tag `s7`
  criada no commit final (`dcd1b09`), depois de publicar e confirmar o Actions.
- **Ajuste pós-`s7` (2026-11-30, sem nova tag):** o V1su4rt achou que
  _Pintar Lienzo_ ainda parecia demo num app quase pronto. Escolheu a opção
  leve: **só texto**. Botão → **Abrir Lienzo** e linha de ajuda condicional
  ("Lienzo é uma tela já desenhada: o efeito roda sem câmera nem microfone.").
  `createDemoPattern`, `handleStart('demo')`, efeito, controles e fluxo seguem
  idênticos; a tag `s7` não foi reescrita (sem force push). Testes atualizados
  para o rótulo novo.

## Feito no S8 (2026-11-30)

- **Pedido do V1su4rt:** no vídeo importado, a imagem deve se adaptar à tela
  vertical ou horizontal de cada aparelho "para não vazar a imagem".
- **Solução em linguagem simples:** é como colocar uma foto dentro de uma
  moldura maior — ela aparece inteira e o que sobra vira barras da cor do
  palco. Antes o canvas preenchia a tela (`cover`) e cortava as bordas de um
  vídeo horizontal no celular na vertical.
- **Código:** `src/components/CameraStage.tsx` passa `object-fit: contain` ao
  canvas **só** quando `importState.status === 'pronto'`. Girar o aparelho
  basta: o CSS se ajusta sozinho, sem recarregar nem recriar buffers. Câmera,
  demo, Palco e Escuta 0 seguem com `cover` — o visual aprovado não muda.
- **Foto PNG:** por decisão do próprio V1su4rt, continua no formato original
  do vídeo, sem corte e sem barras. O clipe gravado também segue o quadro
  inteiro (o `captureStream` lê o buffer, não o CSS).
- **Teste:** `tests/importUi.test.tsx` confere `contain` ao importar e a volta
  ao normal ao sair do vídeo.
- **Verificado no laptop/navegador (não no aparelho):** 118/118 testes,
  typecheck ✅, lint ✅, build ✅. Clipe horizontal real (buffer 910×512)
  importado a 390×844: `object-fit: contain`; virei para 844×390 e continuou
  `contain`; ao tocar em sair voltou a `cover`. 0 erros de console e 0
  requisições falhas. Nenhum número foi medido no celular — o Realme C67
  ainda não foi testado nesta mudança.
- **Aceite (V1su4rt, Realme C67, 2026-11-30):** ✅ "Perfeito, tudo certo com a
  adaptação do vídeo importado". Tag `s8` criada e publicada neste aceite.
  Nenhum número do aparelho foi informado ou inventado.

## Decisões registradas nesta sessão

- Deploy GitHub Pages: **um único workflow**, `.github/workflows/pages.yml`
  (`Rotroscopia_Art`) + `base: '/Rotroscop-Art/'` no Vite; site = ambiente de
  **testes e diagnósticos** (README §3), não lançamento
- Regra permanente acrescentada ao README §9 (item 9): README + PROGRESS
  atualizados no mesmo dia; marcar a fase é o ritual de conclusão de cada
  etapa, com os estados ✅ concluído / 🟡 pronto para aparelho / ⬜ não iniciado.
- **Visual aprovado pelo V1su4rt em 2026-11-29:** "o efeito visual de
  rotroscopia está muito bom; é o efeito desejado". Virou regra 10 do README
  §9 e regra no `AGENTS.md`: pode aprimorar, mas preservar a mesma lógica
  visual (traço/água/grão, paletas, padrões, Palco, Escuta 0 intacta).
  Referência congelada: build `index-DgCSKQ_1.js` / commit `7281855`.
  O reforço de 2026-11-30 muda só robustez de áudio e um painel opcional;
  o visual normal permanece o mesmo da referência.
- Workflow duplicado `deploy.yml` removido: usava Node 20, incompatível com
  Vitest 5 (`undici` quebra ao iniciar os workers) — falhava no step Test a
  cada push e competia com `pages.yml` pelo mesmo `concurrency.group: pages`.
  Agora `pages.yml` roda typecheck → lint → test → build → deploy em Node 22
- `tests/setup.ts` registra `cleanup()` do RTL (Vitest sem globals não faz
  auto-cleanup; sem isso o DOM acumula entre testes)
- Palco omitido no S2 (S4); botão de troca de câmera virou ícone quadrado
  conforme design travado
- Paletas: o conjunto atual passa a fazer parte do visual aprovado em
  2026-11-29; trocar hex exige permissão (README §9, regra 10)

## Pendências / próximos passos

1. S2 aprovado (inclui validação em aparelho real) ✓ · S3 concluído (tag
   `s3`) · S4 concluído (tag `s4`) · bugfix do salvamento no Android publicado (run #6) ✓
2. **S4 reverificado nesta sessão:** `useStageGestures` tem testes de 300 ms,
   500 ms, swipe 60 px, safe area 32 px e bloqueio com sheet aberto
   (`tests/stageGestures.test.tsx`); a gravação não desliga gestos (o hook só
   usa `enabled`). Confirmação física dada pelo V1su4rt no Realme C67 em
   2026-11-30, dentro do aceite geral até o S5.
3. Aprovado no celular pelo V1su4rt (Realme C67, 2026-11-30): os testes
   físicos feitos até o S5, incluindo chip de arquivo, foto com marca e
   **Modo Palco** (toque longo 300 ms entra, 500 ms/swipe 60 px sai). Nenhum
   número de fps ou outro valor de painel foi informado.
4. **S5 ✅ (tag `s5`):** aprofundamento opcional — ouvir o som no clipe e
   comparar Escuta 0 com mic ligado/tampado (deve ser o mesmo quadro).
5. Paletas aprovadas como parte do visual; share em iOS a validar na matriz §6

## Como voltar

- `git log --oneline` → `git revert <commit>`; tags: `s0`, `s1`, `s2`, `s3`, `s4`, `s5`
- Deploy: cada push na `main` publica em
  https://sole87cv-coder.github.io/Rotroscop-Art/ (workflow Rotroscopia_Art)

## Encerramento da sessão (2026-11-29)

- Sessão fechada por pedido do V1su4rt. Efeito visual aprovado e registrado no
  README §9 (regra 10), no `AGENTS.md` e acima.
- **S5 ✅ com tag `s5`** marcado por decisão do V1su4rt na rodada anterior;
  reforço de robustez e pingos de aquarela aprovados por ele no **Realme C67**
  em 2026-11-30, sem valores numéricos informados, sem reabrir o aceite.
- S6 🟡: código pronto e publicado, sem aceite no aparelho; tag `s6`
  **não criada**. Na próxima sessão, começar pelo checklist de teste no
  celular desta seção antes de qualquer mudança de aparência.

## Encerramento do projeto (2026-11-30)

- **Projeto finalizado pelo V1su4rt.** S0–S7 ✅ aprovados no **Realme C67**;
  tag `s7` no commit do aceite (`dcd1b09`) e ajuste final de texto em `main`
  (`93d33ef`). Tag `s7` não foi reescrita — nenhum force push.
- **Acabamentos desta rodada:** crédito da marca uniforme **@V1su4rt** também
  na foto PNG (antes o `fillText` ainda gravava `@V1suart`), comentários e
  documentação corrigidos, `.eucode/` ignorado pelo Git, README com aviso de
  projeto concluído e este registro final. Efeito, paletas, controles, Palco,
  Escuta 0 e fluxo aprovado intactos.
- **Publicação:** cada push na `main` publica no GitHub Pages. Nenhuma
  validação de aparelho fica pendente; nenhum número de celular foi medido ou
  inventado além do relato "tudo certo" do próprio V1su4rt.
- **Se continuar:** leia o topo deste arquivo e a §9 do README antes de tocar
  em qualquer arquivo. Nova mudança visual = novo sprint, não emenda o S7.
