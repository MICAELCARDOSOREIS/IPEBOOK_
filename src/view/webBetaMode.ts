import { Platform } from "react-native";

/**
 * Spec 108: na Web, o site opera no modo de divulgação e convite para o beta Android
 * (`WEB_BETA_ONLY = true`), redirecionando as telas internas do app para `/bem-vindo` e mantendo
 * acessíveis `/bem-vindo`, `/sobre`, `/beta`, `/ajuda`, `/termos`, `/excluir-conta` e
 * `/auth/callback`. Nos apps nativos (Android/iOS), fica desligado (`false`).
 * `EXPO_PUBLIC_WEB_FULL=1` permite abrir o app Web completo na suíte E2E isolada (`dist-e2e/`).
 */
export const WEB_BETA_ONLY =
  Platform.OS === "web" && process.env.EXPO_PUBLIC_WEB_FULL !== "1";

const ROTAS_LIBERADAS = new Set([
  "/bem-vindo",
  "/sobre",
  "/beta",
  "/ajuda",
  "/termos",
  "/excluir-conta",
  "/auth/callback",
]);

/** Para onde mandar quem abre `pathname` no site; `null` quando a página pode abrir. */
export function webBetaRedirect(pathname: string, enabled: boolean = WEB_BETA_ONLY): "/bem-vindo" | null {
  if (!enabled || ROTAS_LIBERADAS.has(pathname)) return null;
  return "/bem-vindo";
}
