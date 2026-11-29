# Rotroscop-Art — Plano (Fase 0 + Fase 1)

Data: 2026-11-29 · Fonte: Prompt Mestre v2 (@S0LE)
Status: **aguardando aprovação**. Nenhum código ou dependência foi instalado ainda.

---

## 1. Fase 0 — Inspeção do projeto

A pasta `GitHub/Rotroscop-Art` estava vazia. Foi criada a estrutura de diretórios
(descrita em 2.1) apenas com arquivos de marcação `.gitkeep`. Não há código,
dependências nem build. Git inicializado com commit deste plano.

> Nota: o projeto mora dentro de uma pasta sincronizada pelo OneDrive.
> Risco de conflito de sincronização durante builds (node_modules).
> Mitigação: definir a pasta como "Sempre manter neste dispositivo" e evitar
> editar o projeto em duas máquinas ao mesmo tempo.

---

## 2. Arquitetura

### 2.1 Stack (decidida no prompt mestre — não será trocada sem pedido explícito)

| Camada | Escolha |
|---|---|
| UI | React 18+ com TypeScript estrito |
| Build/dev | Vite (plugin oficial `@vitejs/plugin-react`) |
| Gráficos | WebGL2 com GLSL puro (sem Three.js, sem post-processing prontos) |
| Testes | Vitest (proposta) |
| Qualidade | ESLint + Prettier (proposta) |
| Node | LTS 22 (`.nvmrc` já criado) |

### 2.2 Estrutura de pastas

```
Rotroscop-Art/
  public/            fontes hospedadas (Syne, Inter), ícones, favicon
  src/
    components/      UI React (bottom sheet, controles, palco, medidores)
    camera/          getUserMedia, estados, troca de câmera, espelhamento
    effect/          pipeline WebGL2; shaders separados em effect/shaders/
    audio/          AnalyserNode, bandas, matriz de modulação, cenas
    capture/         MediaRecorder, foto PNG, share/download
    import/          vídeo local no mesmo pipeline
    export/         empacotamento de captura, formatos, nomes de arquivo
    performance/    níveis, medidor de fps, modo adaptativo com histerese
    diagnostics/    log local exportável, painel fps/p95/memória
    contracts/      tipos e contratos compartilhados (sem lógica)
  tests/             testes de cálculos, contratos, estados e configurações
  .vscode/           extensions, settings, tasks, launch (S0)
  README.md  PLANO.md  PROGRESS.md  .nvmrc  .gitignore
```

### 2.3 Loop de renderização

- O loop vive **fora** do estado do React: um módulo em `effect/` dono do
  `WebGL2RenderingContext`, dos FBOs e do ping-pong.
- Fonte de quadros: `requestVideoFrameCallback` quando existir (Chrome/Android);
  senão `requestAnimationFrame` (Safari/iOS). Detectado em tempo de execução.
- React só recebe: parâmetros do efeito (para dentro, via objeto mutável
  compartilhado tipado) e métricas (para fora, com throttle de 10–15 Hz).
- Nenhum objeto/textura criado por quadro; buffers reutilizados; pausa quando
  `document.hidden` ou `webglcontextlost`.

---

## 3. Contratos principais (src/contracts/, resumo)

Estados explícitos; transições inválidas impedidas em tempo de compilação
(uniões discriminadas). Quem cria, libera.

| Contrato | Conteúdo essencial |
|---|---|
| `CameraState` | `desligada → pedindo-permissao → ativa → pausada/interrompida → erro(motivo)`; motivos: negada, ausente, ocupada, restrita, interrompida |
| `EffectParams` | traço 0–100, cores 4–16, abstração 0–100, movimento 0–100, água 0–100, tempo-de-sonho 0–100, paleta (id), seed fixa; defaults do §5 |
| `AudioFrame` | rms, pico, 4 bandas (subgrave/grave/médio/agudo), centroide, fluxo espectral (ataques), fase dinâmica (crescendo/clímax/queda/silêncio), estimativa de BPM {valor, travado, ×2, ÷2} |
| `ModulationMatrix` | fontes × destinos (Água, Tempo, Movimento, espessura, gotas, fluxo, secagem, paleta, grão) com intensidade, direção, curva, ataque, release, limites |
| `CaptureSession` | `ociosa → preparando → gravando → finalizando → salva|descartada`; canvas de saída com tamanho fixo; limite 60 s [proposta] |
| `PerfLevel` | `leve|medio|alto` + resolução interna + fps medido + p95; regras do modo adaptativo com histerese |
| `Settings` | objeto com `version: 1`, validação na leitura, retorno seguro aos padrões |

---

## 4. Orçamento de desempenho (estimativas calculadas — nada medido ainda)

Tempo por quadro: 24 fps = 41,7 ms; orçamento de trabalho = 75% → **31,2 ms/quadro**.

