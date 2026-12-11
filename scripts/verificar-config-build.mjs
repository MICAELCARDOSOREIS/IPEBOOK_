#!/usr/bin/env node
// Verificação de prontidão da configuração nativa e de release do Ipebook (CA da Spec 074).
// Falha com código 1 quando qualquer invariante de build estiver quebrado, para que o
// `npm run validate` e a CI impeçam a integração. Não inicia o servidor do Expo.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getPrebuildConfigAsync } from "@expo/prebuild-config";
import configPlugins from "expo/config-plugins";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const falhas = [];

/** Registra um achado: passa em silêncio, falha com mensagem objetiva. */
function conferir(descricao, ok, detalhe) {
  if (ok) {
    console.log(`\x1b[32m✔\x1b[0m ${descricao}`);
  } else {
    falhas.push(`${descricao} — ${detalhe}`);
    console.log(`\x1b[31m✖\x1b[0m ${descricao} — ${detalhe}`);
  }
}

function lerJson(caminho) {
  return JSON.parse(readFileSync(join(raiz, caminho), "utf-8"));
}

/** Largura e altura de um PNG lidas do cabeçalho IHDR (bytes 16-23), sem dependência externa. */
function dimensoesPng(caminho) {
  const buffer = readFileSync(join(raiz, caminho));
  if (buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  return { largura: buffer.readUInt32BE(16), altura: buffer.readUInt32BE(20) };
}

const app = lerJson("app.json").expo;
const manifest = lerJson("public/manifest.json");
const eas = lerJson("eas.json");

const platforms = ["android"];
const { exp } = await getPrebuildConfigAsync(raiz, { platforms });
const { _internal } = await configPlugins.compileModsAsync(exp, { projectRoot: raiz, platforms, introspect: true });
const configNativa = _internal.modResults;
const appAndroid = configNativa.android.manifest.manifest.application[0];
const mainActivity = appAndroid.activity.find((activity) => activity.$["android:name"] === ".MainActivity");
const atividadesMlKitSemOrientacao = [
  "com.google.mlkit.vision.codescanner.internal.GmsBarcodeScanningDelegateActivity",
  "com.google.mlkit.vision.documentscanner.internal.GmsDocumentScanningDelegateActivity",
].every((nome) =>
  appAndroid.activity.some(
    ({ $ }) =>
      $["android:name"] === nome &&
      !$["android:screenOrientation"] &&
      String($["tools:remove"] ?? "")
        .split(",")
        .map((item) => item.trim())
        .includes("android:screenOrientation"),
  ),
);
conferir(
  "Atividade principal e atividades delegadas do ML Kit sem orientação fixa no Android",
  (!app.orientation || app.orientation === "default") && mainActivity &&
    !mainActivity.$["android:screenOrientation"] &&
    [appAndroid, mainActivity].every(({ $ }) =>
      $["android:resizeableActivity"] !== "false" && !$["android:minAspectRatio"] && !$["android:maxAspectRatio"],
    ) &&
    atividadesMlKitSemOrientacao,
  "o manifesto gerado deve permitir rotação, tela dividida e redimensionamento, inclusive removendo a trava das atividades do ML Kit.",
);
const atributosDeJanelaLegados = new Set([
  "android:statusBarColor",
  "android:navigationBarColor",
  "android:windowLayoutInDisplayCutoutMode",
  "android:windowOptOutEdgeToEdgeEnforcement",
]);
conferir(
  "Tema Android sem atributos legados de barras e janela",
  configNativa.android.styles.resources.style.every(({ item }) =>
    !item?.some(({ $ }) => atributosDeJanelaLegados.has($.name))),
  "os estilos gerados pelo Expo ainda declaram atributos legados de ponta a ponta.",
);
const estiloSistemaAndroid = configNativa.android.strings?.resources?.string?.find(
  ({ $ }) => $.name === "expo_system_ui_user_interface_style",
)?._;
const corFundoJanelaAndroid = configNativa.android.colors?.resources?.color?.find(
  ({ $ }) => $.name === "activityBackground",
)?._;
conferir(
  "Tema claro exclusivo travado no prebuild Android (ADR 0114 / expo-system-ui)",
  app.userInterfaceStyle === "light" &&
    estiloSistemaAndroid === "light" &&
    corFundoJanelaAndroid?.toUpperCase() === "#FCFAF5",
  `esperado expo_system_ui_user_interface_style="light" e activityBackground="#FCFAF5" (obtido: style="${estiloSistemaAndroid ?? "ausente"}", bg="${corFundoJanelaAndroid ?? "ausente"}"). Verifique se expo-system-ui está instalado.`,
);
const corSplashAndroid = configNativa.android.colors?.resources?.color?.find(
  ({ $ }) => $.name === "splashscreen_background",
)?._;
const estiloSplashAndroid = configNativa.android.styles?.resources?.style?.find(
  ({ $ }) => $.name === "Theme.App.SplashScreen",
);
const temIconeSplashAndroid12 = Boolean(
  estiloSplashAndroid?.item?.some(
    ({ $, _ }) => $.name === "windowSplashScreenAnimatedIcon" && _ === "@drawable/splashscreen_logo",
  ),
);
const temFundoSplashAndroid12 = Boolean(
  estiloSplashAndroid?.item?.some(
    ({ $, _ }) => $.name === "windowSplashScreenBackground" && _ === "@color/splashscreen_background",
  ),
);
conferir(
  "Splash nativa Android 12+ configurada com a marca do app (expo-splash-screen)",
  corSplashAndroid?.toUpperCase() === "#FCFAF5" &&
    temIconeSplashAndroid12 &&
    temFundoSplashAndroid12,
  `esperado splashscreen_background="#FCFAF5" e Theme.App.SplashScreen com windowSplashScreenAnimatedIcon/Background (obtido: bg="${corSplashAndroid ?? "ausente"}", icon=${temIconeSplashAndroid12}, bgItem=${temFundoSplashAndroid12}).`,
);

console.log("\x1b[36m▶ Publicação Web (rotas dinâmicas e cabeçalhos)\x1b[0m");
/** Rotas de `src/app` com segmento dinâmico (`livro/[id].tsx`, `negociacao/[id]/entrega.tsx`). */
function rotasDinamicas(dir = join(raiz, "src/app"), prefixo = "") {
  const achadas = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    if (entrada.isDirectory()) {
      achadas.push(...rotasDinamicas(join(dir, entrada.name), `${prefixo}/${entrada.name}`));
    } else if (entrada.name.endsWith(".tsx") && /\[[A-Za-z]+\]/.test(`${prefixo}/${entrada.name}`)) {
      achadas.push(`${prefixo}/${entrada.name.replace(/\.tsx$/, "")}`);
    }
  }
  return achadas;
}
const redirects = readFileSync(join(raiz, "public/_redirects"), "utf-8");
for (const rota of rotasDinamicas()) {
  conferir(
    `Redirecionamento 200 para a rota dinâmica ${rota}`,
    redirects.split("\n").some((linha) => linha.trim().endsWith(`${rota} 200`)),
    `public/_redirects não tem regra "<prefixo>/* ${rota} 200"; abrir esse link direto na web daria 404.`,
  );
}
const cabecalhos = readFileSync(join(raiz, "public/_headers"), "utf-8");
for (const origem of ["covers.openlibrary.org", "archive.org", "*.archive.org", "books.google.com"]) {
  conferir(
    `CSP libera as capas de ${origem} (ISBN e galeria de fotos)`,
    new RegExp(`img-src[^;]*https://${origem.replace(/[.*]/g, "\\$&")}`).test(cabecalhos),
    `public/_headers não inclui https://${origem} em img-src; a capa vinda do ISBN seria bloqueada e a galeria ficaria preta na web (a Open Library redireciona para archive.org).`,
  );
}
conferir(
  "CSP libera a consulta de ISBN na BrasilAPI (connect-src)",
  /connect-src[^;]*https:\/\/brasilapi\.com\.br/.test(cabecalhos),
  "public/_headers não inclui https://brasilapi.com.br em connect-src; na web o ISBN perderia a sinopse e as edições nacionais.",
);
conferir(
  "CSP libera a consulta de ISBN na Crossref (connect-src)",
  /connect-src[^;]*https:\/\/api\.crossref\.org/.test(cabecalhos),
  "public/_headers não inclui https://api.crossref.org em connect-src; na web o ISBN perderia a consulta acadêmica da Crossref.",
);
conferir(
  "CSP libera WebAssembly e binário ZXing do leitor de código de barras na Web",
  /script-src[^;]*'wasm-unsafe-eval'/.test(cabecalhos) &&
    /connect-src[^;]*https:\/\/fastly\.jsdelivr\.net/.test(cabecalhos),
  "public/_headers precisa de 'wasm-unsafe-eval' em script-src e https://fastly.jsdelivr.net em connect-src para o leitor de código de barras (expo-camera/barcode-detector) funcionar em navegadores sem BarcodeDetector nativo.",
);
conferir(
  "Permissions-Policy libera a câmera do próprio site (leitor de ISBN)",
  /Permissions-Policy:[^\n]*camera=\(self\)/.test(cabecalhos),
  'public/_headers bloqueia a câmera (camera=()); o leitor de código de barras não funcionaria na web.',
);

