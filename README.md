# Rotroscop-Art — Rotoscopia ao vivo

App web mobile que transforma, ao vivo, o que a câmera do celular vê em
animação com aparência de rotoscopia artesanal onírica: linhas que respiram,
aquarela viva e imagem que escuta o som.

> **Estado em 2026-12-01 — tudo aprovado até agora:** S0–S9 ✅, **P1 ✅** e
> **proposta 1 ✅** — todos aprovados pelo V1su4rt no Realme C67 (tags
> `s0`…`s9` + `p1`). Histórico em [§9](#9-roteiro-fixo-sprints-e-método) e
> `PROGRESS.md`.
> **Logo novo (2026-12-01):** o ícone do app é agora o desenho
> **Tsuki-Tsuru** do V1su4rt (`design/2_Tsuki-Tsuru.png`) — guincho sobre a
> lua de aquarela — com assinatura **S0le** discreta em tinta sumi, gerada
> por `scripts/make-icons-from-logo.mjs`; cache subiu para `v3`. **Arte da
> tela inicial (2026-12-01):** manchas de aquarela estilo Japão antigo
> (`public/hero.svg`, gerada por `scripts/make-hero-art.mjs`) com título
> legível em Syne (estética oriental só no tratamento — sem kanji, sem
> fonte nova); cache subiu para `v4`. Próximo teste no aparelho: a tela
> inicial nova e o ícone Tsuki-Tsuru.

Índice:
[1. Propósito](#1-propósito) ·
[2. Instalação](#2-instalação-no-vs-code-do-zero) ·
[3. Rodar, celular, build, publicar](#3-rodar-testar-no-celular-build-e-publicar) ·
[4. Como funciona](#4-como-o-app-funciona) ·
[5. Pastas](#5-cada-pasta) ·
[6. Arquivos](#6-cada-arquivo) ·
[7. Dependências](#7-cada-dependência) ·
[8. Regras](#8-regras-do-projeto) ·
[9. Roteiro fixo](#9-roteiro-fixo-sprints-e-método) ·
[10. Contratos](#10-contratos-em-linguagem-comum) ·
[11. Manutenções manuais](#11-manutenções-manuais-práticas) ·
[12. Problemas comuns](#12-problemas-comuns) ·
[13. Atualizações e glossário](#13-atualizar-dependências-com-segurança)

## 1. Propósito

Para quem: cineastas experimentais, animadores, artistas audiovisuais, VJs e
performers.

O app faz: efeito de rotoscopia em tempo real na câmera, foto com efeito,
gravação de vídeo curto, modo Palco, reação ao som.

O app NÃO faz: não usa IA nem segmentação (é aproximação estilizada em GPU);
não tem backend, analytics ou CDN; não mexe nas mídias do usuário; não é
filtro de rede social.

Crédito: marca **@V1su4rt** discreta no visor e queimada nas fotos PNG; o
vídeo não leva marca (é o canvas cru do efeito).

> **Onde estamos:** S0 ✅ · S1 ✅ · S2 ✅ · S3 ✅ · S4 ✅ · S5 ✅ · S6 ✅ ·
> **S7 — Estabilização ✅ (tag `s7`):** o V1su4rt aprovou no Realme C67 o
> teste de 10 min com gravação + áudio e os 10 ciclos de câmera+microfone,
> sem vazamento. Corrigidos os vazamentos de tracks e refinada a interface
> (tela cheia, saída visível, menu sutil, Abrir Lienzo, assinatura).
> **S8 — Enquadramento ✅ (tag `s8`):** vídeo importado cabe inteiro na tela,
> com barras pretas quando a proporção do arquivo não bate com o aparelho;
> câmera e demo continuam preenchendo como antes.
> **S9 — Aquarela ✅ (tag `s9`, aceite 2026-11-30):** borda fibrosa com
> halo de água limpa, gota que cai e seca, mancha que segue o contorno e papel
> japonês. **S9.1 (poética da gota japonesa) implementado junto:** gota com
> temperamento (grave = grande e calma, agudo = pequena e nervosa), sombra
> que recai 2,1 s depois com 30% da energia, secagem do centro para fora com
> anel fantasma e halo em dois tons (contraste sumi). Escuta 0 continua
> exatamente como antes.
> Legenda e ritual em [§9](#9-roteiro-fixo-sprints-e-método).
> **Visual aprovado (2026-11-29):** o V1su4rt confirmou que o efeito de
> rotoscopia atual é **o efeito desejado**. Pode ser aprimorado com o tempo,
> mas a lógica visual que ele gostou fica preservada — ver regra 10 em [§9](#9-roteiro-fixo-sprints-e-método).
> **Aceite humano no celular (2026-11-30):** o V1su4rt aprovou, ele mesmo e
> fisicamente, no **Realme C67**, todos os testes feitos até o S5. Nenhum
> valor numérico do painel foi informado — não há número inventado aqui.
> **Pingos de aquarela reativos (2026-11-30) ✅:** acrescentados dentro do
> S5 ✅; o contorno é irregular, com borda de pigmento e fio curto. Com
> Escuta 0 a imagem continua exatamente a aprovada. Aprovados no celular
> Realme C67 pelo V1su4rt.
> Roteiro fixo e método obrigatório: [seção 9](#9-roteiro-fixo-sprints-e-método).
> Se você é outra pessoa ou outra IA: leia a seção 9 **antes** de tocar em
> qualquer arquivo. Não invente passos.

## 2. Instalação no VS Code (do zero)

1. Instale o Node.js LTS 22 (https://nodejs.org — ou `nvm install 22`).
2. Abra a pasta do projeto no VS Code. Ele recomenda as extensões
   (Oxc, Vitest, Prettier) — aceite.
3. Terminal: `npm install`.
4. `npm run dev` → abra http://localhost:5173.

## 3. Rodar, testar no celular, build e publicar

- **Rodar no computador (laptop = SÓ teste visual):** `npm run dev` abre o
  `index.html` em http://localhost:5173/Rotroscop-Art/ (abra
  http://localhost:5173/ — o Vite redireciona para o caminho do projeto). O
  service worker fica **desligado no dev** de propósito, para não atrapalhar
  a recarga automática.
- **Build:** `npm run build` → gera `dist/`. **Testar o build:**
  `npm run preview`. **Testar a instalação no laptop:**
  `npm run test:local` (faz o build e abre o preview). O service worker só
  registra no build — teste PWA no laptop sempre pelo preview, nunca pelo dev.
- **Celular é o resultado final; laptop é apenas bancada visual.** O que for
  medido no laptop não substitui o teste no aparelho (regra 3 de §8).
- **Testes:** `npm run test`. **Tipos:** `npm run typecheck`.
  **Lint:** `npm run lint`.
- **No celular (rota principal de hoje — GitHub Pages):** abra
  https://sole87cv-coder.github.io/Rotroscop-Art/ no Chrome do celular —
  HTTPS nativo, a câmera funciona sem túnel nem certificado. Toque em
  **Iniciar câmera** e permita o acesso; o botão quadrado no topo-direito
  alterna **dianteira/traseira**. Com `?demo=1` na URL aparecem dois
  botões: _Abrir Lienzo_ (tela já desenhada, sem câmera nem microfone) e
  _Iniciar câmera_ (ao vivo). Durante o efeito, o topo-direito tem **tela cheia** e
  **sair**; o selo antigo _demo_ virou a assinatura _Por V1su4rt Rotroscopic_.
- **No celular pela rede local (desenvolvimento antes do push):** a câmera
  só funciona em contexto seguro. Método funcional sem instalar nada no projeto:
  1. `npm run dev -- --host` (anote o endereço da rede).
  2. Em outro terminal: `npx cloudflared tunnel --url http://localhost:5173`
     (ou `npx ngrok http 5173`). Ele devolve um endereço `https://...`.
  3. Abra esse endereço no Chrome do celular (mesma rede não é obrigatória
     com túnel). Aceite o aviso do túnel gratuito na primeira vez.
     Alternativa permanente (adiciona 1 dependência de dev, `@vitejs/plugin-basic-ssl`):
     pedir aprovação e seguir a regra 8 do projeto.
- **No emulador Android local (sem HTTPS):** `npm run dev` num terminal e,
  noutro, `npm run test:emulator`. O script liga o AVD, faz
  `adb reverse tcp:5173` (empresta o dev server do PC para o localhost do
  emulador) e abre `http://localhost:5173` **dentro** do emulador —
  localhost é contexto seguro lá, então a câmera funciona sem túnel. A
  câmera do emulador é virtual (padrão em movimento) ou a webcam do PC,
  definida no AVD. Requer Android SDK (`adb`) instalado; o script diz o que
  fazer se não encontrar.
- **Sem celular e sem emulador:** `npm run test:fakecam` abre Chrome/Edge com
  câmera sintética do Chromium e permissão automática — ótimo para desenvolver
  o pipeline do efeito.
- **Câmeras do celular = o app de verdade.** Frontal/traseira por
  `facingMode`; o botão de trocar alterna as duas do aparelho. O pedido de
  câmera (e o de microfone) acontece **só quando você toca em "Iniciar
  câmera"** — nunca ao abrir a página. Se o Chrome mostrar _"This site can't
  ask for your permission"_, feche qualquer bolha/overlay de outro app e em
  Chrome ▸ Configurações ▸ Configurações do site ▸ Câmera/Microfone permita
  o domínio `sole87cv-coder.github.io`, depois recarregue e toque de novo.
- **Câmeras do laptop = SÓ teste visual** (não são o produto final).
  `npm run test:webcam` abre Chrome/Edge com permissão auto-concedida — sem
  pop-up, sem HTTPS. Ordem fixa: **HD User Facing é a principal** (abre
  primeiro, com espelho na prévia) e **EOS Webcam Utility é a secundária**.
  O botão de trocar alterna
  `HD User Facing → EOS Webcam Utility → HD User Facing` pelos `deviceId`
  exatos dos rótulos — não por `facingMode`, que no desktop pode escolher a
  câmera errada. Para forçar uma pelo nome, use `?cam=HD%20User%20Facing` ou
  `?cam=EOS%20Webcam%20Utility` na URL. Esse ramo nunca roda no celular.
- **Importar um vídeo (S6):** na tela inicial, toque em **Importar vídeo** e
  escolha um `.mp4`/`.webm`/`.mov` do aparelho. Ele entra no mesmo efeito da
  câmera, toca em loop e sai com o **X** no topo. **O som do arquivo toca e
  também faz a imagem reagir** — não é preciso microfone. Ao importar, **Escuta
  sobe para 100 automaticamente** (com 0 a imagem ficaria parada); ao sair com
  **X**, volta ao valor que você tinha antes. Você pode baixar ou subir Escuta
  nos Controles como de costume. O arquivo escolhido **não é modificado nem
  enviado**: o app só aponta para ele por uma URL temporária, liberada ao sair.
  Se o vídeo não abrir, aparece uma mensagem curta e a tela inicial continua
  disponível.
- **Publicar:** `dist/` é 100% estático. Qualquer hospedagem serve
  (GitHub Pages, Netlify, Vercel). HTTPS é obrigatório para a câmera.
- **Site de testes e diagnósticos (GitHub Pages):**
  https://sole87cv-coder.github.io/Rotroscop-Art/ — publicado
  automaticamente pelo workflow `Rotroscopia_Art` a cada push na `main`.
  Serve para **testar e diagnosticar o app em desenvolvimento** em celular
  real (HTTPS pronto, parâmetros `?demo=1` e `?cam=` funcionam lá). Não é
  lançamento nem promessa de estabilidade: o conteúdo é exatamente o que os
  sprints concluídos entregaram (checklist na seção 9). Quando um aceite
  pedir "dispositivo", ele pode ser validado aqui.

## 4. Como o app funciona

```
câmera ──▶ efeito WebGL2 ──▶ tela (pré-visualização)
 (S1)      (S1, 8 passes)      │
                               ├─▶ foto PNG (S3)
                               └─▶ gravação MP4/WebM (S3)
áudio (mic) ─▶ análise ─▶ modulação do efeito (S5)
```

O loop de renderização vive fora do React. O React mostra controles e recebe
métricas. Tudo é processado no aparelho, localmente.

> Estado atual: câmera, efeito ao vivo, captura, Palco, áudio e importação
> implementados; **S0–S7 aprovados no celular pelo V1su4rt (Realme C67,
> 2026-11-30)**. Nenhum número de aparelho foi informado ou inventado.

## 5. Cada pasta

| Pasta              | Propósito                        | O que pode entrar                                               |
| ------------------ | -------------------------------- | --------------------------------------------------------------- |
| `src/contracts/`   | Tipos e contratos compartilhados | só tipos, constantes e validadores puros; NADA de DOM/navegador |
| `src/components/`  | UI React                         | componentes com CSS Modules                                     |
| `src/camera/`      | getUserMedia e estados           | lógica de câmera (S1)                                           |
| `src/effect/`      | pipeline WebGL2                  | loop + `shaders/` com um `.glsl` por passe                      |
| `src/audio/`       | análise e modulação              | Web Audio (S5)                                                  |
| `src/capture/`     | MediaRecorder e foto             | gravação/PNG (S3)                                               |
| `src/import/`      | vídeo local                      | decoder no mesmo pipeline (S6)                                  |
| `src/export/`      | formatos e nomes                 | empacotamento de captura                                        |
| `src/performance/` | níveis e adaptativo              | medidor por intervalo de quadro (S1)                            |
| `src/diagnostics/` | log local exportável             | sem imagem/áudio/dados pessoais                                 |
| `src/styles/`      | tokens e fontes globais          | só variáveis e `@font-face`                                     |
| `src/pwa/`         | instalação e service worker (P1) | decisão da oferta, registro do SW, prompt nativo                |
| `scripts/`         | ferramentas de máquina (P1)      | gerar ícones e injetar assets no `sw.js` do build               |
| `tests/`           | testes automáticos               | cálculos, contratos, estados, configurações                     |
| `public/`          | arquivos servidos como estão     | fontes, favicon, `manifest.webmanifest`, `sw.js`, `icons/`      |
| `.vscode/`         | integração com o editor          | extensões, tasks, launch                                        |
| `node_modules/`    | dependências instaladas          | criada só por `npm install`; não editar nunca                   |
| `dist/`            | build de produção                | criada só por `npm run build`; não editar                       |

## 6. Cada arquivo (S0)

| Arquivo                        | Propósito                             | Quem usa                 | Cuidado ao editar                                                                                          |
| ------------------------------ | ------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `index.html`                   | casca da página, meta mobile e PWA    | navegador/Vite           | manter `viewport-fit=cover`, `theme-color` e os links com caminho absoluto (`/manifest.webmanifest`)       |
| `public/manifest.webmanifest`  | identidade do app instalável          | navegador/Pages          | `start_url` e `scope` relativos (`./`) — não colocar domínio                                               |
| `public/sw.js`                 | cache offline (P1)                    | navegador                | subir `CACHE_VERSION` a cada mudança de runtime; nunca cachear câmera/vídeo do usuário                     |
| `scripts/inject-sw-assets.mjs` | lista de arquivos do build no `sw.js` | `npm run build`          | filtrar só `.js/.css/.woff2/.ttf`; ícones entram sob demanda                                               |
| `scripts/make-icons.mjs`       | gera PNGs dos SVGs dos ícones         | `npm run icons` (manual) | rodar só quando o desenho mudar; PNGs são versionados                                                      |
| `src/main.tsx`                 | monta o React (StrictMode)            | index.html               | StrictMode é obrigatório (regra de vazamento)                                                              |
| `src/App.tsx`                  | shell da app                          | main.tsx                 | monta a tela de câmera (S1); receberá os controles (S2)                                                    |
| `src/App.module.css`           | estilos do shell                      | App.tsx                  | só tokens, sem hex solto                                                                                   |
| `src/index.css`                | reset + base global                   | main.tsx                 | importar aqui novos globais                                                                                |
| `src/styles/tokens.css`        | todas as cores/fontes/espaços         | todo CSS                 | mudou aqui = mudou no app inteiro                                                                          |
| `src/styles/fonts.css`         | `@font-face` Syne/Inter               | index.css                | arquivos em `public/fonts`                                                                                 |
| `src/contracts/*.ts`           | contratos (§10)                       | todos os módulos         | quebrar contrato = quebrar sprint; teste antes                                                             |
| `tests/contracts.test.ts`      | testes de contratos/cálculos          | vitest                   | números esperados vêm do PLANO.md §4                                                                       |
| `vite.config.ts`               | dev server + config do vitest         | Vite                     | `server.host` é necessário p/ celular; `base: '/Rotroscop-Art/'` é o caminho do GitHub Pages — não remover |
| `tsconfig*.json`               | TypeScript estrito                    | tsc                      | não desligar `strict`                                                                                      |
| `.oxlintrc.json`               | regras de lint                        | oxlint                   | —                                                                                                          |
| `PLANO.md` / `PROGRESS.md`     | plano e estado do projeto             | humanos                  | atualizar a cada sprint                                                                                    |

## 7. Cada dependência

Runtime (quebra o app se removida):

| Pacote                | Versão | Propósito        | Onde é usada                  | Atualizar                                            |
| --------------------- | ------ | ---------------- | ----------------------------- | ---------------------------------------------------- |
| `react` / `react-dom` | ^18.3  | biblioteca de UI | `src/main.tsx`, `components/` | `npm i react@latest` — checar guia de migração antes |

Só de desenvolvimento (quebra ferramentas, não o app):

| Pacote                                                 | Propósito             | Usada em             | Remover quebra               |
| ------------------------------------------------------ | --------------------- | -------------------- | ---------------------------- |
| `vite` + `@vitejs/plugin-react`                        | dev server e build    | `npm run dev/build`  | nada roda                    |
| `typescript`                                           | checagem de tipos     | `typecheck`, `build` | build falha                  |
| `vitest` + `jsdom`                                     | testes automáticos    | `npm test`           | aceite de sprints impossível |
| `@testing-library/react` + `@testing-library/jest-dom` | testes de componentes | testes do S2+        | idem                         |
| `oxlint`                                               | lint rápido           | `npm run lint`       | qualidade                    |
| `prettier`                                             | formatação            | `npm run format`     | consistência                 |
| `@types/*`                                             | tipos do React/Node   | tsc                  | typecheck falha              |

## 8. Regras do projeto

1. Só APIs reais do navegador, detectadas em runtime.
2. Recurso não suportado fica invisível — nenhum botão morto.
3. Número medido ≠ número estimado; sempre separados.
4. Nunca modificar/apagar mídia do usuário.
5. 100% local; fontes hospedadas no app.
6. Pausar e perguntar antes de: dependência nova, troca de tecnologia,
   corte de requisito.
7. Um sprint por vez, com relatório e aprovação (ver PLANO.md §9).

## 9. Roteiro fixo: sprints e método

O projeto anda por **sprints numerados, na ordem, um por vez**. Esta lista é o
roteiro oficial (mesma fonte de PLANO.md §9) e vale para humanos e IAs:
**não invente passos, não pule sprint, não antecipe código de sprint futuro.**

Como marcar — **ritual de conclusão de toda etapa** (não pule, não invente):

- ✅ `[x]` = etapa **concluída**: código + testes verdes + aceite no aparelho +
  tag `sN` registrada.
- 🟡 `[ ]` com aviso de status = **pronta para teste no celular**: código
  implementado, publicado, testes verdes; falta o olhar no aparelho. **Não é
  "concluída"** e não ganha tag.
- ⬜ `[ ]` sem aviso = não iniciada.

Ao terminar cada etapa: rode a verificação local, atualize **esta seção e o
PROGRESS.md**, peça o teste no celular e **PARE**. Só troque por `[x]` e crie a
tag quando o responsável confirmar no aparelho.

- [x] **S0 — Base** (tag `s0`) · estrutura de pastas, TypeScript estrito,
      contratos em `src/contracts/` com testes, fontes locais (Syne/Inter),
      `.vscode/`, README.
      _Aceite:_ rodar do zero seguindo só o README.
- [x] **S1 — Câmera + efeito** (tag `s1`) · `getUserMedia` com máquina de
      estados e erros mapeados, pipeline WebGL2 de 8 passes, loop fora do React,
      modo adaptativo com migração de memória no resize, `?demo=1`, `?cam=`,
      scripts de teste (emulador, câmera sintética, webcam).
      _Aceite:_ efeito ao vivo; erros tratados; determinismo (movimento 0 +
      escuta 0 → quadros idênticos); medição por nível.
- [x] **S2 — Controles e paletas** (tag `s2`) · bottom sheet aberto só pela alça, com os
      seis sliders (traço 65, cores 8, abstração 55, movimento 35, água 35,
      sonho 40 — defaults do PLANO §5), seletor de paleta como **segunda vista do
      mesmo sheet** e "Restaurar look de fábrica". A UI está desenhada e travada
      no canvas `.kombai/canvas/rotroscop-art-ui.canvas` (Visor, Controles,
      Paleta, Palco) — implementar conforme o design, sem improvisar layout.
      _Aceite:_ resposta em tempo real; look restaurável.
- [x] **S3 — Captura** (tag `s3`) · foto PNG com efeito, gravação ≤ 60 s via
      MediaRecorder (MP4 → WebM escolhido por `isTypeSupported`), share/download,
      extensão real do formato salvo.
      _Aceite:_ arquivos abrem fora do app; troca de câmera não corrompe.
- [x] **S4 — Modo Palco e gestos** (tag `s4`) · tela sem nenhuma interface (só o
      quadro); entrada/saída por gestos conforme PLANO.md §8 (risco 5): tempos
      300/500 ms, swipe ≥ 60 px, ignorando bordas do sistema.
      _Aceite:_ sem conflito com o bottom sheet, inclusive gravando.
- [x] **S5 — Áudio reativo** (tag `s5`) · AnalyserNode com 4 bandas + centroide + fluxo
      espectral, matriz fonte→destino (água, sonho, movimento, espessura, grão),
      cenas; controle de Escuta (padrão 0) e botão invisível se não suportado.
      _Implementado:_ `src/audio/` + uniforms nos shaders de traço/água/grão;
      troca de cena limpa o attack/release; **Escuta 0 entrega frame ocioso aos
      shaders** (não altera imagem mesmo com microfone ligado); o clipe anexa a
      track crua do microfone — sem AnalyserNode no caminho — e mostra "sem som"
      quando não há mic.
      _Aceite automatizado:_ 10 fontes e 9 alvos da matriz, bandas/centroide/fluxo,
      Escuta 0 e áudio no clipe verificados em `tests/audio.test.ts`,
      `tests/loopAudio.test.ts`, `tests/capture.test.ts`.
      _Corrigido em 2026-11-29:_ o loop guardava o valor de **Escuta** no
      instante em que começava (0). Mesmo subindo o slider depois, o efeito
      continuava com 0 — a imagem não reagia ao mic. Agora Escuta, cena e
      stream do mic são lidas **ao vivo a cada quadro**.
      _Como testar:_ abra a alça **Controles** e suba **Escuta** para 60–80;
      com Escuta 0 a imagem deve ficar idêntica (isso é o contrato, não bug).
      _Aceite:_ marcado como **concluído pelo V1su4rt em 2026-11-29**, depois
      de aprovado o efeito reativo no celular. Nesta sessão não foram medidos
      o som do clipe nem a comparação Escuta 0 — esses pontos são cobertos
      pelos testes automatizados e ficam registrados em `PROGRESS.md`.
      _Diagnóstico reforçado em 2026-11-30:_ contexto de áudio sem taxa fixa
      (evita recusa em Android), retomada automática se nascer suspenso,
      limpeza total em falha, mic encerrado/revogado detectado com nova
      tentativa espaçada, permissão negada **não esconde mais o slider de
      Escuta** (agora há dica e botão “Tentar mic”), importação também pede o
      mic no gesto do toque e Escuta 0 limpa o attack/release da modulação.
      Painel opcional `?diag=1` mostra `ctx`, `mic`, `rms`, `hz` e `quadro`
      sem alterar o visual normal. Nada disso troca a lógica aprovada (regra 10).
      _Medido no aparelho (V1su4rt, Realme C67, 2026-11-30):_ ao abrir com `?diag=1`,
      câmera ainda desligada e Escuta em 0, o painel mostrou `ctx=-`,
      `mic=não`, `rms=0.000`, `hz=-`, `quadro=0ms` — estado esperado. Depois
      de subir **Escuta** no celular, o V1su4rt confirmou que **funcionou**;
      os valores exatos do painel não foram informados, então nenhum número
      é inventado aqui.
      _Status:_ **✅ concluído, com tag `s5`**; reforço de 2026-11-30
      confirmado no aparelho (Realme C67) por relato do V1su4rt, sem reabrir
      o aceite.
      _Pingos de aquarela reativos (2026-11-30):_ o som agora pinga quatro
      poças de tinta na mesma folha úmida — pense em tinta caindo no papel:
      o contorno não é círculo de régua. Tem lobos largos, médios e finos,
      uma borda onde o pigmento se acumula e um fio curto escorrendo; depois
      a água difunde e seca o rastro. A referência é a aquarela de verdade:
      a borda pigmentada, o bloom/backrun (água empurrando o pigmento para
      fora) e a granulação do papel. O som escolhe tamanho, cor e brilho.
      As cores vêm da própria paleta; na **Vigília** (padrão, sem hex fixo),
      de deslocamentos da própria tinta. Traço, grão, paletas, controles,
      Palco e painel continuam iguais; **Escuta 0 desliga o pingo no mesmo
      quadro**, sem deixar rastro. O efeito só roda com **Água > 0** (padrão
      35). É acréscimo ao S5, não novo sprint, e **não reabre o aceite**.
      _Verificado no laptop (2026-11-30):_ 104/104 testes, typecheck ✅,
      lint sem avisos, build ✅ (`index-DrJL9r54.js`). Com cena parada e mic
      simulado, **7–8% dos pixels ganharam cor** e **5–6% mudaram de RGB**
      (contra ~0,1–0,3% no controle sem som) — a mesma faixa da versão
      anterior. O brilho do pingo chegou a **0,71** com Escuta 80
      (`rms≈0,426`, `ctx=running`) e ficou em **0 em todos os quadros com
      Escuta 0**, inclusive ao voltar a 0. 0 erros de console. Tentei medir
      a circularidade no navegador, mas a medição não separou os pingos da
      tinta difusa — não invento número de forma. Esses números são do laptop.
      **No celular, o V1su4rt aprovou os pingos a olho humano no Realme C67
      em 2026-11-30**, sem informar valores do painel. Status: **✅ aprovados**
      como acréscimo ao S5.
- [x] ✅ **S6 — Importação (tag `s6`)** · vídeo local processado no mesmo
      pipeline do efeito.
      _Implementado:_ botão **Importar vídeo** na tela inicial; o arquivo é
      só apontado por uma URL de blob (sem leitura, cópia ou reencodeamento),
      toca em loop e pode ser trocado pelo botão de sair. A URL temporária é
      revogada ao sair; o arquivo permanece intacto. Ao sair, o app volta
      exatamente para a tela anterior (demo, câmera ou início).
      _Som do vídeo (correção de 2026-11-30):_ antes o `<video>` era aberto
      com `muted=true` e o analisador só escutava o microfone — por isso o
      clipe ficava mudo. Agora o som do arquivo entra no **mesmo analisador**,
      vai para as caixas e para o clipe gravado; o painel `?diag=1` mostra
      `fonte=video`. Sem vídeo importado, continua `fonte=mic`. A imagem
      aprovada e a regra **Escuta 0** não mudaram.
      _Reação visual (correção de 2026-11-30):_ o V1su4rt relatou que, com som
      já funcionando, a imagem continuava parada. Causa: **Escuta nasce em 0**
      e, por contrato, 0 congela o visual — o som entrava, mas nada chegava aos
      pingos. Por decisão dele, **só no vídeo importado** Escuta sobe para 100
      ao abrir o arquivo e volta ao valor anterior ao sair com **X**. Câmera,
      demo e o visual aprovado seguem com o padrão 0. Sem áudio no arquivo,
      `rms=0` e a imagem fica igual à aprovada.
      _Aceite automatizado:_ `tests/import.test.ts` (8 testes),
      `tests/importUi.test.tsx`, `tests/audio.test.ts` e `tests/loopAudio.test.ts`
      verificam que `arrayBuffer`/`stream`/`slice` nunca são chamados, que a
      URL é liberada, que o som do vídeo vai à saída e ao gravador, que
      `createMediaElementSource` não é chamado duas vezes e que a troca
      vídeo→mic solta o nó antigo, que Escuta sobe no vídeo e volta ao sair.
      _Status:_ **✅ aprovado pelo V1su4rt no Realme C67 em 2026-11-30.** Ele
      confirmou no aparelho a importação, o som do arquivo e a reação da imagem
      ao som. Nenhum valor numérico do painel foi informado — nenhum número de
      aparelho é inventado aqui. Tag `s6` criada no commit deste registro.
- [x] ✅ **S7 — Estabilização (tag `s7`)** · ajuste fino de aparência e
      desempenho, medições sustentadas, README final.
      _Auditoria de 2026-11-30 (corrigida):_ dois vazamentos reais em ciclos.
      (1) Cada gravação criava `canvas.captureStream()` e nunca parava a track
      de vídeo — 10 clipes deixavam 10 tracks capturando o canvas. (2) Se
      `video.play()` falhasse ao ligar/trocar câmera, a stream nova ficava
      ligada porque `this.stream` ainda apontava para a antiga. Agora o
      gravador para **só as tracks de vídeo que criou** (áudio é emprestado do
      mic/analisador e não pode ser cortado) em `onstop`, `onerror`, falha de
      formato e `dispose()`; a câmera para a stream nova quando o `play()`
      falha e devolve o visor para a câmera que funcionava. Traço, água, grão,
      paletas, controles, Palco e Escuta 0 intactos.
      _Interface (pedido do V1su4rt em 2026-11-30):_ botão de **tela cheia**
      no topo-direito (aparece só onde o navegador oferece a API; **Esc**
      também sai), botão **sair** visível para voltar à tela inicial liberando
      câmera, mic e gravador, menu de controles em vidro fosco sutil, botão
      _Rodar demo_ renomeado para **Pintar Lienzo** e, em ajuste pós-`s7`,
      para **Abrir Lienzo**; selo _demo_ substituído por **Por V1su4rt
      Rotroscopic** no canto superior esquerdo. A tela
      inicial agora some ao entrar no efeito (antes ficava por cima do demo)
      e volta ao tocar em sair. Conferido no navegador a 390×844: assinatura,
      foto, clipe, tela cheia e sair na mesma linha, sem sobreposição;
      `?demo=1` sem erros de console.
      _Verificado no laptop (não no celular):_ typecheck ✅, lint 0 avisos,
      **118/118 testes** (6 de vazamento + 1 de interface), build ✅.
      _Aceite (V1su4rt, Realme C67, 2026-11-30):_ **✅ aprovado** — "fiz Test
      no meu Celular tudo certo"; 10 min contínuos com gravação + áudio e os
      10 ciclos de câmera+microfone passaram sem vazamento observado. Nenhum
      número de aparelho foi informado, portanto nenhum é inventado aqui.
      A pedido dele, a opacidade do menu subiu de 86% para **94%** mantendo o
      `blur(16px)`; conferido no navegador (`... / 0.94`). Tag `s7` criada
      no commit do aceite (`dcd1b09`), depois da publicação e do Actions ✅.
- [x] ✅ **Ajuste pós-`s7` (sem nova tag, sem mudança de comportamento)** ·
      o V1su4rt achou que _Pintar Lienzo_ ainda cheirava a demo. O mesmo botão
      passou a se chamar **Abrir Lienzo** e ganhou uma linha de ajuda:
      "Lienzo é uma tela já desenhada: o efeito roda sem câmera nem microfone."
      O código da fonte sintética, os controles, o efeito e o fluxo aprovado
      seguem idênticos — só texto. A tag `s7` não foi reescrita.
- [x] ✅ **S8 — Enquadramento do vídeo importado (tag `s8`)** · pedido do
      V1su4rt em 2026-11-30: "o vídeo se adapte à tela vertical ou horizontal
      para o tamanho de cada aparelho, para não vazar a imagem".
      O canvas do vídeo importado usa `object-fit: contain`: o quadro inteiro
      aparece e a sobra vira barras da cor do palco. Virar o celular basta —
      o CSS se ajusta sozinho, sem recarregar. **Câmera, demo, Modo Palco e
      Escuta 0 continuam iguais** (ainda `cover`). A foto PNG exportada
      continua no formato original do vídeo, sem corte e sem barras, por
      decisão do próprio V1su4rt. Teste em `tests/importUi.test.tsx` cobre
      `contain` ao importar e a volta ao normal ao sair.
      _Verificado no laptop/navegador (não no celular):_ typecheck ✅,
      lint ✅, **118/118 testes**, build ✅; com um clipe horizontal real
      (910×512) a 390×844 o canvas calculou `object-fit: contain`, continuou
      `contain` depois de virar para 844×390 e voltou a `cover` ao sair —
      0 erros de console e 0 requisições falhas.
      _Aceite (V1su4rt, Realme C67, 2026-11-30):_ **✅ aprovado** — "Perfeito, tudo certo com a adaptação do vídeo importado". Nenhum número do aparelho foi informado ou inventado. Tag `s8` criada neste aceite.
- [x] ✅ **S9 — Aquarela japonesa (tag `s9`)** · refina a
      mancha de aquarela já aprovada dentro do S5, sem trocar a lógica visual
      (regra 10). Quatro aprimoramentos, TODOS ativados só com cor reativa
      (Escuta 0 não muda nada da imagem aprovada) — mais o pacote S9.1
      (poética da gota japonesa) já implementado:
      _S9.1-1) gota com temperamento_ — a batida forte escolhe: grave forte
      (banda low > 0,5) gera a gota GRANDE e calma (cai devagar, espalha
      largo, maré visível); agudo, a PEQUENA e nervosa (cai rápido, dedos
      capilares finos). Além disso, 2,1 s depois da gota principal nasce a
      SOMBRA: a mesma gota reencenada com ~30% da energia e pouso deslocado
      perto do original — o papel lembra a chuva. Uma sombra por ciclo.
      _S9.1-2) dissolução com anel fantasma_ — a poça seca do centro para
      fora (onde a água era mais funda desaparece primeiro) e deixa por
      ~2 s um anel fraco: a memória de onde a água esteve (o ma, o
      intervalo do sumi-e).
      _S9.1-3) contraste sumi no halo_ — o halo de água limpa não salta do
      tom de uma vez: passa por dois passos (papel → meio-tom → papel),
      criando a borda de respiração que separa a mancha do papel.
      Referências profissionais: Curtis et al. 1997 (edge darkening,
      backruns, granulação — https://grail.cs.washington.edu/projects/
      watercolor/paper_small.pdf); Moxi/HKUST (tinta em papel absorvente);
      Georgia Tech SIGGRAPH Asia 2024 (difusão de tinta em gota).
      _A) borda fibrosa_ — o contorno da poça ganha macro (contorno lento),
      micro (dente do papel) e fibra longa; após a borda, um halo de água
      limpa (backrun) devolve a cor do papel.
      _B) gota que cai e seca_ — uma batida forte (onset > 0,26) com cor
      reativa faz nascer UMA gota; ela cai (~0,36 s), abre dedos capilares,
      espalha na direção do contorno da imagem e seca deixando a linha de
      maré; intervalo mínimo de 1,4 s entre gotas; o relógio é o tempo real.
      _C) mancha que segue o contorno_ — o gradiente de luminância da imagem
      estica os lobos da poça para onde o desenho muda de tom.
      _D) secagem desigual_ — o papel japonês bebe água em ritmos diferentes
      (fibra vertical), com fibra de papel no acabamento.
      _Verificado no laptop (não no celular):_ typecheck ✅, lint ✅,
      **122/122 testes** (4 novos em `tests/dropS9.test.ts`: Escuta 0 nunca
      cria gota, batida forte nasce, intervalo respeitado, gota seca sem som),
      build ✅. Escuta 0 é coberto por teste: o estado só envelhece e nada é
      desenhado.
      _Aceite (V1su4rt, Realme C67, 2026-11-30):_ **✅ aprovado** — "test no
      celular deu certo". S9 + S9.1 juntos. Tag `s9` criada neste aceite.
      Próximo sprint: P1 da PWA (instalação do app nos dispositivos).
- [x] ✅ **P1 — Instalação no dispositivo (PWA) (tag `p1`)** · código pronto, sem
      dependência nova: `manifest.webmanifest`, ícones PNG (192, 512,
      maskable e Apple), service worker com pré-cache, botão **Instalar
      app** e instrução manual para iPhone/Android. O efeito aprovado,
      paletas, controles, Palco e Escuta 0 **não foram tocados**.
      _Verificado no laptop (não no celular):_ typecheck ✅, lint ✅,
      **143/143 testes**, build ✅; no preview `localhost:4173`: manifest
      200 com `standalone`, SW ativo no escopo `/Rotroscop-Art/`, cache
      `rotroscop-art-v1` com o shell, recarregamento **offline** sem erros,
      botão e ajuda no UA Android. No dev não há SW (decisão deliberada).
      _Publicado:_ commit `1c795aa`, Actions #46 ✅, manifest e `sw.js`
      respondendo 200 no Pages (medido em 2026-12-01).
      _Teste refeito com o build `v2` (exigência do README anterior) e
      **✅ aprovado pelo V1su4rt no Realme C67 em 2026-12-01**: "P1 aprovado
      verificado". Tag `p1` criada neste aceite. Checklist §11.4 completo.
- [x] ✅ **Proposta 1 — gota ancorada ao contorno** (implementada em
      2026-12-01): `src/effect/dropAnchor.ts` olha uma miniatura 32x32 da
      cena **só quando a gota nasce** e escolhe a borda mais forte perto do
      ponto sorteado; `pipeline.ts` aplica a âncora com deriva curta.
      Escuta 0, Água 0, traço/água/grão, paletas, controles e Palco seguem
      intactos.
      _Verificado no laptop (não no celular):_ typecheck ✅, lint ✅,
      **150/150 testes** (7 novos em `tests/dropAnchor.test.ts`), build ✅;
      `dist/sw.js` com `CACHE_VERSION = v2` e o JS novo injetado.
      _Publicado:_ commit `cc9e1ca`.
      _Aceite (V1su4rt, Realme C67, 2026-12-01):_ **✅ aprovada** —
      "Proposta 1 aprovada e verificada". Nenhuma tag nova (é acréscimo
      ao S9, não sprint); registro em PROGRESS.md.
- [ ] 🟡 **Bugfix — troca frontal/traseira no Android (2026-12-01)** ·
      `CameraController` libera a câmera atual e tenta novamente quando o
      aparelho retorna `NotReadableError`/`TrackStartError`; se a troca falhar,
      tenta restaurar a câmera anterior e bloqueia trocas concorrentes.
      _Verificado localmente:_ typecheck ✅, lint ✅, **153/153 testes**, build ✅.
      _Publicado:_ commit `710a82c`, Actions #53 ✅.
      _Pendente:_ repetir a troca no celular físico (a simulação de testes não
      substitui esse aceite). Sem tag; é correção de confiabilidade, não sprint.

### Regras de método (valem para qualquer pessoa ou IA que continuar)

1. **Antes de tocar em código:** leia esta seção, `PROGRESS.md` (estado real e
   decisões) e `PLANO.md` (arquitetura, orçamento, contratos, §9). O que não
   estiver nessa ordem não é requisito.
2. **Um sprint por vez** (regra 7 de §8). Entregas de sprints futuros não
   entram no código — nem "de empurrão".
3. **Pare e pergunte** (regra 6 de §8) antes de: nova dependência, mesmo de
   desenvolvimento; troca de tecnologia; corte ou alteração de requisito.
4. **Contratos são lei:** mexer em `src/contracts/` exige `npm run test`
   verde. Quebrar contrato = quebrar sprint.
5. **Ritual de conclusão, toda etapa, sempre nesta ordem:** (1) `npm run
typecheck && npm run lint && npm test && npm run build` verdes; (2) publicar
   e conferir a página no ar; (3) atualizar **README §9 e `PROGRESS.md`** com o
   status real (✅/🟡/⬜) e **pedir o teste no celular**; (4) só depois do aceite
   no aparelho: marcar `[x]`, criar a tag `sN`, anotar data/evidência; (5)
   relatório curto → **PARE**. Nunca pule o passo 3 nem invente o passo 4.
6. **Voltar atrás é barato:** `git log --oneline`, `git revert <commit>` ou
   checkout da tag do último sprint concluído (`s0`, `s1`, …). Nunca force
   reset nem reescreva histórico publicado.
7. **Medido ≠ estimado** (regra 3 de §8): nunca apresentar estimativa como
   resultado; separar como em PROGRESS.md.
8. **Deploy:** `main` publicado no GitHub Pages
   (https://sole87cv-coder.github.io/Rotroscop-Art/ — workflow
   `.github/workflows/pages.yml`); mudanças em `vite.config.ts` (base) e no
   build exigem conferir essa página.
9. **README sempre atualizado (regra do V1su4rt):** toda mudança de estado,
   decisão, regra de método ou resultado de teste entra no README e no
   `PROGRESS.md` **no mesmo dia**, antes de fechar a sessão. Marcar a fase no
   §9 é o ritual de conclusão de cada etapa — nunca ficar para "depois".
10. **O visual atual é a linha de base aprovada:** em 2026-11-29 o V1su4rt
    disse que o efeito de rotoscopia está ótimo e é **o efeito desejado**.
    Aprimorar pode; trocar essa lógica visual, não. Preserve o jeito atual de
    traço/água/grão, as paletas, os padrões dos controles, o Palco e o
    comportamento de **Escuta 0 não mexer na imagem**. Toda mudança de
    aparência é comparada com o build de referência `index-DgCSKQ_1.js`
    (commit `7281855`); se houver dúvida, pergunte antes de mexer.

## 10. Contratos em linguagem comum

- **[CameraState](src/contracts/camera.ts)** — a câmera só anda por trilhos:
  desligada → pedindo permissão → ativa → interrompida/erro. Ir de
  "desligada" direto para "ativa" é impossível (teste garante).
- **[EffectParams](src/contracts/effect.ts)** — os seis controles com faixa e
  padrão (traço 65, cores 8, abstração 55, movimento 35, água 35, sonho 40) +
  paleta + seed fixa.
- **[AudioFrame / ModRoute / AudioScene](src/contracts/audio.ts)** — o que a
  análise devolve por quadro e como qualquer fonte pode modular qualquer
  destino, dentro de limites.
- **[CaptureState](src/contracts/capture.ts)** — gravar tem estados explícitos
  e limite de 60 s; formato escolhido por `isTypeSupported` (MP4 → WebM).
- **[PerfLevel / fórmulas](src/contracts/performance.ts)** — níveis Leve/Médio/
  Alto e as contas de orçamento do plano, testadas.
- **[Settings](src/contracts/settings.ts)** — ajustes salvos têm versão 1;
  dado corrompido ou antigo volta seguro aos padrões.

## 11. Manutenções manuais práticas

### 11.1 Como testar no celular HOJE (guia rápido)

**URL de teste:** https://sole87cv-coder.github.io/Rotroscop-Art/?demo=1&diag=1

- Abra essa URL no Chrome do celular. O `?demo=1` abre o Lienzo (efeito sem
  câmera) e o `&diag=1` mostra uma linha discreta com o estado real do áudio
  (escuta, contexto, fonte, RMS, Hz, tempo por quadro).
- **O que observar no S9/S9.1:** ligue o som (música com grave) e suba Escuta
  para 60–80 na alça Controles. A cada batida forte: uma gota de tinta cai,
  bate no papel e espalha; 2,1 s depois, uma sombra menor recai perto. Grave
  = gota grande e calma; agudo = pequena e nervosa. A poça seca do centro
  para fora e deixa um anel fraco por ~2 s antes de sumir. O halo ao redor
  da poça passa por dois tons antes de voltar ao papel.
- **Contrato Escuta 0:** com Escuta em 0, a imagem deve ficar EXATAMENTE
  igual à aprovada — sem gota, sem sombra, sem halo. Se mudar, é bug.
- **Aceite do S9: ✅ concedido pelo V1su4rt no Realme C67 em 2026-11-30** —
  sprint fechado com a tag `s9`.
- **Estado dos aceites (2026-12-01): S0–S9 ✅, P1 ✅ e proposta 1 ✅** —
  tudo aprovado pelo V1su4rt no aparelho. Pendente apenas de olhada no
  aparelho: a **tela inicial nova** (arte de aquarela + título, cache `v4`)
  e o **ícone Tsuki-Tsuru**. Diga "aprovado" (ou o problema) aqui no chat.

### 11.2 Publicar no Pages (passo a passo)

1. Rode a verificação local completa: `npm run typecheck && npm run lint &&
npm test && npm run build` — tudo tem de passar.
2. `git add -A && git commit -m "..."` e `git push`.
3. O workflow `.github/workflows/pages.yml` publica `dist/` sozinho; aguarde
   ~1 min e confira a URL acima (recarregue forçado para limpar cache).

### 11.3 Manutenção didática (linguagem comum)

- **`src/contracts/`** — as regras do app em TypeScript. É lei: mexer aqui
  exige testes verdes.
- **`src/effect/shaders/`** — a aquarela em si. `wet.frag.glsl` é a camada
  úmida (poças, gota, halo, secagem); `finish.frag.glsl` é o acabamento
  (papel, grão, fibra). Mudança aqui muda o visual aprovado — só com aceite.
- **`src/effect/pipeline.ts`** — a orquestração dos 8 passes + o estado da
  gota (quando nasce, onde cai, qual temperamento).
- **`tests/`** — cada comportamento visível tem um teste. Rodar `npm test`
  antes de qualquer commit.
- **`src/pwa/` + `public/sw.js`** — o "porteiro" do app instalado: decide se
  aparece o botão, registra o service worker e guarda o app para uso offline.
  Mexeu aqui? Teste no preview **e** no aparelho (§11.4).
- **`scripts/`** — ferramentas da máquina, não do app: `make-icons.mjs` desenha
  os ícones e `inject-sw-assets.mjs` avisa ao service worker quais arquivos do
  build guardar. Rodam só quando você manda.
- **`public/icons/`** — o desenho que aparece na tela inicial do celular. Trocar
  o desenho exige `npm run icons` e uma nova olhada no aparelho.
- Regra de ouro: nada por empurrão; um sprint por vez; visual aprovado é
  linha de base.

**Rotina curta de manutenção (copie e cole):**

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:local     # vê o app instalável no laptop (só teste visual)
npm run icons          # só se o desenho do ícone mudou
```

Se deu tudo verde, publique com `git add -A && git commit -m "..."` e
`git push`. O workflow `Rotroscopia_Art` publica o `dist/` sozinho. **Teste no
laptop não é aceite**: aceite é no celular.

**Mudar uma cor:** edite `src/styles/tokens.css` (ex.: `--laranja-tinta`).
Teste: `npm run dev`. Desfazer: `git checkout src/styles/tokens.css`.

**Criar uma paleta nova:** 1) adicione o id em `PALETTE_IDS` e o tipo em
[effect.ts](src/contracts/effect.ts); 2) adicione os hex em
`src/effect/palettes.ts` (tabela do S1). Teste: `npm run test` (a lista de
cenas/ids é verificada). Desfazer: `git checkout src/contracts/effect.ts`.

**Mudar um padrão de controle:** `DEFAULT_EFFECT_PARAMS` em
[src/contracts/effect.ts](src/contracts/effect.ts). O teste de faixa continua
validando.

**Mudar o limite de gravação:** `RECORDING_LIMIT_MS` em
[src/contracts/capture.ts](src/contracts/capture.ts) (ex.: 30_000 = 30 s).

**Mudar níveis de desempenho:** `PERF_LEVELS` em
[src/contracts/performance.ts](src/contracts/performance.ts) — ajuste lado
menor e leituras/px; rode `npm run test` (as fórmulas recalculam).

**Adicionar um controle:** campo em `EffectParams` + faixa em `EFFECT_LIMITS`

- padrão + clamp; depois a UI (S2) e o shader (S1).

### 11.4 Instalar o app no aparelho (P1 — guia didático)

Em linguagem simples: o app deixou de ser só uma página no navegador. Ele
agora tem **ícone próprio, abre em tela cheia e guarda o que já usou para abrir
sem internet**. Isso é um PWA ("app da web instalável").

### ⚠️ Aceites do dispositivo — P1 ✅, proposta 1 ✅; tela nova e ícone aguardam olhada

**Status (2026-12-01):** o **P1 ✅** (tag `p1`) e a **proposta 1 ✅** foram
aprovados pelo V1su4rt no aparelho. O checklist abaixo foi concluído e
registrado. O que ainda espera a olhada dele no Realme C67 é apenas o
**visual novo da tela inicial** (arte de aquarela + título, cache `v4`) e o
**ícone Tsuki-Tsuru com a assinatura S0le** (cache `v3`) — nada disso muda
o efeito aprovado:

- [x] O botão **Instalar app** aparece na tela inicial do Chrome do celular.
- [x] Ao tocar, o app instala (prompt nativo ou pelo menu ⋮, conforme a dica).
- [x] Abrindo pelo ícone, vem em **tela cheia**, sem a barra do navegador.
- [x] Depois de carregar online, abrir com Wi-Fi e dados desligados mostra a
      tela inicial do app (o cache funcionou).
- [x] Ao voltar online e usar o app normalmente, **o efeito continua igual ao
      aprovado** (traço, água, grão, paletas, controles, Palco e Escuta 0).
- [x] No iPhone/iPad (se aplicável): Compartilhar → Adicionar à Tela de Início.

Quando todos passarem, diga **"aprovado"** aqui no chat. Aí sim o README e o
PROGRESS viram ✅, a tag `p1` é criada e o sprint fecha. Se algo falhar, descreva
o que aconteceu em linguagem simples — não precisa saber termo técnico.

**Nunca confundir os dois lugares:**

| Onde                     | O que é                          | Como testar                                                        |
| ------------------------ | -------------------------------- | ------------------------------------------------------------------ |
| **Celular (Realme C67)** | **resultado final**, vale aceite | link do Pages no Chrome; tocar **Instalar app** e abrir pelo ícone |
| **Laptop**               | **só teste visual/bancada**      | `npm run test:local` (build + preview em `localhost:4173`)         |

O que for visto no laptop **nunca** substitui o teste no celular (regra 3).

**Android (Chrome do celular — caminho principal):**

1. Abra https://sole87cv-coder.github.io/Rotroscop-Art/ no Chrome.
2. Toque em **Instalar app** na tela inicial. Se o navegador oferecer a
   pergunta nativa, aceite. Se não oferecer, aparece a dica: menu **⋮ →
   Instalar app / Adicionar à tela inicial**.
3. Abra pelo ícone novo: a tela vem sem a barra do navegador (standalone).
4. Recarregue **uma segunda vez ainda online** — o "porteiro" termina de
   guardar o app nessa janela. Só então desligue Wi-Fi e dados e abra de novo:
   a tela inicial aparece do cache.

**iPhone/iPad (Safari):** o Safari não tem o botão nativo. Toque em
**Compartilhar** (quadrado com seta para cima) → **Adicionar à Tela de Início**.
O app abre em tela cheia como os outros. O cartão de ajuda no app mostra
exatamente esse caminho quando o iPhone é detectado.

**No laptop:** o botão só aparece se o Chrome oferecer o prompt. Sem prompt,
ele fica invisível (regra 2: nada de botão morto) — isso é esperado, não bug.
`npm run dev` **nunca** registra service worker; para testar instalação e
offline no laptop use `npm run test:local`.

**Por baixo, sem termo complicado:** o `manifest.webmanifest` é o "cartão de
identidade" do app (nome, ícone, tela cheia). O `public/sw.js` é o "porteiro":
guarda uma cópia do app no aparelho e serve essa cópia quando a internet cai.
Na primeira instalação ele guarda o shell e os arquivos do build (JS, CSS e
fontes com hash) — a lista é injetada por `scripts/inject-sw-assets.mjs` depois
do `vite build`. Câmera, vídeo e fotos do usuário **nunca** passam por ele.

**Semáforo de manutenção:**

- 🟢 **Pode mexer livremente:** `public/manifest.webmanifest`, `public/icons/`,
  `src/pwa/*`, `src/hooks/useInstallPrompt.ts`,
  `src/components/InstallAction.tsx`, `scripts/inject-sw-assets.mjs`, textos de
  ajuda e estilos do botão.
- 🟡 **Meça e teste antes de dizer que está pronto:** `public/sw.js` (estratégia
  de cache, `ignoreVary` por causa do `Vary: Origin` do preview), qualquer
  arquivo que entra no pré-cache, o botão no Android/iPhone e
  `src/effect/dropAnchor.ts` (âncora da gota — validar no aparelho). Sempre rode
  `npm run typecheck && npm run lint && npm test && npm run build`, depois
  abra o preview e teste offline **e** no aparelho.
- 🔴 **Contrato congelado:** traço/água/grão, paletas, controles, Palco, Escuta
  0 e o visual aprovado em 2026-11-29 (regra 10). P1 não muda nada disso.
  Nenhuma foto, clipe ou áudio do usuário é enviado ou alterado.

**Mudar o cache offline:** a constante `CACHE_VERSION` em `public/sw.js` vale
`rotroscop-art-v4` hoje (subiu com a arte da tela inicial + proposta 1
aprovada). Toda vez que mudar JS/CSS/fonte/ícone/manifest/hero.svg, suba para
`v5`, `v6`… e atualize esta linha. Sem isso o aparelho pode continuar vendo a
versão antiga. Os caches antigos são apagados sozinhos na ativação.

**Regenerar a arte da tela inicial:** `node scripts/make-hero-art.mjs`
(regera `public/hero.svg` — manchas de aquarela estilo Japão antigo, PRNG
determinístico: mesma arte a cada regeneração). Rode só se a composição mudar.

**Regenerar os ícones a partir do logo:** `node scripts/make-icons-from-logo.mjs`
(gera os 4 PNGs a partir de `design/2_Tsuki-Tsuru.png` com a assinatura S0le).
Rode só se o desenho do logo ou da assinatura mudar.

**Regenerar ícones:** `npm run icons` (usa o Chrome/Edge já instalado, sem
baixar nada). Os PNGs ficam versionados em `public/icons/`; rode só se o
desenho do ícone mudar.

**Conferência rápida no laptop:** `npm run test:local`, abrir
`http://localhost:4173/Rotroscop-Art/`, verificar que o manifest responde 200,
que o service worker está ativo e que um recarregamento com a internet
desligada volta à tela inicial. Nada disso é aceite: aceite é no celular.

### 11.5 Proposta 1 — a gota pousa sobre o desenho (✅ aprovada)

> **Aceite (2026-12-01, Realme C67):** "Proposta 1 aprovada e verificada" —
> V1su4rt. A gota pousa sobre o contorno e nada mais mudou. Registro em
> PROGRESS.md; nenhum número de aparelho informado, nenhum inventado.

Analogia do dia a dia: antes a gota caía como chuva em qualquer lugar do papel.
Agora, no instante em que nasce, o app dá uma olhada rápida numa foto minúscula
da cena (32x32, como um selo) e escolhe o ponto onde a cor muda — o risco do
lápis — mais perto do lugar sorteado. A gota continua caindo de cima; só o
pouso agora encontra o desenho.

**O que mudou:** `src/effect/dropAnchor.ts` mede a mudança de claridade entre
vizinhos de cada pontinho do selo e devolve a borda mais forte por perto.
`src/effect/pipeline.ts` troca o ponto sorteado por essa borda, com uma deriva
pequena para não cair sempre no mesmo pixel. A leitura acontece **uma vez por
gota** (e outra pela sombra), nunca a cada quadro; não há `readPixels` na GPU.
Se a câmera ainda não tiver imagem, a gota cai no ponto antigo — sem erro e sem
tela preta.

**O que NÃO mudou:** o formato da gota (queda, dedos, maré e secagem), as cores,
o traço, o grão, os controles, o Palco, a Escuta 0 e o som. A única diferença é
**onde** a gota pousa. Com Escuta 0 ou Água 0 a nova leitura nem acontece.

**Como conferir no celular (resultado final):**

1. Abra a URL de teste com som ligado e Água > 0; provoque batidas fortes.
2. Veja se as gotas pousam sobre as bordas do rosto/objeto, em vez de caírem no
   fundo liso.
3. Desligue a Escuta: nenhuma gota nova, imagem igual à aprovada.
4. Refaça o checklist do P1 na §11.4 — o cache agora é o `v2`.

Medido no laptop: typecheck ✅, lint ✅, **150/150 testes** (7 novos), build ✅,
`dist/sw.js` com `v2`. **Nada disso é aceite**; a validação final é no Realme
C67. Se a gota ficar colada demais na borda ou o app engasgar, me diga: a deriva
e o raio de procura (0,28 da tela) são os dois ajustes.

## 12. Problemas comuns

| Sintoma                                      | Causa provável                                                   | Solução                                                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm install` falha no OneDrive              | sincronização travando arquivos                                  | pausar o OneDrive ou marcar a pasta "sempre manter neste dispositivo"                                                  |
| `npm run dev` não abre no celular            | firewall ou sem HTTPS                                            | usar o túnel da seção 3; permitir o Node no firewall                                                                   |
| Câmera não liga no celular                   | página sem HTTPS                                                 | HTTPS é obrigatório fora de localhost                                                                                  |
| Troca frontal/traseira falha no Android      | o aparelho não permite duas lentes abertas ao mesmo tempo        | o app libera a lente atual e tenta novamente; se falhar, feche outros apps que usam a câmera e toque em trocar de novo |
| `tsc` reclama de `undefined` em array        | `noUncheckedIndexedAccess` ativo                                 | tratar o caso (é o objetivo: pegar bugs reais)                                                                         |
| Fonte parece estranha                        | arquivo ausente em `public/fonts`                                | refazer o download (seção 6) ou ver fallback geométrico                                                                |
| Foto/clipe "não salva" no celular            | Chrome do Android bloqueia salvamento disparado fora de um toque | após gravar/fotar, **toque no chip do arquivo** na barra de ações — ele abre Compartilhar/Downloads com o gesto válido |
| Botão **Instalar app** não aparece no laptop | é desktop sem prompt nativo (ou é o dev server)                  | esperado: no laptop é só teste visual; use `npm run test:local` e um perfil Android no navegador                       |
| App não abre com a internet desligada        | cache desatualizado ou build sem a injeção do `sw.js`            | suba `CACHE_VERSION` (§11.4), rode `npm run build` e teste no preview; depois no celular                               |
| `manifest.webmanifest` dá 404 no dev         | link com `%BASE_URL%` duplicava o caminho                        | use `/manifest.webmanifest` (o Vite aplica o base uma vez) — já corrigido no `index.html`                              |

## 13. Atualizar dependências com segurança

1. `npm outdated` — veja o que mudou.
2. Atualize UMA dependência, rode `npm run typecheck && npm run test && npm run build`.
3. Passou? `git commit`. Não passou? `git checkout package.json package-lock.json && npm install`.
4. Voltar versão inteira: `git log --oneline` → `git checkout <tag>` (ex.: `s0`)
   ou `git revert <commit>`.

**Glossário:** _rotoscopia_ — animação traçada sobre frames reais; _FBO_ —
buffer de quadro fora da tela; _ping-pong_ — alternar entre dois buffers;
_OKLab_ — espaço de cor perceptual; _RMS_ — energia média do som;
_veladura_ — camada de tinta transparente; _histerese_ — não voltar ao nível
anterior no primeiro bom quadro.