| Nível | Resolução interna | MB/buffer RGBA8 | 8 buffers RGBA8 | 8 buffers RGBA16F | Carga GPU @24 fps |
|---|---|---|---|---|---|
| Leve | 512×910 | 1,86 | 14,9 MB | 29,8 MB | ≈ 313 M leituras/s (28 por px) |
| Médio | 600×1067 | 2,56 | 20,5 MB | 41,0 MB | ≈ 522 M leituras/s (34 por px) |
| Alto | 720×1280 | 3,69 | 29,5 MB | 59,0 MB | ≈ 885 M leituras/s (40 por px) |

- Buffers considerados: bilateral ping-pong (2), traço (2), camada úmida meia-
  resolução ping-pong (2), memória de cor ping-pong (2) + saída (1) ≈ 8.
- Gravação: 8 Mbps × 60 s ÷ 8 = **60 MB** por clipe (12 Mbps = 90 MB).
- São estimativas de custo, **não garantia de fps**: validar por medição de
  intervalo entre quadros, começando no nível Leve, calibrando ~3 s.
- Sem `EXT_color_buffer_float` (esperado no iOS): RGBA8 + dithering, e testar
  se o rastro da aquarela desaparece por completo.

### Pipeline do efeito (ordem de passes)

1. Suavização que preserva bordas (recomendação: **bilateral separável 5×5 por
   eixo**, ~20 leituras; Kuwahara 7×7 dá ~4× o custo e o aspecto "chapado" já
   vem da quantização OKLab + camada úmida; manter Kuwahara como experimento).
2. Quantização em OKLab (4–16 níveis, transições com dither para não serrar).
3. Traço: Sobel/Scharr na luminância suavizada + smoothstep; espessura e
   deslocamento irregulares por ruído (seed fixa).
4. Respiração: distorção de baixa frequência, passos de 8–12/s [proposta].
5. Coerência temporal: estabilizar cor/bordas conforme o movimento.
6. Camada úmida (meia resolução): pigmento arrastado/difundido por ruído lento;
   movimento sangra, quietude assenta; luminância preservada para rostos.
7. Tempo onírico: traço no presente, cor com atraso `exp(-dt/tau)`, persistência
   0,2–2,5 s irregular, ciclos de 8–20 s. Nunca atrasar traço/preview/áudio.
8. Acabamento: veladura sobre papel, pigmento nas bordas, grão estático,
   contraste, vinheta sutil, paleta; traço legível por cima.

Determinismo (aceite S1): entrada fixa + movimento 0 + escuta 0 → dois quadros
consecutivos idênticos.

---

## 5. Identidade e controles

- Preto-Palco `#131318` · Grafite-Fundo `#1C1C26` · Borda `#32323E` ·
  Branco-Giz `#F5F1E6` · Cinzas `#8B8B96` / `#5B5B66` (decorativo) ·
  Laranja-Tinta `#F25C3B` (único destaque, só estados ativos) ·
  Violeta-Sonho `#9B7FD4` e Âmbar-Campo `#EFD9A7` (onírico/paletas) ·
  Sucesso `#5BB98C` · Erro `#E5484D`.
- Tipografia: **Syne ExtraBold** (display) + **Inter** (UI), hospedadas no app
  (`public/fonts`), com fallback geométrico documentado.
- UI escura discreta sobre a imagem; alvos ≥ 48 px; safe areas respeitadas.

### Controles (bottom sheet recolhível, aberto só pela alça) — defaults [proposta]

| Controle | Faixa | Padrão |
|---|---|---|
| Intensidade do traço | 0–100 | 65 |
| Cores | 4–16 | 8 |
| Abstração | 0–100 | 55 |
| Movimento das linhas | 0–100 | 35 |
| Água | 0–100 | 35 |
| Tempo de sonho | 0–100 | 40 |
| Escuta (áudio) | 0–100 | 0 |

### Paletas — hex [proposta, a confirmar]

| Paleta | Cores (OKLab-quantizadas no app) |
|---|---|
| Vigília (padrão) | cores da cena, sem hex fixo |
| Sonho Violeta | `#1B1530 #2E2450 #5A4585 #9B7FD4 #C9BCEB #EFD9A7 #F5F1E6 #131318` |
| Âmbar de Campo | `#241B10 #4A3A22 #8A6A3B #C99A54 #EFD9A7 #F5EFD9 #F5F1E6 #131318` |
| Trem Noturno | `#0D1117 #1C2635 #33465C #556E85 #8FA6B8 #F25C3B #EFD9A7 #F5F1E6` |
| Tinta e Giz | `#131318 #32323E #5B5B66 #8B8B96 #C9C4B8 #F5F1E6 #F25C3B` |

Paletas escuras usam papel tingido (acabamento, passo 8).

---

## 6. Matriz de compatibilidade (a confirmar por teste em runtime/dispositivo)