console.log("\x1b[36m▶ Identidade do aplicativo (pré-requisito de qualquer build nativo)\x1b[0m");
conferir(
  "android.package definido",
  typeof app.android?.package === "string" && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(app.android.package),
  `android.package está "${app.android?.package}" — precisa ser um identificador de domínio invertido (ex.: com.ipebook.app).`,
);
conferir(
  "android.versionCode é inteiro positivo",
  Number.isInteger(app.android?.versionCode) && app.android.versionCode >= 1,
  `versionCode = ${app.android?.versionCode} — a Play Store exige inteiro ≥ 1 e crescente.`,
);
conferir(
  "ios.bundleIdentifier igual ao package Android",
  !app.ios?.bundleIdentifier || app.ios.bundleIdentifier === app.android?.package,
  `iOS usa "${app.ios?.bundleIdentifier}" e Android usa "${app.android?.package}" — identidades divergentes confundem a loja e o suporte.`,
);
conferir(
  "expo.version presente e no formato x.y.z",
  /^\d+\.\d+\.\d+$/.test(String(app.version)),
  `version = ${app.version}.`,
);
conferir(
  "scheme definido para link profundo (ipebook://)",
  typeof app.scheme === "string" && app.scheme.length > 0,
  "sem `scheme` o link de redefinição de senha não abre o app no Android.",
);

