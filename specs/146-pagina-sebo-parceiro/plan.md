# Plano: Página Pública de Sebo Parceiro (Etapa A + Etapa B)

Branch: `develop` (planejamento; execução em `feature/146-pagina-sebo-parceiro`) | Data: 2026-12-02 | Especificação: [spec.md](spec.md)

## Objetivo e arquitetura

Entregar a experiência prometida aos sebos parceiros em Piripiri em **duas ondas incrementais** para destravar a operação imediata com a parceira piloto (`@milenabookss`) sem quebrar a arquitetura MVVM de 7 camadas nem as garantias de segurança da Spec 143 ([ADR 0119](../../docs/adr/0119-endurecimento-seguranca-rls-lgpd.md)).

- **Decisão arquitetural vinculada:** [ADR 0125 — Página pública de sebo parceiro e cota diferenciada no catálogo](../../docs/adr/0125-pagina-sebo-parceiro.md).
- **Etapa A (Destravamento imediato — 1 dia):** abrir `/perfil/[userId]` na Web para visitantes sem login e ajustar os botões de ação autenticada em `PublicProfile` para encaminhar visitantes ao login. Permite enviar um link funcional de vitrine já após cadastrar o primeiro lote de até 15 livros.
- **Etapa B (Vitrine dedicada de Sebo Parceiro):** adicionar campos opcionais de sebo em `v2_profiles` (protegidos contra auto-promoção), rota amigável `/sebo/[slug]` com Open Graph para WhatsApp, consulta dedicada ao acervo do dono com busca/filtros em `OwnerListings`, e exceção na cota diária (100 anúncios/24h para sebos verificados).

## Contexto técnico

- **Stack:** Expo 58, React Native, TypeScript 6, Expo Router (`output: "static"`), Supabase (Postgres + RLS), Cloudflare Pages + Pages Functions (`functions/`), Jest + PGlite (`npm run test:sql`), Chrome CDP (`npm run test:e2e`).
- **O que já existe e será reaproveitado:**
  - `supabase/migrations/202610230001_leitura_anonima_perfis_e_avaliacoes.sql` já concede `SELECT` para `anon` em `v2_profiles` e `v2_ratings`.
  - `src/app/livro/[id].tsx` já adota o padrão `if (Platform.OS === "web") return ...` fora de `<RequireAuth>`.
  - `src/model/validators/instagramValidator.ts` já valida `@milenabookss` corretamente.
  - `src/infra/datasources/supabaseBookDataSource.ts` já possui `listByOwner(ownerId)`.
  - `functions/livro/[id].ts` e `src/model/formatters/openGraphFormatter.ts` fornecem o padrão de cards Open Graph para WhatsApp.

## Conformidade com a constituição

- Fronteiras MVVM estritas (`src/di/container.ts` como único ponto de ligação com `src/infra/`, zero imports proibidos validados por `npm run check:architecture`).
- Todo conteúdo, rotas, mensagens e documentação em português.
- Tema claro editorial exclusivo (`src/view/tokens.ts`, ADR 0114), alvos de toque ≥ 48 dp, acessibilidade WCAG AA e sanitização de texto (`sanitizeTextInput`).
- Sem alteração de dados ou push remoto sem validação completa (`npm run validate` + `npm run test:e2e:build`).

## Arquivos e sequência