| Recurso | Chrome/Android (principal) | Safari/iOS (secundária) | Fallback |
|---|---|---|---|
| getUserMedia vídeo | sim | sim | mensagem + ação |
| WebGL2 | sim | sim (iOS 15+) | Canvas 2D simplificado → foto com efeito |
| Render target RGBA16F | varies (Adreno/Mali) | esperado **não** | RGBA8 + dithering |
| requestVideoFrameCallback | sim | **não** | requestAnimationFrame |
| MediaRecorder | sim (MP4 avc1 recente, WebM) | sim (MP4) | `isTypeSupported` mp4→webm; sem suporte: só foto |
| canvas.captureStream | sim | sim | — |
| Web Share (arquivos) | sim | sim | download direto |
| Wake Lock | sim | **não** | não mostrar o controle (regra 5) |
| Fullscreen API | sim | **não no iPhone** | viewport inteira via CSS |
| enumerateDevices (labels) | após permissão | após permissão | entrada padrão |
| HTTPS p/ câmera | obrigatório | obrigatório | túnel/localhost no dev |

Botões só aparecem quando a função existe e está suportada (regra 5).

---

## 7. Dependências [proposta — regra 8: confirmar antes de instalar]

**Runtime:** `react`, `react-dom` (nada mais; GLSL e áudio são APIs nativas).

**Desenvolvimento:** `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`,
`@testing-library/react` + `jsdom`, `eslint` + `prettier` (+ plugins TS/React).

Fontes Syne e Inter hospedadas em `public/fonts` (regra 7: sem CDN).
Versões exatas serão resolvidas no S0 consultando o registro npm na hora da
instalação (não confio em conhecimento de versão).

---

## 8. Riscos

1. **iOS sem float renderable** → memória da aquarela em RGBA8 pode deixar
   resíduo; teste dedicado de "rastro desaparece por completo".
2. **Sem rVFC no Safari** → latência +1 quadro na entrada de vídeo.
3. **Aquecimento** em teste sustentado de 10 min com gravação + áudio; modo
   adaptativo deve reduzir difusão antes de resolução.
4. **Codecs de gravação divergentes** entre plataformas; sempre usar extensão
   real do formato escolhido.
5. **Gestos × bottom sheet** (conflito histórico corrigido na v2 do prompt):
   tempos 300/500 ms, swipe ≥ 60 px, ignorar bordas do sistema.
6. **OneDrive × node_modules** (ver §1).
7. **StrictMode** monta duas vezes: criar/liberar recursos idempotente desde S0.

---

## 9. Cronograma — um sprint por vez, pare após cada um

| Sprint | Entrega | Critério de aceite (resumo) |
|---|---|---|
| S0 | Base VS Code, estrutura, contratos, README inicial, .vscode, fontes | rodar do zero seguindo só o README |
| S1 | Câmera + pipeline (passes 1–8), calibração, modo adaptativo, fallbacks | efeito ao vivo; erros tratados; determinismo; medição por nível; Água/Tempo 0 vs padrão |
| S2 | Controles e paletas | resposta em tempo real; look restaurável |
| S3 | Vídeo, foto, salvamento | arquivos abrem fora do app; troca de câmera não corrompe |
| S4 | Modo Palco e gestos | sem conflitos, inclusive gravando |
| S5 | Áudio reativo (matriz, cenas, ações ao vivo) | cada fonte/destino verificado; Escuta 0 não altera imagem; som gravado intacto |
| S6 | Importação | original intacto |
| S7 | Estabilização, README final | 10 min contínuos; 10 ciclos câmera+mic sem vazamento |

---

## 10. Primeiros passos de desenvolvimento (após aprovação)

1. **S0 — scaffold:** `npm create vite@latest` (template react-ts) na raiz do
   projeto; `npm install` com as dependências aprovadas.
2. `tsconfig` estrito (`strict`, `noUncheckedIndexedAccess`); mover pastas já
   criadas para o layout aprovado.
3. Escrever `src/contracts/*.ts` (§3) + testes de contrato no Vitest.
4. Baixar e hospedar Syne/Inter em `public/fonts` + `@font-face` com fallback.
5. `.vscode/` (extensions, settings, tasks, launch) + `.nvmrc` + README S0.
6. Método HTTPS para celular no dev (túnel vite `--host` + certificado ou
   GitHub Pages local); registrar no README.
7. Commit por passo verificado; tag `s0`; relatório curto e **PARE**.

---

## 11. Níveis de evidência deste documento

- **Feito e verificado:** pastas criadas, git disponível (2.54), Node/Python
  conferidos na máquina.
- **Calculado (estimativa):** todos os números de §4.
- **Implementado, não testado:** nada ainda.
- **Não feito:** todo o código.
- Matriz §6 é previsão a validar em dispositivo; nada foi medido.