console.log("\n\x1b[36m▶ Cores da marca consistentes entre app.json e o manifesto PWA\x1b[0m");
conferir(
  "web.themeColor == manifest.theme_color",
  app.web?.themeColor === manifest.theme_color,
  `app.json traz "${app.web?.themeColor}" e public/manifest.json traz "${manifest.theme_color}" — a barra do navegador sairia numa cor que não é a da marca.`,
);
conferir(
  "web.backgroundColor == manifest.background_color",
  app.web?.backgroundColor === manifest.background_color,
  `app.json traz "${app.web?.backgroundColor}" e public/manifest.json traz "${manifest.background_color}".`,
);

console.log("\n\x1b[36m▶ Config plugins nativos exigidos pelas bibliotecas em uso\x1b[0m");
const plugins = (app.plugins ?? []).map((p) => (Array.isArray(p) ? p[0] : p));
for (const necessario of ["expo-camera", "expo-notifications", "expo-splash-screen"]) {
  conferir(
    `plugin ${necessario} registrado`,
    plugins.includes(necessario),
    `${necessario} é usado em runtime; sem o plugin o \`expo prebuild\` não gera permissões nem recursos nativos e a funcionalidade quebra no app instalado.`,
  );
}
const pluginSplash = (app.plugins ?? []).find((p) => (Array.isArray(p) ? p[0] : p) === "expo-splash-screen");
conferir(
  "expo-splash-screen configurado com assets/splash-icon.png e fundo #FCFAF5",
  Array.isArray(pluginSplash) &&
    pluginSplash[1]?.image === "./assets/splash-icon.png" &&
    String(pluginSplash[1]?.backgroundColor ?? "").toUpperCase() === "#FCFAF5",
  "sem o plugin expo-splash-screen apontando para ./assets/splash-icon.png e #FCFAF5, o prebuild Android 12+ deixa o placeholder quadriculado padrão do Expo.",
);
const pluginCamera = (app.plugins ?? []).find((p) => (Array.isArray(p) ? p[0] : p) === "expo-camera");
conferir(
  "expo-camera sem permissão de áudio e com justificativa em português",
  Array.isArray(pluginCamera) &&
    pluginCamera[1]?.recordAudioAndroid === false &&
    typeof pluginCamera[1]?.cameraPermission === "string",
  "o leitor de ISBN não grava áudio: a permissão deve ser mínima, e a frase de justificativa é exigência da Play Store.",
);
const permissoesBloqueadas = new Set(app.android?.blockedPermissions ?? []);
conferir(
  "Permissões Android desnecessárias bloqueadas (SYSTEM_ALERT_WINDOW e WRITE_EXTERNAL_STORAGE)",
  permissoesBloqueadas.has("android.permission.SYSTEM_ALERT_WINDOW") &&
    permissoesBloqueadas.has("android.permission.WRITE_EXTERNAL_STORAGE"),
  "declare android.blockedPermissions para impedir que SYSTEM_ALERT_WINDOW e WRITE_EXTERNAL_STORAGE vazem para o AAB de produção.",
);
conferir(
  "iOS infoPlist não declara permissão de localização sem uso",
  !app.ios?.infoPlist?.NSLocationWhenInUseUsageDescription,
  "o app não usa localização/GPS; declarar NSLocationWhenInUseUsageDescription sem uso pode gerar rejeição na App Store.",
);
const pluginsSentry = plugins.filter((nome) => nome === "@sentry/react-native" || nome === "@sentry/react-native/expo");
conferir(
  "Sem plugin nativo do Sentry (Spec 145 / ADR 0124)",
  pluginsSentry.length === 0,
  `o plugin do Sentry foi removido na Spec 145 (encontrados ${pluginsSentry.length}).`,
);

