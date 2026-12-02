# Tarefas: Página Pública de Sebo Parceiro

Entrada: `specs/146-pagina-sebo-parceiro/spec.md` e `specs/146-pagina-sebo-parceiro/plan.md`.

## Etapa A — Acesso público imediato na Web (MVP de parceria)
- [x] T001 Liberar `src/app/perfil/[userId].tsx` para visitantes na Web (`Platform.OS === "web"`), encaminhando ações autenticadas para `/entrar?returnTo=...` quando não houver sessão.
- [x] T002 Ajustar `src/view/listings/publicProfile.tsx` (`onRequireSignIn`) e `src/usecase/publicProfileUseCases.ts` (`findById` antes de `ensure`) para leitura segura por visitante `anon` sem tentar `upsert` na tabela `v2_profiles`.
- [x] T003 Cobrir com testes em `tests/components/appRoutes.test.tsx` e `tests/components-mocked/publicProfileView.test.tsx` a visualização anônima e o redirecionamento ao tocar em *"Conversar"* / *"Denunciar ou bloquear"*.

## Etapa B — Vitrine `/sebo/[slug]`, busca no acervo e cota de sebo
- [x] T004 Criar migração `supabase/migrations/202612020001_sebo_parceiro.sql` com campos de sebo em `v2_profiles`, proteção contra auto-promoção, RPC `count_completed_negotiations` (fim do N+1) e cota diária de 100 anúncios/24h para sebos verificados.
- [x] T005 Adicionar testes SQL em PGlite (`scripts/verificar-migracoes.mjs`) validando leitura `anon`, RPC de contagem, bloqueio de alteração de `account_type`/`verified_partner`/`store_slug` por usuários comuns e cotas de 15 vs. 100 anúncios/dia.
- [x] T006 Estender entidades, validadores e formatador Open Graph em `src/model/` (`publicProfile.ts`, `iProfileDataSource.ts`, `userExportData.ts`, validador de `storeSlug`, `openGraphFormatter.ts`).
- [x] T007 Implementar consulta por `slug`, contagem via RPC e listagem pública por dono (`status === "available"`) em `src/usecase/`, `src/infra/` (memória + Supabase + cache + exportação LGPD) e `src/di/container.ts`, com testes unitários.
- [x] T008 Criar `useOwnerListingsViewModel` e atualizar `OwnerListings` (`src/view/listings/ownerListings.tsx`) para carregar diretamente os livros públicos do anunciante com busca por título/autor e filtros por modalidade.
- [x] T009 Criar rotas `src/app/sebo/[slug].tsx` e `src/app/sebos.tsx`, atualizar `src/view/pageTitle.ts`, `public/_redirects`, `PublicProfile` (selo Sebo Parceiro, endereço/referência, horário, WhatsApp e `updateWebSocialMeta`), `CatalogBookCard`/`SearchBookCard` (selo "Sebo"), suporte regional a Batalha, PI e `functions/sebo/[slug].ts`.

## Validação e revisão
- [x] T010 Executar `npm run validate` e `npm run test:e2e:build` cobrindo acesso deslogado e busca na página do sebo.
- [ ] T011 Atualizar `docs/estado.md` e validar implantação no Cloudflare Pages + Supabase remoto antes de enviar o link final ao sebo piloto (`@milenabookss`). *(Observação: `docs/estado.md`, `README.md` e migração `202612020001_sebo_parceiro.sql` no Supabase remoto já verificados; falta publicação Web no Cloudflare Pages.)*

## Dependências
- `T001`–`T003` são independentes da migração SQL e podem ir ao ar primeiro (Etapa A).
- `T004`–`T009` devem seguir a ordem banco → modelo → uso/infra → interface/rota → Cloudflare Function.
- Não marcar nenhuma tarefa como concluída antes da implementação e verificação real.
