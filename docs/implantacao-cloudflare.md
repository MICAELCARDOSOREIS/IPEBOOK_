# Roteiro de Implantação Web — Cloudflare Pages

Este documento estabelece o procedimento operacional de build, configuração, publicação e reversão do Ipebook Web no **Cloudflare Pages**, alinhado ao ADR 0020.

---

## 1. Arquitetura da Entrega Web

O Ipebook Web é compilado como uma aplicação web estática com hidratação client-side via **Expo Router** (`output: "static"` no `app.json`).

- **Comando de build:** `npm run build:web` (exporta via Expo e prepara os arquivos em `dist/`).
- **Diretório de saída:** `dist/`.
- **Roteamento SPA e rotas dinâmicas:** Regras em `public/_redirects` (copiadas automaticamente para `dist/_redirects`) direcionam rotas com parâmetros como `/livro/*`, `/editar-anuncio/*`, `/denunciar/*`, `/negociacao/*`, `/alertas/:id` e `/alertas/:id/editar` para os respectivos stubs `[id].html` com código HTTP `200` (rewrite), permitindo que o Expo Router no navegador extraia os parâmetros e monte a tela. A rota de edição de alerta vem antes da rota de gerenciamento para preservar a correspondência mais específica.
- **Cabeçalhos de Segurança:** Configurados em `public/_headers` (copiados para `dist/_headers`), cobrindo CSP, proteção contra clickjacking (`X-Frame-Options: DENY`), sniffing de MIME (`X-Content-Type-Options: nosniff`) e cache imutável de longo prazo para bundles em `_expo/static/*`.

---

## 2. Configuração no Painel do Cloudflare Pages

### 2.1 Conexão do Repositório Git
1. No dashboard da Cloudflare, acesse **Workers & Pages** > **Create application** > **Pages** > **Connect to Git**.
2. Selecione o repositório `IPEBOOK_` (ou a organização correspondente).
3. Selecione o branch de produção/homologação desejado (ex.: `develop` para homologação ou `main` para release estável).

### 2.2 Parâmetros de Build
Defina os campos exatos de compilação:
- **Project name:** `ipebook` (ou `ipebook-beta`)
- **Framework preset:** `None`
- **Build command:** `npm run build:web`
- **Build output directory:** `dist`
- **Root directory:** `/`

### 2.3 Variáveis de Ambiente (Environment Variables)
Em **Settings** > **Environment variables**, configure as seguintes chaves para os ambientes de **Production** e **Preview**:

| Variável | Valor Recomendado / Descrição |
|---|---|
| `NODE_VERSION` | `24`, mesma versão principal da CI |
| `EXPO_PUBLIC_BACKEND` | `supabase` |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://xiuuiggpccpgrwkzeloc.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave publicável `sb_publishable_...` do projeto Supabase |
| `EXPO_PUBLIC_AUTH_REDIRECT_URL` | `https://ipebook.app/redefinir-senha` (retorno da recuperação de senha; entra no bundle durante o build) |
| `APPLE_TEAM_ID` | Identificador público de 10 caracteres da equipe Apple Developer. Em produção, gera `/.well-known/apple-app-site-association` para os links de recuperação originados no app iOS. |
| `EXPO_PUBLIC_WEB_PUSH_VAPID_KEY` | Chave pública opcional de Web Push. Habilite após preparar a migração e a função de envio no Supabase. |
| `EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY` | Chave pública opcional da API Google Books para evitar limite de cota anônima (`429`) na busca de ISBN. |

Verifique que `https://ipebook.app/.well-known/apple-app-site-association` responde com HTTP 200, JSON e sem redirecionamento. O arquivo associa somente `/redefinir-senha?origem=ios` ao app. Inclua essa URL entre os retornos permitidos no Supabase Auth. Solicitações feitas no Safari continuam usando a URL sem o marcador, no mesmo navegador que iniciou o fluxo PKCE.

Para Web Push, aplique a migração `web_push_iphone` num ambiente de homologação, configure `WEB_PUSH_VAPID_PUBLIC_KEY` e `WEB_PUSH_VAPID_PRIVATE_KEY` como segredos da Edge Function `enviar-push` e implante a revisão da função. A variável pública do Pages recebe apenas a mesma chave pública. No iPhone, abra o IpêBook pela Tela de Início, ative avisos na central e verifique o recebimento com o app fechado. Confira também a remoção da inscrição ao desativar avisos ou sair da conta.

