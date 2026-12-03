# Especificação: Página Pública de Sebo Parceiro (Vitrine Compartilhável)

Branch: `develop` (planejamento; implementação em `feature/146-pagina-sebo-parceiro`) | Data: 2026-12-02 | Status: rascunho

## Objetivo e escopo

Permitir que sebos locais parceiros em Piripiri, PI — a começar pela parceira piloto **Milena Books (`@milenabookss`)** — tenham uma página pública própria, compartilhável por link direto (ex.: `https://ipebook.app/sebo/milenabookss`), para exibir identidade do sebo e todo o seu acervo disponível para compra, troca e doação, sem exigir cadastro prévio de quem só quer consultar os livros.

### Por que estamos fazendo isso
1. **Para o sebo parceiro:** elimina o catálogo disperso em fotos e mensagens antigas no WhatsApp/Instagram, entregando um link único com busca por título/autor, preço visível e abertura direta de negociação.
2. **Para o IpêBook (problema da página vazia):** cada sebo parceiro traz acervo físico real de Piripiri logo no lançamento e passa a divulgar o próprio link `ipebook.app/sebo/...` na bio do Instagram e para clientes no WhatsApp, gerando tráfego orgânico qualificado.
3. **Para leitores da cidade:** consolida livros de leitores comuns e de sebos locais em um só lugar, mantendo o encontro seguro em Piripiri ou retirada combinada.

### O que fica fora do escopo inicial
- Carrinho de compras com múltiplas peças, pagamento online/Pix dentro do app, cálculo de frete para fora de Piripiri ou controle fiscal/NF-e.
- Importação automática por planilha CSV/XML (o primeiro lote usa o cadastro existente com scanner de ISBN e ampliação controlada da cota diária; importação em massa pode vir depois se houver demanda real).
- Autoatendimento público de criação de sebo sem verificação (a marcação de sebo parceiro e a cota ampliada ficam restritas a contas verificadas no banco para evitar abuso anti-spam).

## Histórias e cenários de aceite

### US1 — Acesso público sem login na Web ao perfil e acervo (Etapa A, P1)
Como visitante que recebeu um link de sebo ou perfil no WhatsApp/Instagram, quero abrir a página na Web sem precisar criar conta antes para ver os livros disponíveis e só fazer login quando decidir negociar.
- Dado um visitante deslogado na Web (`Platform.OS === "web"`) acessando `/perfil/[userId]` ou `/sebo/[slug]`, quando a página carregar, então exibe cabeçalho do sebo/anunciante, badge `@instagram` (se válido), avaliações públicas e a lista de anúncios ativos sem redirecionar para `/entrar`.
- Dado um visitante deslogado na página pública, quando clicar em *"Conversar"* ou *"Denunciar ou bloquear"*, então o app encaminha para `/entrar` (com retorno previsto após login) sem exibir erro silencioso.

### US2 — Identidade e URL amigável de Sebo Parceiro (Etapa B, P1)
Como sebo parceiro em Piripiri, quero uma URL limpa (`/sebo/milenabookss`) com selo **Sebo Parceiro**, descrição curta, bairro/ponto de referência, horário de atendimento e prévia rica (Open Graph) ao colar o link no WhatsApp.
- Dado um perfil configurado com `account_type = 'sebo'`, `verified_partner = true` e `store_slug = 'milenabookss'`, quando qualquer pessoa acessar `/sebo/milenabookss`, então vê a identidade do sebo com selo verificado, endereço/referência, horário e link para o Instagram.
- Dado um link `https://ipebook.app/sebo/milenabookss` compartilhado no WhatsApp, quando o crawler solicitar a URL, então a Cloudflare Pages Function injeta `og:title`, `og:description` e `og:image` específicos do sebo.
- Dado um `slug` inexistente ou de conta comum sem `store_slug`, quando acessado em `/sebo/[slug]`, então exibe estado claro de sebo não encontrado com atalho para o catálogo geral.

### US3 — Busca e filtro dentro do acervo do sebo (Etapa B, P1)
Como leitor olhando a vitrine de um sebo, quero buscar por título ou autor e filtrar por modalidade (*Venda*, *Troca*, *Doação*, *Boxes*) dentro do acervo desse sebo para encontrar o livro rapidamente sem depender da busca global.
- Dado um sebo com múltiplos anúncios, quando `OwnerListings` carregar via consulta direta por dono (`listByOwner`) filtrando apenas anúncios públicos (`status !== 'draft' && status !== 'paused' && status !== 'delivered'`), então todos os livros disponíveis do sebo aparecem mesmo que haja centenas de outros anúncios no catálogo geral da cidade.
- Dado o usuário na vitrine do sebo, quando digitar termo na busca interna ou selecionar um chip de modalidade, então a grade filtra imediatamente por título/autor e modalidade, exibindo estado vazio orientativo se nada corresponder.

