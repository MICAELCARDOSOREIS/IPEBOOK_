import { Linking, Platform } from "react-native";
import Welcome from "@/view/onboarding/welcome";
import { PLAY_STORE_URL } from "@/view/playStore";
import { WEB_BETA_ONLY } from "@/view/webBetaMode";
import { makeAuthViewModel, makeWelcomeGateViewModel } from "@/di/container";

export type WelcomeDestination = "/criar-conta" | "/entrar";

export type WelcomeRouteProps = {
  onFinish: (destination: WelcomeDestination) => void;
  onHelp?: () => void;
  onTerms?: () => void;
  onExplore?: () => void;
  /** Spec 108: no site, os botões levam ao convite do beta e à Play Store. */
  betaInvite?: boolean;
  onJoinBeta?: () => void;
  onOpenStore?: () => void;
  authenticated?: boolean;
  onBackToApp?: () => void;
};

/** Liga a tela de boas-vindas à marca de primeiro acesso antes de sair dela (ADR 0022). */
export default function WelcomeRoute({
  onFinish,
  onHelp,
  onTerms,
  onExplore,
  betaInvite = WEB_BETA_ONLY,
  onJoinBeta = () => {},
  onOpenStore = () => void Linking.openURL(PLAY_STORE_URL).catch(() => {}),
  authenticated = false,
  onBackToApp,
}: WelcomeRouteProps) {
  const [, dismiss] = makeWelcomeGateViewModel();

  const finish = (destination: WelcomeDestination) => {
    void dismiss();
    onFinish(destination);
  };

  if (authenticated) {
    return (
      <Welcome
        authenticated
        onStart={() => finish("/criar-conta")}
        onSignIn={() => finish("/entrar")}
        onBackToApp={onBackToApp}
        onHelp={onHelp}
        onTerms={onTerms}
      />
    );
  }

  if (betaInvite) {
    return <Welcome betaInvite onStart={onJoinBeta} onSignIn={onOpenStore} onHelp={onHelp} onTerms={onTerms} />;
  }

  return (
    <Welcome
      onStart={() => finish("/criar-conta")}
      onSignIn={() => finish("/entrar")}
      onHelp={onHelp}
      onTerms={onTerms}
      onExplore={Platform.OS === "web" ? onExplore : undefined}
    />
  );
}

/** Wrapper da página `/sobre` que lê o estado de autenticação na camada `view` (Spec 126). */
export function AboutRoute({
  onBackToApp,
  ...props
}: Omit<WelcomeRouteProps, "authenticated" | "onBackToApp"> & { onBackToApp: () => void }) {
  const [authState] = makeAuthViewModel();
  return <WelcomeRoute {...props} authenticated={Boolean(authState.user)} onBackToApp={onBackToApp} />;
}
