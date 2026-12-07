import { router, type Href } from "expo-router";
import { backOnce, pushOnce, replaceOnce } from "@/view/pushOnce";
import { AboutRoute } from "@/view/onboarding/welcomeRoute";

/** Página que apresenta o IpêBook, sempre acessível (não só no primeiro acesso), com retorno ao app quando logado. */
export default function Sobre() {
  return (
    <AboutRoute
      onBackToApp={() => {
        if (router.canGoBack()) backOnce();
        else replaceOnce("/");
      }}
      onFinish={(destination) => replaceOnce(destination)}
      onHelp={() => pushOnce("/ajuda")}
      onJoinBeta={() => pushOnce("/beta" as Href)}
      onTerms={() => pushOnce("/termos")}
    />
  );
}