### Etapa A — Liberação pública imediata na Web
1. **`src/app/perfil/[userId].tsx`**: remover obrigatoriedade de `<RequireAuth>` quando `Platform.OS === "web"` (espelhando `src/app/livro/[id].tsx` e preservando `<RequireAuth>` no nativo), passando `onRequireSignIn` para encaminhar ao `/entrar?returnTo=/perfil/<userId>`.
2. **`src/view/listings/publicProfile.tsx`**: adicionar `onRequireSignIn?: () => void`; quando `!auth.user?.id && onRequireSignIn`, encaminhar cliques em *"Conversar"* e *"Denunciar ou bloquear"* para `onRequireSignIn` (preservando `chat.start()` quando `onRequireSignIn` não for fornecido para manter compatibilidade com testes existentes).
3. **`src/usecase/publicProfileUseCases.ts` + `src/infra/datasources/supabaseProfileDataSource.ts`**: na leitura de terceiros ou visitante `anon`, usar `findById` antes de tentar `ensure` (evitando `upsert` indevido em `v2_profiles` por `anon`, que falharia RLS para UUID inexistente).
4. **`tests/components/` e `tests/components-mocked/`**: cobrir `PerfilPublico` na Web/nativo (`appRoutes.test.tsx`) e `PublicProfile` sem sessão com `onRequireSignIn`.

### Etapa B — Vitrine `/sebo/[slug]`, busca no acervo, RPC de contagem e cota de sebo
5. **Banco e RLS (`supabase/migrations/202612020001_sebo_parceiro.sql`)**:
   - Adicionar a `v2_profiles`: `account_type text not null default 'reader' check (account_type in ('reader', 'sebo'))`, `verified_partner boolean not null default false`, `store_slug text`, `store_bio text` (≤ 280), `store_address text` (≤ 140), `store_hours text` (≤ 100).
   - Índice parcial único em `lower(store_slug) where store_slug is not null`, constraint de formato `^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$` e bloqueio de slugs reservados (`admin`, `api`, `auth`, `perfil`, `sebo`, `livro`, `pesquisa`, `entrar`).
   - Trigger `BEFORE INSERT OR UPDATE` protegendo `account_type`, `verified_partner` e `store_slug` contra alteração por `anon`/`authenticated` (somente `service_role`/SQL administrativo pode aprovar um sebo), permitindo que o próprio sebo já verificado edite `store_bio`, `store_address` e `store_hours`.
   - RPC `public.count_completed_negotiations(target_user_id uuid) returns integer` (`SECURITY DEFINER`, `set search_path = ''`, `grant execute to anon, authenticated`) eliminando o N+1 de `v2_book_requests` (1 query por livro do sebo) e exibindo contagem real para visitantes sem expor linhas privadas.
   - Atualizar `v2_enforce_rate_limit()` para `v2_books`: limite `100` anúncios/24h quando `account_type = 'sebo' and verified_partner = true`, mantendo `15` e a mensagem exata para os demais usuários.
   - Atualizar `scripts/verificar-migracoes.mjs` (PGlite) validando proteção de colunas, leitura anônima, RPC de contagem e cotas 15 vs. 100.
6. **Domínio e LGPD (`src/model/`)**:
   - Atualizar `src/model/entities/publicProfile.ts`, `src/model/datasources/iProfileDataSource.ts` e `src/model/entities/userExportData.ts` (se aplicável à exportação LGPD em `supabaseUserDataExportDataSource.ts`).
   - Criar validador/normalizador de `storeSlug` e sanitização dos campos comerciais em `src/model/validators/`.
   - Estender `src/model/formatters/openGraphFormatter.ts` com `buildSeboOpenGraph(...)`.
7. **Infraestrutura e Casos de Uso (`src/usecase/`, `src/infra/`, `src/di/container.ts`)**:
   - Adicionar `findBySlug(slug)` e `countCompletedNegotiations(userId)` opcionais em `IProfileDataSource`, mantendo fallback legado em `PublicProfileUseCases` para não quebrar testes unitários em memória.
   - Adicionar `getPublicProfileBySlug(slug)` em `IPublicProfileUseCases` e listagem pública por dono (`listPublicByOwner(ownerId)` filtrando `status === "available"`) em `BookUseCases` + suporte em `CachedBookDataSource` / `MemoryBookDataSource` / `SupabaseBookDataSource`.
   - Registrar `makeOwnerListingsViewModel` e fábrica por `slug` em `src/di/container.ts`.
