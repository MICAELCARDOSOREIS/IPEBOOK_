# ADR 0125 — Página pública de sebo parceiro e cota diferenciada no catálogo

- **Data:** 2026-12-02
- **Status:** Proposto
- **Relacionados:** [Spec 146](../../specs/146-pagina-sebo-parceiro/spec.md), [Plano 146](../../specs/146-pagina-sebo-parceiro/plan.md), [ADR 0038](0038-perfil-publico-leitura-anonima.md), [ADR 0119](0119-endurecimento-seguranca-rls-lgpd.md)

## Contexto

O IpêBook já permite leitura anônima de `v2_profiles` e `v2_ratings` no Supabase (`202610230001_leitura_anonima_perfis_e_avaliacoes.sql`) e acesso público na Web para anúncios individuais (`/livro/[id]`), mas a rota de perfil (`src/app/perfil/[userId].tsx`) ainda bloqueia visitantes com `<RequireAuth>` e expõe apenas uma URL com UUID, sem busca interna nos livros da pessoa. Além disso, a proteção anti-abuso (`v2_check_rate_limit` na Spec 143 / ADR 0119) limita cada conta a 15 anúncios por 24 horas, e `OwnerListings` hoje filtra apenas os livros carregados na Home.

Com a entrada de sebos locais parceiros em Piripiri (iniciando pela parceira piloto `@milenabookss`), surgiu a necessidade real de entregar uma página própria e compartilhável para o acervo de cada sebo, mantendo o controle contra spam e sem duplicar a arquitetura do app.

## Decisão

1. **Reaproveitar o núcleo de `PublicProfile` e `v2_profiles`** em vez de criar uma tabela separada de lojas: adicionar campos opcionais e sanitizados de sebo (`account_type`, `verified_partner`, `store_slug`, `store_bio`, `store_address`, `store_hours`), preservando o fluxo único de anúncio, pedido, chat e pontos de encontro.
2. **Liberar acesso público na Web em duas etapas:** primeiro abrir `/perfil/[userId]` para visitantes na Web (Etapa A), e em seguida entregar `/sebo/[slug]` com card Open Graph para WhatsApp e busca/filtro em `OwnerListings` alimentada por consulta direta por dono (`listByOwner` filtrando anúncios disponíveis) (Etapa B).
3. **Proteger a promoção a sebo no banco e diferenciar cota diária:** manter 15 anúncios/24h para contas comuns e liberar até 100 anúncios/24h apenas quando `account_type = 'sebo' and verified_partner = true`, bloqueando via trigger/RLS que usuários comuns alterem esses dois atributos.

## Alternativas consideradas

- **Criar plataforma/painel separado só para sebos:** rejeitada por duplicar autenticação, catálogo, moderação, busca e rotas de negociação com alto custo de manutenção.
- **Remover o limite diário de 15 anúncios para todos os usuários:** rejeitada porque enfraqueceria a defesa contra spam implementada na Spec 143 / ADR 0119.
- **Usar somente `/perfil/[userId]` sem slug nem busca interna:** insuficiente no médio prazo para sebos que divulgam o link na bio do Instagram e têm dezenas de títulos.

## Consequências

- **Positivas:** reaproveita 100% da infraestrutura de anúncios, ISBN, chat e avaliação já testada; permite entrega rápida (Etapa A) seguida de vitrine completa (Etapa B); resolve o problema de acervo inicial em Piripiri sem abrir brechas de segurança.
- **Negativas / Trade-offs:** exige gestão manual (via SQL/admin) para aprovar `verified_partner = true` no início; adiciona 1 rota estática/dinâmica em `src/app/sebo/[slug].tsx`, regra em `public/_redirects` e uma Pages Function em `functions/sebo/[slug].ts`.
