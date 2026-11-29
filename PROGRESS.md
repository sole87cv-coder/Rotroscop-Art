# PROGRESS.md — Rotroscop-Art

Registro para que outra sessão continue sem depender da memória da conversa.

## Estado atual

- **Fase:** S1 em revisão — aguardando aprovação para S2
- **Sprint concluído com evidências:** S0 (tag `s0`) e S1 (código + validação)
- **Data da última atualização:** 2026-11-29

## Feito no S1

- **Câmera** (`src/camera/cameraController.ts`): máquina de estados do
  contrato, erros mapeados (negada/ausente/ocupada/restrita/interrompida),
  troca de câmera, liberação de tracks
- **Pipeline WebGL2** (`src/effect/`): 8 passes em shaders separados
  (bilateral, quantização OKLab com croma em escala própria, traço Sobel com
  respiração, memória temporal com `1-exp(-dt/tau)`, camada úmida meia-
  resolução ping-pong, acabamento veladura/grão/vinheta/paleta, copy para
  migração)
- **Loop fora do React** (`src/effect/loop.ts`): rVFC com fallback rAF,
  tempo congelado com movimento=0 e água=0, medidor por intervalo de quadro
- **Modo adaptativo** (`src/performance/fpsMeter.ts` + loop): leve→alto com
  folga, histerese, **migração de memórias no resize** (não apaga o sonho)
- **Tela** (`src/components/CameraStage.tsx`): visor, estados com mensagem e
  ação, espelhamento só na pré-visualização, métricas 12x/s, fallback
  Canvas2D simplificado quando não há WebGL2, `?demo=1` com padrão fixo
- **Scripts de teste**: `npm run test:emulator` (adb reverse + AVD) e
  `npm run test:fakecam` (câmera sintética Chrome/Edge)

## Evidências (regra 2 — quatro níveis)

**Testado em dispositivo:**
- Emulador Android 35 x86_64 (AVD BlobTrackEmulator, Google APIs, Chrome do
  AVD, GPU por software): efeito AO VIVO sobre a câmera virtual (regiões
  chapadas OKLab + traço + grão), fluxo de permissão, estado ativo,
  troca de câmera visível. FPS medido no emulador: ~10 (software GPU — o
  alvo de 24 fps é para aparelho real, ainda não medido).
- Desktop Windows (Chrome for Testing): webcam HD do laptop
  `HD User Facing (0408:a061)` AO VIVO pelo pipeline a 144 fps via
  `?cam=HD User Facing` / `npm run test:webcam` — look onírico confirmado
  (regiões chapadas, traço escuro irregular, sangramento laranja, grão de
  aquarela, rosto reconhecível). A câmera default do navegador era a
  "EOS Webcam Utility" (virtual); a seleção por deviceId com `?cam=`
  resolveu.

**Verificado em build/teste automatizado:**
- typecheck, oxlint, 30/30 testes, build ok
- Determinismo (aceite S1): imagem fixa + movimento 0 + escuta 0 + memória
  estabilizada → dois quadros consecutivos byte-idênticos (medido via
  drawImage+toDataURL no Chrome desktop)
- Medições por nível: leve 512×910 ~14,9 MB / alto 720×1280 ~29,5 MB
  (coincidem com PLANO.md §4); promoção adaptativa leve→medio→alto observada
  com folga de fps no desktop
- Comparação Água/Tempo 0 vs padrão: pixel medido — passe de memória e
  camada úmida corretos; convergência lenta do sonho é o comportamento
  onírico pedido

**Implementado, não testado:**
- Erros de câmera "ocupada/restrita/interrompida" (ramos prontos, não
  provocados), webglcontextlost/restored, pausa em segundo plano, câmera
  frontal (AVD sem câmera frontal: `hw.camera.front=none`), aparelho real

**Não feito (próximos sprints):** controles S2, captura S3, Palco S4,
áudio S5, importação S6, estabilização S7.

## Decisões registradas nesta sessão

- SDK Android mínimo instalado em `%LOCALAPPDATA%\Android\Sdk` (aprovado pelo
  usuário; ~1,7 GB: cmdline-tools 12.0, platform-tools, emulator,
  platforms;android-35, system-images;android-35;google_apis;x86_64)
- `adb reverse` (não forward) para o localhost do emulador acessar o dev
  server — mantém contexto seguro sem HTTPS
- Screencap via `screencap /sdcard + pull` (redireção do PowerShell corrompe
  PNG binário)
- Gancho de QA `window.__rotroscopParams` (será substituído pela UI do S2)
- Croma quantizado na escala ±0.4 (antes achatava saturação em cinza)

## Pendências / próximos passos

1. Usuário aprova S1 (ou pede ajustes de aparência: força do traço,
   suavização, paleta padrão)
2. **S2**: bottom sheet de controles (alça), paletas com hex, restaurar look
   de fábrica; aceite: resposta em tempo real, look restaurável
3. Teste em aparelho Android real continua marcado como não testado até o
   usuário rodar via `npm run test:emulator`/túnel e confirmar

## Como voltar

- `git log --oneline` → `git revert <commit>`; tag do último sprint concluído:
  `s0` (S1 ainda sem tag — será `s1` após aprovação)