8. **ViewModels, Views, Título e SEO (`src/viewmodel/`, `src/view/`, `src/app/`)**:
   - Criar `useOwnerListingsViewModel(ownerId, bookUseCases)` carregando diretamente os livros públicos do anunciante (sem depender do recorte da Home) e integrando busca textual + filtros (`Todos`, `Venda`, `Troca`, `Doação`, `Boxes`).
   - Atualizar `src/view/listings/ownerListings.tsx` (reutilizando `SearchField` / `Chip` / `BookCover`) e atualizar `tests/components/ownerListingsView.test.tsx`.
   - Atualizar `src/view/listings/publicProfile.tsx` para exibir selo **Sebo Parceiro**, bio, endereço/ponto de entrega, horário, botão de compartilhamento no WhatsApp e chamada `updateWebSocialMeta(...)` via `src/view/webMeta.ts`.
   - Criar rota `src/app/sebo/[slug].tsx`, adicionar `[/^\/sebo\/[^/]+$/, "Sebo parceiro"]` em `src/view/pageTitle.ts` e regra `/sebo/* /sebo/[slug] 200` em `public/_redirects` (exigida por `npm run check:build-config`).
9. **Cloudflare Pages Function (`functions/sebo/[slug].ts`)**:
   - Consultar `v2_profiles` por `store_slug` via REST (`anon`/publishable key) e injetar metadados Open Graph específicos do sebo para prévias de WhatsApp.

## Plano de batalha em campo (Operação com Sebos — Piloto `@milenabookss`)

1. **Dia 0 (Hoje):** responder a Milena tirando o atrito de cadastro; pedir nome de exibição, endereço/ponto de referência, horário de funcionamento e fotos de capa/ISBN + preço de 10 a 15 livros iniciais.
2. **Dia 1 (Etapa A + Subida do 1º lote):** criar a conta dela (ou orientar o primeiro acesso), vincular `@milenabookss`, cadastrar até 15 livros usando o leitor de ISBN do IpêBook + fotos reais e validar a Etapa A no Cloudflare Pages (`https://ipebook.app/perfil/<id>`).
3. **Dia 2–3 (Etapa B + Vitrine definitiva):** aplicar a migração `sebo_parceiro`, ativar `store_slug = 'milenabookss'`, subir o restante do acervo (agora sem a trava de 15/dia) e entregar o link curto `https://ipebook.app/sebo/milenabookss` com prévia no WhatsApp para ela colocar na bio do Instagram.
4. **Acompanhamento (Semana 1):** acompanhar acessos à página, mensagens iniciadas via IpêBook e negociações concluídas; usar o caso real da Milena Books para abordar os próximos sebos e livrarias usadas de Piripiri com prova pronta rodando.

## Validação

- `npm run typecheck` e `npm run lint`
- `npm run check:architecture`, `npm run check:design-system`, `npm run check:numbering`, `npm run check:build-config`, `npm run check:docs`
- `npm run test:sql` (PGlite com todas as migrações + testes de segurança do sebo)
- `npm run test:coverage` (Jest mantendo cobertura ≥ 80% e testes de ViewModel/View)
- `npm run test:e2e:build` (Chrome CDP web incluindo acesso deslogado à vitrine, busca interna no sebo e clique de visitante em *"Conversar"*)
- Smoke test após deploy no Cloudflare Pages em `https://ipebook.app/sebo/milenabookss` e conferência do card no WhatsApp.

## Riscos e complexidade

- **Complexidade extra justificada:** rota `/sebo/[slug]` + `functions/sebo/[slug].ts` são necessárias porque URL com UUID (`/perfil/a91f...`) prejudica confiança e compartilhamento na bio do Instagram de um comércio local.
- **Dependência externa:** publicação do Cloudflare Pages (`ipebook.app`) e aplicação da migração no Supabase remoto precisam rodar antes de divulgar o link definitivo à parceira.