console.log("\n\x1b[36m▶ Assets nativos presentes e com tamanho mínimo de loja\x1b[0m");
const assetsEsperados = [
  ["icon", app.icon, 512],
  ["android.adaptiveIcon.foregroundImage", app.android?.adaptiveIcon?.foregroundImage, 432],
  ["assets/android-icon-monochrome.png", app.android?.adaptiveIcon?.monochromeImage, 432],
  ["splash.image", app.splash?.image, 512],
];
for (const [rotulo, caminho, minimo] of assetsEsperados) {
  if (!caminho) {
    conferir(rotulo, false, "não declarado no app.json.");
    continue;
  }
  const arquivo = caminho.startsWith("./") ? caminho.slice(2) : caminho;
  if (!existsSync(join(raiz, arquivo))) {
    conferir(rotulo, false, `arquivo ${arquivo} não existe.`);
    continue;
  }
  const dim = dimensoesPng(arquivo);
  conferir(
    `${rotulo} (${arquivo}) com no mínimo ${minimo}px`,
    dim !== null && dim.largura >= minimo && dim.altura >= minimo,
    dim ? `${dim.largura}x${dim.altura}px` : "não é um PNG legível.",
  );
}

console.log("\n\x1b[36m▶ Perfis de build (eas.json)\x1b[0m");
for (const perfil of ["development", "preview", "production"]) {
  const config = eas.build?.[perfil];
  conferir(
    `perfil "${perfil}" existe`,
    Boolean(config),
    "o eas.json precisa dos três perfis para separar Expo Go, teste interno e loja.",
  );
  conferir(
    `perfil "${perfil}" aponta para o backend Supabase`,
    config?.env?.EXPO_PUBLIC_BACKEND === "supabase",
    `EXPO_PUBLIC_BACKEND = ${config?.env?.EXPO_PUBLIC_BACKEND ?? "ausente"} — sem "supabase" o container de DI usa memória e os dados somem ao fechar o app.`,
  );
}
conferir(
  "perfil production gera app-bundle (.aab)",
  eas.build?.production?.android?.buildType === "app-bundle",
  "a Play Store não aceita APK para apps novos; produção deve gerar .aab.",
);
conferir(
  "perfil production incrementa versão automaticamente",
  eas.build?.production?.autoIncrement === true,
  "sem autoIncrement dois envios seguidos reusam o mesmo versionCode e a loja recusa.",
);

console.log("\n\x1b[36m▶ Segredos fora do repositório\x1b[0m");
const envExemplo = readFileSync(join(raiz, ".env.example"), "utf-8");
conferir(
  ".env.example documenta EXPO_PUBLIC_BACKEND",
  envExemplo.includes("EXPO_PUBLIC_BACKEND"),
  "quem configura o ambiente precisa saber que o build usa Supabase.",
);
const appJsonCru = readFileSync(join(raiz, "app.json"), "utf-8");
conferir(
  "app.json e eas.json sem valores de chave",
  !/sb_[a-zA-Z0-9]{10,}|supabase\.co\/rest|eyJ[A-Za-z0-9_-]{20,}/.test(`${appJsonCru}${readFileSync(join(raiz, "eas.json"), "utf-8")}`),
  "credenciais embutidas em arquivo versionado vazam no git; use segredos do EAS.",
);

if (falhas.length > 0) {
  console.error(`\n\x1b[31m✖ Configuração de build reprovada (${falhas.length} achado(s)).\x1b[0m`);
  process.exit(1);
}
console.log("\x1b[32m✔ Configuração de build nativo aprovada.\x1b[0m");
