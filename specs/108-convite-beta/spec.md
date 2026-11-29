# Especificação 108 — Página de convite para o beta na Play Store

Status: implementada e testada localmente; migração aplicada no Supabase remoto; conferência em produção pendente.

## Objetivo
Chamar leitores de Piripiri para testar o app Android antes do lançamento, juntando os Gmails num
só lugar para depois colocá-los na lista de testadores do Play Console.

## Escopo
- Página pública `/beta` no site (sem login): o que é o IpêBook, como funciona o teste, link da
  Play Store e formulário com nome (opcional) e Gmail.
- Os e-mails ficam na tabela `v2_beta_testers` do Supabase, gravados só pela função
  `v2_register_beta_tester` (SECURITY DEFINER). Ninguém lê pela API; o dono consulta no painel do
  Supabase ou pelo SQL abaixo.
- Fora do escopo: adicionar os e-mails no Play Console automaticamente (a API pública não permite
  editar listas de testadores) e enviar e-mail de confirmação.

## Site no modo beta com link direto da Play Store
- Na web, `WEB_BETA_ONLY` volta ativo (`Platform.OS === "web" && process.env.EXPO_PUBLIC_WEB_FULL !== "1"`): a página inicial `/bem-vindo` apresenta o IpêBook com o convite para o teste (`"Quero testar"` / `"Quero testar o app"`, levando a `/beta`) **e** o link direto para o aplicativo já publicado na loja (`"Play Store"` / `"Ver na Play Store"`, abrindo `PLAY_STORE_URL`); as demais telas internas do app redirecionam para `/bem-vindo` (e `src/app/(tabs)/index.tsx` evita renderizar o catálogo durante o redirecionamento).
- Continuam abertas pelo endereço: `/bem-vindo`, `/sobre`, `/beta`, `/ajuda`, `/termos`, `/excluir-conta` e `/auth/callback` (a Play Store exige o link de exclusão de conta; quando sem sessão na web, `/excluir-conta` mostra instrução direta de solicitação por e-mail sem levar para `/entrar`). O app Android/iOS não muda, e `EXPO_PUBLIC_WEB_FULL=1` permanece disponível para a suíte E2E web completa em `dist-e2e/`.
- Em `/beta`, a introdução destaca que o app já está na Google Play Store em fase beta, explica com clareza **por que o Gmail da Play Store é solicitado** e o **prazo de liberação** (adição pela equipe na lista de testadores em até 24 horas, sem prometer liberação imediata ao entrar no grupo), oferecendo acesso direto (`"Abrir na Play Store"`) e botão no topo desktop (`"Play Store"`), mantendo o formulário direto de nome opcional e Gmail (sem botão de login OAuth na Web beta), guia visual em 4 etapas e inscrição em `v2_beta_testers`.

## Regras
- **RN-01** E-mail obrigatório, com formato válido, até 254 caracteres; guardado em minúsculas e sem
  espaços. Precisa ser uma Conta Google (a página pede Gmail; outros domínios são aceitos porque
  podem ser contas Google).
- **RN-02** Nome opcional, sanitizado, até 80 caracteres.
- **RN-03** Inscrever o mesmo e-mail de novo não é erro: a pessoa vê a mesma confirmação.
- **RN-04** Anônimos não leem, alteram nem apagam a tabela; só chamam a função.
- **RN-05** Contra spam, no máximo 300 inscrições novas por hora no total (código `IBLIM`).

## Links
- Play Store: `https://play.google.com/store/apps/details?id=com.ipebook.app&hl=pt-BR`
- Convite do teste fechado: `https://play.google.com/apps/testing/com.ipebook.app?hl=pt-BR`
- Grupo do Google dos testadores: `https://groups.google.com/g/ipebook-testadores?hl=pt-BR`

## Formulário de Gmail, grupo de testadores e Play Store
- O cartão de inscrição foca diretamente no formulário com **nome (opcional)** e **Gmail da Play Store** (sem login OAuth com Google na página beta), gravando na tabela `v2_beta_testers` via `v2_register_beta_tester`.
- A confirmação informa que o e-mail foi registrado na lista de testadores (com liberação pela equipe em até 24 horas) e orienta ir direto para a loja sem precisar entrar no grupo de testadores, exibindo os botões **"Abrir teste na Play Store"** (`TESTING_OPT_IN_URL`) e **"Ver o IpêBook na Play Store"** (`PLAY_STORE_URL`).
- No desktop, a coluna esquerda apresenta o título, o bloco **"Por que pedimos seu Gmail e quando libera?"** (com 3 passos numerados) e o guia visual expansível **"Precisa de ajuda para instalar?"** logo acima dos 3 cartões da comunidade, garantindo visibilidade imediata sem rolagem; no celular, o formulário de Gmail aparece logo após o título e o texto inicial antes dos blocos informativos.
- O formulário oferece navegação por teclado (`next`/`done` com envio ao confirmar), limpeza do erro ao editar os campos e dica automática caso o endereço digitado não seja `@gmail.com`.
- A barra superior conta com link/botão "Início" para voltar à página inicial (`/`) e logotipo clicável.
- O layout web ocupa a largura total da tela com margens de `64px`, evitando que o conteúdo fique espremido no centro.

## Exportar os e-mails para o Play Console
```sql
select string_agg(email, ',' order by created_at) from public.v2_beta_testers where invited_at is null;
update public.v2_beta_testers set invited_at = now() where invited_at is null;
```
Cole a lista em *Teste fechado → Testadores → lista de e-mails*.

## Critérios de aceite e verificação
| # | Critério | Verificação |
|---|---|---|
| CA1 | Valida e normaliza e-mail e nome (RN-01, RN-02) | `tests/unit/betaSignupUseCases.test.ts` |
| CA2 | Inscrição repetida confirma sem erro (RN-03) | `tests/unit/betaSignupUseCases.test.ts` e `npm run test:sql` |
| CA3 | Anônimo não lê nem altera a tabela; função grava (RN-04) | `npm run test:sql` |
| CA4 | Limite global por hora (RN-05) | `npm run test:sql` |
| CA5 | Tela mostra link da loja, envia, exibe erro e sucesso | `tests/components/betaInviteScreen.test.tsx` |
| CA6 | Rota `/beta` gerada no build web | `npm run build:web` |
| CA8 | Passos de instalação abrem grupo, convite e loja; aviso de espera | `tests/components/betaInviteScreen.test.tsx` |
| CA7 | Site sem entrar/criar conta e com redirecionamento | `tests/unit/webBetaMode.test.ts`, `tests/components/welcomeWide.test.tsx` |
| CA9 | Login com Google registra testador e exibe link da loja | `tests/components/betaInviteScreen.test.tsx` |
| CA10 | Navegação para home e passos guiados para liberação da Play Store | `tests/components/betaInviteScreen.test.tsx` |