### US4 — Cota diária compatível com estoque de sebo (Etapa B, P1)
Como equipe de onboarding ou sebo parceiro cadastrado, preciso publicar um lote inicial de livros no mesmo dia sem ser bloqueado pelo limite de 15 anúncios/24h aplicado a contas pessoais.
- Dado uma conta comum (`account_type = 'reader'`), quando tentar criar o 16º anúncio em 24h, então o banco continua bloqueando com erro `IBLIM` (preservando proteção anti-abuso da Spec 103/143).
- Dado uma conta verificada de sebo (`account_type = 'sebo' AND verified_partner = true`), quando publicar mais de 15 livros no mesmo dia até o novo teto de parceiro (ex.: 100/24h), então a trigger permite o cadastro normalmente.

## Requisitos
- **FR-001:** Liberar `/perfil/[userId]` na Web para visitantes deslogados (`Platform.OS === "web"`), espelhando `/livro/[id]`, e redirecionar cliques em ações autenticadas para `/entrar`.
- **FR-002:** Criar rota `/sebo/[slug]` com regra de rewrite em `public/_redirects` (`/sebo/* /sebo/[slug] 200`) antes do fallback `/* /+not-found 404` e prévia Open Graph em `functions/sebo/[slug].ts`.
- **FR-003:** Estender `PublicProfile` e `v2_profiles` com campos opcionais e sanitizados de sebo (`accountType`, `verifiedPartner`, `storeSlug`, `storeBio`, `storeAddress`, `storeHours`), validando `storeSlug` no padrão `^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$`.
- **FR-004:** Migrar `OwnerListings` de filtro sobre `makeHomeViewModel()` para carregamento dedicado por `ownerId` (`IBookDataSource.listByOwner` / `BookUseCases`), com busca textual e filtros por modalidade.
- **FR-005:** Ajustar `v2_check_rate_limit()` no Supabase para diferenciar contas comuns (15 anúncios/24h) de sebos parceiros verificados (100 anúncios/24h), impedindo auto-promoção via RLS/trigger (somente serviço/admin pode marcar `verified_partner = true` e `account_type = 'sebo'`).
- **FR-006:** Manter 100% da interface em português, acessível (alvos ≥ 48 dp, foco visível, contraste WCAG AA no tema claro editorial) e em conformidade com a LGPD (exibição apenas de dados comerciais voluntários do sebo, nunca telefone/e-mail privado).

## Critérios de sucesso
- **SC-001:** Visitante anônimo abre `/perfil/<id>` (Etapa A) e `/sebo/milenabookss` (Etapa B) na Web via Chrome CDP sem redirecionamento para login e visualiza todos os livros disponíveis do sebo.
- **SC-002:** Busca e filtros internos de `OwnerListings` passam em testes de componente e ViewModel cobrindo acervo cheio, filtro sem resultados e clique para detalhe do livro.
- **SC-003:** Migração SQL aprovada no PGlite (`npm run test:sql`) provando: (a) leitura pública por `anon` dos campos do sebo; (b) usuário comum bloqueado ao tentar alterar `verified_partner`/`account_type`; (c) usuário comum ainda limitado a 15 livros/24h e sebo verificado podendo cadastrar > 15 livros/24h.
- **SC-004:** `npm run validate` e `npm run test:e2e:build` passam sem falhas e sem regressões na arquitetura MVVM (`npm run check:architecture`).

## Casos de erro e suposições
- **Risco de escalada de privilégio (RLS):** se o próprio usuário pudesse atualizar `verified_partner` ou `account_type = 'sebo'` em `v2_profiles`, qualquer conta burlaria o limite de 15 anúncios/dia. **Mitigação:** trigger `BEFORE INSERT OR UPDATE` ou coluna protegida impedindo alteração desses campos por `authenticated`/`anon` (alterável apenas via `service_role` / SQL administrativo).
- **Exposição acidental de rascunhos ou pausados:** `SupabaseBookDataSource.listByOwner` atualmente retorna todos os status do dono quando usado na Estante privada; na vitrine pública do sebo, a consulta/caso de uso público DEVE filtrar `status === "available"` (ou `!== "draft" && !== "paused" && !== "delivered"`), além de respeitar o RLS de `v2_books` para terceiros.
- **Deploy desatualizado:** `docs/estado.md` registra que a publicação Web no Cloudflare Pages precisa estar sincronizada com `develop` para que links enviados ao sebo funcionem em `https://ipebook.app`.