### 2.4 Configuração de Domínio Próprio (Custom Domain `ipebook.app`)
Para vincular o domínio próprio ao projeto no Cloudflare Pages:
1. No painel da Cloudflare, acesse **Workers & Pages** > projeto `ipebook` > aba **Custom domains**.
2. Clique em **Set up a custom domain**.
3. Digite `ipebook.app` e clique em **Continue**.
4. Se o domínio já estiver sob a mesma conta da Cloudflare, o registro DNS CNAME/apex e o certificado SSL/TLS Universal são provisionados e validados automaticamente.
5. (Opcional recomendado) Repita o processo para `www.ipebook.app` para garantir o redirecionamento ou cobertura do subdomínio www.
6. O redirecionamento canônico de `ipebook.pages.dev` é feito por **Bulk Redirects** (ADR 0064), pois o `_redirects` do Pages não aceita origem com domínio. Em **Entrega e desempenho** > **Redirecionamentos em massa**:
   - Lista `ipebook_canonico`: origem `ipebook.pages.dev`, destino `https://ipebook.app`, status `301`, com *Preservar string de consulta*, *Correspondência de subcaminho* e *Preservar sufixo do caminho* marcados (sem *Incluir subdomínios*, para manter as pré-visualizações).
   - Regra `ipebook dominio canonico` habilitada e associada à lista.
   - Verificação: `curl -sI https://ipebook.pages.dev/termos` deve responder `301` com `location: https://ipebook.app/termos`.

---

## 3. Configuração no Supabase Auth

Para que o fluxo de autenticação por e-mail/magic link, OAuth Google e redefinição de senha funcione no domínio oficial:
1. Acesse o painel do Supabase do projeto `xiuuiggpccpgrwkzeloc`.
2. Vá em **Authentication** > **URL Configuration**.
3. Em **Site URL**, configure a URL principal: `https://ipebook.app`.
4. Em **Redirect URLs**, adicione:
   - `https://ipebook.app/**`
   - `https://www.ipebook.app/**`
   - `https://ipebook.pages.dev/**` (preservado como fallback)
   - `https://*.ipebook.pages.dev/**` (para suportar branches de preview da Cloudflare)

---

## 4. Checklist de Verificação Pós-Deploy (Smoke Tests)

Após a conclusão da implantação pela Cloudflare:
1. **Página Inicial:** Acessar `https://ipebook.app` e conferir o carregamento da vitrine de livros de Piripiri, PI.
2. **Redirecionamento Canônico:** Acessar `https://ipebook.pages.dev` e verificar se há redirecionamento HTTP 301 automático para `https://ipebook.app`.
3. **Rotas Estáticas:** Navegar para `/pesquisa`, `/termos`, `/ajuda` e `/entrar`, conferindo ausência de erros no console do navegador.
4. **Rotas Dinâmicas (F5 direto):** Acessar diretamente uma URL de anúncio (ex.: `https://ipebook.app/livro/fbb7e0a4-378d-4e9e-a61f-13589c381c8c`) e atualizar a página. O navegador deve exibir os detalhes do livro sem retornar erro 404 da CDN.
5. **Tratamento de 404:** Acessar `https://ipebook.app/rota-inexistente-12345` e conferir a apresentação da tela de recurso não encontrado (`+not-found.html`) com status 404.
6. **Autenticação:** Testar login ou cadastro com credenciais válidas e verificar persistência de sessão e permissões RLS.
7. **Rotas dinâmicas novas:** além de `/livro/<id>`, abrir direto `/conversa/<id>`, `/perfil/<id>` e `/denunciar-pessoa/<id>` (F5). Todas dependem de uma regra em `public/_redirects`; `npm run check:build-config` (também na CI) reprova a integração se alguma rota dinâmica de `src/app` ficar sem regra.
8. **Câmera e APIs de livros:** conferir que o leitor de ISBN pede permissão de câmera (`Permissions-Policy: camera=(self)`), compila o leitor WebAssembly (`'wasm-unsafe-eval'` e `fastly.jsdelivr.net`) e que a busca por ISBN e capas externas não são bloqueadas pela CSP (`brasilapi.com.br`, `api.crossref.org`, `openlibrary.org`, `www.googleapis.com`, `covers.openlibrary.org`, `archive.org`, `*.archive.org` e `books.google.com` estão liberados em `public/_headers`).
9. **Cabeçalhos HTTP e Open Graph:** Inspecionar resposta com `curl -I https://ipebook.app` para validar `X-Content-Type-Options`, `X-Frame-Options` e `Content-Security-Policy`, e testar um crawler em `/livro/<id>` para validar os cards Open Graph gerados por `functions/livro/[id].ts`.

---

## 5. Procedimento de Rollback / Reversão

Se qualquer problema for detectado no deployment ativo:
1. No dashboard da Cloudflare, acesse **Workers & Pages** > projeto `ipebook` > **Deployments**.
2. Localize o deployment estável anterior na lista de histórico.
3. Clique nas reticências (`...`) do deployment anterior e selecione **Rollback to this deployment**.
4. A Cloudflare Pages redireciona o tráfego instantaneamente para o bundle anterior sem necessidade de recompilação.
