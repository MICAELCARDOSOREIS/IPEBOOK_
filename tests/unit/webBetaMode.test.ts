import { webBetaRedirect } from "@/view/webBetaMode";

describe("webBetaRedirect (Spec 108, site só com o convite do beta)", () => {
  it("manda as telas do app (incluindo login do app) para a página inicial", () => {
    for (const path of ["/", "/pesquisa", "/anunciar", "/perfil", "/criar-conta", "/entrar", "/esqueci-senha", "/redefinir-senha", "/livro/abc"]) {
      expect(webBetaRedirect(path, true)).toBe("/bem-vindo");
    }
  });

  it("mantém o convite, as páginas institucionais e a exclusão de conta", () => {
    for (const path of ["/bem-vindo", "/sobre", "/beta", "/ajuda", "/termos", "/excluir-conta", "/auth/callback"]) {
      expect(webBetaRedirect(path, true)).toBeNull();
    }
  });

  it("não redireciona nada quando o modo está desligado (app nativo)", () => {
    expect(webBetaRedirect("/", false)).toBeNull();
    expect(webBetaRedirect("/pesquisa", false)).toBeNull();
    expect(webBetaRedirect("/anunciar", false)).toBeNull();
    expect(webBetaRedirect("/entrar", false)).toBeNull();
  });

  it("usa o valor padrão de enabled (WEB_BETA_ONLY)", () => {
    expect(webBetaRedirect("/")).toBeNull();
    expect(webBetaRedirect("/pesquisa")).toBeNull();
  });

  it("ativa WEB_BETA_ONLY na Web por padrão e permite desligar com EXPO_PUBLIC_WEB_FULL=1", () => {
    const originalFlag = process.env.EXPO_PUBLIC_WEB_FULL;

    try {
      jest.resetModules();
      const rnBeta = require("react-native");
      Object.defineProperty(rnBeta.Platform, "OS", { value: "web", configurable: true });
      delete process.env.EXPO_PUBLIC_WEB_FULL;
      const betaWeb = require("@/view/webBetaMode");
      expect(betaWeb.WEB_BETA_ONLY).toBe(true);
      expect(betaWeb.webBetaRedirect("/")).toBe("/bem-vindo");

      jest.resetModules();
      const rnFull = require("react-native");
      Object.defineProperty(rnFull.Platform, "OS", { value: "web", configurable: true });
      process.env.EXPO_PUBLIC_WEB_FULL = "1";
      const fullWeb = require("@/view/webBetaMode");
      expect(fullWeb.WEB_BETA_ONLY).toBe(false);
      expect(fullWeb.webBetaRedirect("/")).toBeNull();
    } finally {
      if (originalFlag === undefined) delete process.env.EXPO_PUBLIC_WEB_FULL;
      else process.env.EXPO_PUBLIC_WEB_FULL = originalFlag;
      jest.resetModules();
    }
  });
});
