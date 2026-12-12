/**
 * IpêBook — Service Worker PWA (Spec 041, ADR 0035).
 * Fornece App Shell offline, Stale-While-Revalidate para assets e Network-First para catálogo de livros.
 */

const STATIC_CACHE_NAME = "ipebook-static-v2";
const DYNAMIC_CACHE_NAME = "ipebook-dynamic-v2";
const CATALOG_CACHE_NAME = "ipebook-catalog-v2";
const CATALOG_CACHE_MAX_AGE_MS = 60 * 60 * 1000;

const APP_SHELL_URLS = [
  "/",
  "/manifest.json",
  "/icone-192.png",
  "/icone-512.png",
  "/favicon.ico",
  "/bem-vindo",
  "/pesquisa",
  "/termos",
  "/ajuda",
];

const ACTIVE_CACHES = [STATIC_CACHE_NAME, DYNAMIC_CACHE_NAME, CATALOG_CACHE_NAME];

self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("IpêBook", {
    body: "Há um novo aviso na sua Central de notificações.",
    icon: "/icone-192.png",
    tag: "ipebook-avisos",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL("/notificacoes", self.location.origin).href));
});

// Instalação: Pré-cache do App Shell e ativação imediata
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE_NAME)
      .then(async (cache) => {
        const results = await Promise.allSettled(APP_SHELL_URLS.map((url) => cache.add(url)));
        const failedUrls = APP_SHELL_URLS.filter((_, index) => results[index].status === "rejected");
        if (failedUrls.length) console.warn("[IpêBook SW] Recursos não armazenados no pré-cache:", failedUrls);
      })
      .then(() => self.skipWaiting())
  );
});

// Ativação: Limpeza atômica de versões legadas de cache e controle imediato de clientes
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Resposta HTML amigável para offline quando nem o App Shell estiver em cache
function createOfflineHtmlResponse() {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>IpêBook — Modo Offline</title>
    <style>
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background-color: #F6F1E8;
        color: #1F2937;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        padding: 24px;
        box-sizing: border-box;
      }
      .card {
        background: #FFFFFF;
        border-radius: 16px;
        padding: 32px 24px;
        max-width: 420px;
        text-align: center;
        box-shadow: 0 4px 12px rgba(0,0,0,0.08);
      }
      h1 { color: #2B6334; font-size: 22px; margin-bottom: 12px; }
      p { font-size: 15px; line-height: 1.5; color: #4B5563; margin-bottom: 24px; }
      button {
        background: #2B6334;
        color: #FFFFFF;
        border: none;
        padding: 12px 24px;
        border-radius: 9999px;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>IpêBook · Piripiri e Batalha</h1>
      <p>Você está desconectado da internet. Seus dados e livros salvos serão recarregados assim que a conexão for reestabelecida.</p>
      <button onclick="window.location.reload()">Tentar novamente</button>
    </div>
  </body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Ipebook-Offline": "true",
    },
  });
}

// Resposta JSON amigável para catálogo de livros quando desconectado
function createOfflineCatalogResponse() {
  const payload = JSON.stringify({
    data: [],
    offline: true,
    message: "Você está sem conexão com a internet e não há dados em cache para esta consulta de livros.",
  });
  return new Response(payload, {
    status: 503,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Ipebook-Offline": "true",
    },
  });
}

const EXTERNAL_UNTRACKED_HOSTS = ["covers.openlibrary.org", "archive.org", "books.google.com"];

function isStaticAsset(url, selfHostname) {
  const hostname = url.hostname;
  if (hostname === "fonts.googleapis.com" || hostname === "fonts.gstatic.com") return true;
  if (selfHostname && hostname !== selfHostname) return false;
  if (
    EXTERNAL_UNTRACKED_HOSTS.includes(hostname) ||
    hostname.endsWith(".archive.org") ||
    hostname.endsWith(".googleusercontent.com") ||
    hostname.endsWith(".supabase.co")
  ) {
    return false;
  }
  const pathname = url.pathname;
  if (pathname.startsWith("/_expo/static/")) return true;
  if (pathname.startsWith("/assets/")) return true;
  return /\.(?:js|css|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot)$/i.test(pathname);
}

function isCatalogRequest(url, authorization, apiKey) {
  return (
    apiKey?.startsWith("sb_publishable_") === true &&
    (!authorization || authorization === `Bearer ${apiKey}`) &&
    url.protocol === "https:" &&
    url.hostname.endsWith(".supabase.co") &&
    url.pathname === "/rest/v1/v2_books" &&
    url.searchParams.getAll("status").includes("neq.draft") &&
    /^[a-z_,]+$/.test(url.searchParams.get("select") ?? "") &&
    !url.searchParams.has("owner_id") &&
    !url.searchParams.has("id")
  );
}

// Interceptação de requisições
self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Interceptar apenas requisições GET
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Ignorar protocolos não suportados (ex: chrome-extension, data, blob)
  if (!url.protocol.startsWith("http")) {
    return;
  }

  // Rotas de autenticação Supabase transitam sem cache para preservar segurança de credenciais
  if (
    url.pathname.includes("/auth/v1/") ||
    /^\/(?:auth\/callback|redefinir-senha)(?:\.html|\/)?$/.test(url.pathname)
  ) {
    return;
  }

  const acceptHeader = request.headers ? request.headers.get("accept") : "";
  const isNavigate = request.mode === "navigate" || (acceptHeader && acceptHeader.includes("text/html"));

  // 1. Navegação SPA: tenta a rede, depois o cache da página ou da raiz.
  if (isNavigate) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(DYNAMIC_CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const appShell = await caches.match("/");
          if (appShell) return appShell;
          return createOfflineHtmlResponse();
        })
    );
    return;
  }

  // 2. Requisições ao Catálogo de Livros Supabase: Estratégia Network-First com fallback de cache
  if (request.cache !== "no-store" && isCatalogRequest(url, request.headers.get("authorization"), request.headers.get("apikey"))) {
    event.respondWith(
      fetch(request)
        .then(async (networkResponse) => {
          if (networkResponse.status === 200) {
            try {
              const cache = await caches.open(CATALOG_CACHE_NAME);
              const headers = new Headers(networkResponse.headers);
              headers.set("X-Ipebook-Cached-At", String(Date.now()));
              const stampedResponse = new Response(networkResponse.clone().body, {
                status: networkResponse.status,
                statusText: networkResponse.statusText,
                headers,
              });
              await cache.put(request, stampedResponse);
            } catch {
              // A resposta da rede continua disponível se o cache estiver indisponível.
            }
          }
          return networkResponse;
        })
        .catch(async () => {
          try {
            const cache = await caches.open(CATALOG_CACHE_NAME);
            const cached = await cache.match(request);
            const cachedAt = Number(cached?.headers.get("X-Ipebook-Cached-At"));
            if (cached && Number.isFinite(cachedAt) && cachedAt > 0 && Date.now() - cachedAt <= CATALOG_CACHE_MAX_AGE_MS) {
              return cached;
            }
            if (cached) await cache.delete(request);
            return createOfflineCatalogResponse();
          } catch {
            return createOfflineCatalogResponse();
          }
        })
    );
    return;
  }

  // 3. Assets estáticos do próprio domínio e fontes Google: Estratégia Stale-While-Revalidate
  const selfHostname = self.location ? self.location.hostname : undefined;
  if (isStaticAsset(url, selfHostname)) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(DYNAMIC_CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(() => null);

        // Retorna imediatamente do cache (se existir), enquanto revalida em segundo plano
        return cachedResponse || fetchPromise.then((res) => res || caches.match(request));
      })
    );
  }
});
