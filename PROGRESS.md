# PROGRESS.md — Rotroscop-Art

Registro para que outra sessão continue sem depender da memória da conversa.

## Estado atual

- **Fase:** aprovada (2026-11-29) — **Sprint S0 concluído**, aguardando
  aprovação para S1
- **Data da última atualização:** 2026-11-29

## Feito no S0

- Scaffold Vite (create-vite v9) mesclado à estrutura já existente;
  `package.json` próprio com scripts dev/build/preview/typecheck/lint/format/test
- **React fixado em 18.3.1** (template trazia 19; stack aprovada diz 18)
- Dependências instaladas: vite 8.4.0, typescript 7.0.2, vitest 5.1.2,
  @testing-library/react 16.3.3, jest-dom 8.0.0, jsdom 31.0.1, oxlint 1.95.0,
  prettier 3.10.1 (versões reais conferidas por `npm ls`)
- `tsconfig.app.json` com `strict` + `noUncheckedIndexedAccess` (o template
  v9 não trazia `strict`; a spec exige)
- Contratos completos em `src/contracts/` (câmera, efeito, áudio, captura,
  desempenho, configurações) com validadores puros
- `tests/contracts.test.ts`: 20 testes de cálculos, estados e configurações
- Identidade: `src/styles/tokens.css` (cores exatas do prompt), fontes Syne e
  Inter variáveis hospedadas em `public/fonts/` + licenças OFL
- Shell S0 (`App.tsx`) com wordmark Syne ExtraBold e tagline oficial
- `.vscode/` completo (extensions, settings, tasks, launch), `.prettierrc`,
  `.gitattributes` (LF), README S0 com as 12 seções

## Verificado nesta sessão (resultados reais)

- `npm run typecheck` → sem erros
- `npm run lint` → 0 avisos, 0 erros (12 arquivos, 116 regras)
- `npm run test` → 20/20 passaram (882 ms)
- `npm run build` → ok: JS 141,23 kB (gzip 46,08 kB), CSS 3,26 kB
- Nada de desempenho/câmera foi medido ainda (é o S1)

## Decisões registradas

- Perguntas sobre dependências e paletas foram puladas na aprovação →
  adotadas as propostas do PLANO.md; paletas serão revisadas visualmente no S2
- Lint via **oxlint** (padrão do template create-vite v9) em vez de ESLint —
  mesma finalidade, zero dependências extras; reverter é fácil se o usuário pedir
- HTTPS no celular documentado via túnel (`npx cloudflared`/`ngrok`), sem
  dependência nova; `@vitejs/plugin-basic-ssl` fica como opção a aprovar
- Migração de Settings entre versões fica para depois (por ora: versão
  diferente → padrões, com teste cobrindo)

## Pendências / próximos passos

1. Usuário aprova o S0 (aceite: "roda do zero seguindo só o README")
2. **S1**: câmera (getUserMedia + estados do contrato), pipeline WebGL2 com
   os 8 passes em `src/effect/shaders/`, calibração por medição, modo
   adaptativo, fallbacks; aceites: efeito ao vivo, erros tratados,
   determinismo com entrada fixa, medição por nível, comparação Água/Tempo
3. Teste no celular real marca como "não testado" até o usuário confirmar

## Como voltar

- `git log --oneline` → `git revert <commit>`; tag deste sprint: `s0`
