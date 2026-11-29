import { useMemo, useRef, useState } from "react";
import { Image, Linking, Platform, Pressable, Text, View } from "react-native";
import { ScrollEdgeScreen, ScrollEdgeScrollView } from "@/view/components/ScrollEdgeScreen";
import { AppIcon, type AppIconName } from "@/view/components/AppIcon";
import { FilledButton } from "@/view/components/FilledButton";
import { IconBadge } from "@/view/components/IconBadge";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { Logotipo } from "@/view/components/Logotipo";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { TextField, type TextInputInstance } from "@/view/components/TextField";
import illustration from "@/view/onboarding/ilustracao-classicos.png";
import passo1Img from "@/view/beta/passo-1.png";
import passo2Img from "@/view/beta/passo-2.png";
import passo3Img from "@/view/beta/passo-3.png";
import passo4Img from "@/view/beta/passo-4.png";
import { BETA_GROUP_URL, PLAY_STORE_URL, TESTING_OPT_IN_URL } from "@/view/playStore";
import { useTheme } from "@/view/theme/ThemeProvider";
import { colors as lightColors } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useHydratedWindowWidth, useIsWideWeb } from "@/view/useIsWideWeb";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { makeBetaSignupViewModel } from "@/di/container";
import type { BetaSignupActions, BetaSignupState } from "@/viewmodel/useBetaSignupViewModel";
import { createBetaInviteStyles } from "@/view/beta/betaInviteStyles";

import { withPress } from "@/view/pressFeedback";
export { PLAY_STORE_URL };

type HighlightCard = {
  icon: AppIconName;
  title: string;
  text: string;
  bg: string;
  fg: string;
};

type AccessInfoItem = {
  icon: AppIconName;
  title: string;
  description: string;
};

const ACCESS_INFO_ITEMS: readonly AccessInfoItem[] = [
  {
    icon: "lock",
    title: "1. Por que precisa ser o seu Gmail?",
    description:
      "A Play Store só libera o aplicativo beta para a mesma conta Google do seu celular Android. Não enviamos propagandas.",
  },
  {
    icon: "calendar",
    title: "2. Quando fica liberado? (até 24 horas)",
    description:
      "Depois de enviar seu Gmail, nossa equipe adiciona sua conta na lista de testadores em até 24 horas.",
  },
  {
    icon: "checkCircle",
    title: "3. Como baixar depois da liberação?",
    description:
      "Depois de liberado, você vai direto para o teste ou para a Play Store e baixa o app — não precisa entrar no grupo de testadores.",
  },
];

function getHighlights(): readonly HighlightCard[] {
  return [
    {
      icon: "swap",
      title: "Troca, venda e doação",
      text: "Cadastre livros pelo código ISBN em segundos e negocie sem taxas.",
      bg: lightColors.badge.sale.background,
      fg: lightColors.badge.sale.text,
    },
    {
      icon: "place",
      title: "Encontros em Piripiri",
      text: "Combine a entrega em locais públicos da cidade com confirmação por QR Code.",
      bg: lightColors.badge.trade.background,
      fg: lightColors.badge.trade.text,
    },
    {
      icon: "star",
      title: "Leitores fundadores",
      text: "Inaugure a estante da comunidade e ajude a testar as novidades antes do lançamento.",
      bg: lightColors.badge.donation.background,
      fg: lightColors.badge.donation.text,
    },
  ];
}

export type BetaInviteScreenProps = {
  state: BetaSignupState;
  actions: BetaSignupActions;
  onOpenStore?: () => void;
  /** Abre os links dos passos; nos testes, um espião. */
  onOpenUrl?: (url: string) => void;
  /** Grupo do Google dos testadores; `null` enquanto não existir. */
  groupUrl?: string | null;
  /** Navega de volta para a tela inicial / home. */
  onNavigateHome?: () => void;
};

export type BetaInviteRouteProps = {
  onNavigateHome?: () => void;
};

/** Página pública `/beta` (Spec 108), ligada ao caso de uso real. */
export default function BetaInviteRoute({ onNavigateHome }: BetaInviteRouteProps = {}) {
  const [state, actions] = makeBetaSignupViewModel();
  return (
    <BetaInviteScreen
      state={state}
      actions={actions}
      onNavigateHome={onNavigateHome}
    />
  );
}

/** Convite para testar o app Android e cadastro do Gmail. */
export function BetaInviteScreen({
  state,
  actions,
  onOpenStore = () => void Linking.openURL(PLAY_STORE_URL).catch(() => {}),
  onOpenUrl = (url) => void Linking.openURL(url).catch(() => {}),
  groupUrl = BETA_GROUP_URL,
  onNavigateHome = () => {},
}: BetaInviteScreenProps) {
  const { colors } = useTheme();
  const highlights = useMemo(() => getHighlights(), []);
  const wide = useIsWideWeb();
  // O formulário pede 440 px e o vão entre as colunas é de 64 px; abaixo disso elas empilham.
  const stackColumns = useHydratedWindowWidth() < 1100;
  const styles = useMemo(() => createBetaInviteStyles(colors), [colors]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const emailInputRef = useRef<TextInputInstance>(null);

  const trimmedEmail = email.trim().toLowerCase();
  const nonGmailHint = trimmedEmail.includes("@") && !trimmedEmail.endsWith("@gmail.com");

  const guardedNavigateHome = useGuardedPress(onNavigateHome);
  const guardedOpenStore = useGuardedPress(onOpenStore);
  const guardedOpenUrl = useGuardedPress((url: string) => onOpenUrl(url));

  const helpSteps = [
    {
      number: "1",
      title: "Entre no grupo de testadores",
      description:
        "Opcional se você já enviou seu Gmail: se preferir entrar pelo Google Grupos, abra o grupo oficial e clique em \"Participar do grupo\".",
      image: passo1Img,
      actionLabel: groupUrl ? "Abrir grupo de testadores" : null,
      onAction: groupUrl ? () => guardedOpenUrl(groupUrl) : null,
    },
    {
      number: "2",
      title: "Confirme sua participação no grupo",
      description:
        "Somente para quem escolheu entrar pelo grupo: na janela que abrir, clique em \"Participar do grupo\" no canto inferior direito.",
      image: passo2Img,
      actionLabel: null,
      onAction: null,
    },
    {
      number: "3",
      title: "Torne-se um testador no Google Play",
      description:
        "Assim que seu Gmail for liberado pela equipe, abra a página de convite do Google Play e toque no botão azul \"Torne-se um testador\".",
      image: passo3Img,
      actionLabel: "Abrir convite no Google Play",
      onAction: () => guardedOpenUrl(TESTING_OPT_IN_URL),
    },
    {
      number: "4",
      title: "Baixe o aplicativo na Play Store",
      description:
        "Pronto! Na tela de confirmação (\"Você é um testador\"), toque no link azul \"baixe-o no Google Play\" para instalar o IpêBook no seu Android.",
      image: passo4Img,
      actionLabel: "Ir para a Play Store",
      onAction: guardedOpenStore,
    },
  ];

  const heroHeader = (
    <View style={styles.heroHeader}>
      <View style={styles.pill} accessible accessibilityLabel="Beta do app Android em Piripiri, Piauí">
        <AppIcon name="place" size={14} color={colors.m3.onSurfaceVariant} />
        <Text style={styles.pillText}>Beta na Play Store · Piripiri, PI</Text>
      </View>
      <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>
        Teste o IpêBook antes de todo mundo.
      </Text>
      <Text style={styles.lead}>
        O app comunitário de troca, venda e doação de livros de Piripiri já está na Google Play Store em fase beta.
        Envie seu Gmail {wide ? "ao lado" : "abaixo"} para nossa equipe liberar o download na sua conta Android.
      </Text>
    </View>
  );

  const infoAndGuide = (
    <>
      <View style={styles.infoCard}>
        <Text accessibilityRole="header" aria-level={2} style={styles.infoCardHeader}>
          Por que pedimos seu Gmail e quando libera?
        </Text>
        {ACCESS_INFO_ITEMS.map((item) => (
          <View key={item.title} style={styles.infoItem}>
            <View style={styles.infoIconBox}>
              <AppIcon name={item.icon} size={18} color={colors.m3.onPrimaryContainer} />
            </View>
            <View style={styles.infoItemTextCol}>
              <Text style={styles.infoItemTitle}>{item.title}</Text>
              <Text style={styles.infoItemDesc}>{item.description}</Text>
            </View>
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showHelp }}
        accessibilityLabel={showHelp ? "Ocultar ajuda de como instalar" : "Como instalar? Veja o passo a passo com fotos"}
        onPress={() => setShowHelp((prev) => !prev)}
        style={withPress(styles.helpButton)}
      >
        <View style={styles.helpButtonLeft}>
          <View style={styles.helpIconCircle}>
            <AppIcon name="info" size={20} color={colors.m3.onPrimaryContainer} />
          </View>
          <View style={styles.helpButtonTextCol}>
            <Text style={styles.helpButtonTitle}>
              {showHelp ? "Ocultar guia de instalação" : "Precisa de ajuda para instalar?"}
            </Text>
            <Text style={styles.helpButtonSubtitle}>
              {showHelp
                ? "Toque para recolher as imagens do passo a passo"
                : "Toque aqui para ver as telas marcadas com o que fazer em cada etapa"}
            </Text>
          </View>
        </View>
        <AppIcon
          name={showHelp ? "chevronUp" : "chevronDown"}
          size={20}
          color={colors.m3.onSurfaceVariant}
        />
      </Pressable>

      {showHelp ? (
        <View style={styles.helpGuide} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" aria-level={2} style={styles.helpGuideHeader}>
            Como liberar e baixar o IpêBook (passo a passo)
          </Text>
          <View style={wide ? styles.helpStepsGrid : styles.helpStepsCol}>
            {helpSteps.map((step) => (
              <View key={step.number} style={[styles.helpStepCard, wide && styles.helpStepCardWide]}>
                <View style={styles.helpStepHeader}>
                  <View style={styles.helpStepBadge}>
                    <Text style={styles.helpStepBadgeText}>{step.number}</Text>
                  </View>
                  <View style={styles.helpStepTextCol}>
                    <Text style={styles.helpStepTitle}>{step.title}</Text>
                    <Text style={styles.helpStepDesc}>{step.description}</Text>
                  </View>
                </View>
                <Image
                  source={step.image}
                  style={styles.helpStepImage}
                  resizeMode="contain"
                  accessibilityLabel={`Imagem demonstrativa do passo ${step.number}: ${step.title}`}
                />
                {step.actionLabel && step.onAction ? (
                  <View style={styles.helpStepAction}>
                    <OutlinedButton label={step.actionLabel} onPress={step.onAction} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={[styles.highlightGrid, wide && styles.highlightGridWide]}>
        {highlights.map((item) => (
          <View key={item.title} style={[styles.highlightCard, { backgroundColor: item.bg }]}>
            <AppIcon name={item.icon} size={20} color={item.fg} />
            <Text style={[styles.highlightTitle, { color: item.fg }]}>{item.title}</Text>
            <Text style={[styles.highlightText, { color: item.fg }]}>{item.text}</Text>
          </View>
        ))}
      </View>
    </>
  );

  const intro = (
    <View style={styles.intro}>
      {heroHeader}
      {infoAndGuide}
    </View>
  );

  const formCard = (
    <View style={[styles.card, wide && styles.cardWide]}>
      {wide ? (
        <Image source={illustration} style={styles.cardIllustration} resizeMode="contain" accessible={false} importantForAccessibility="no" />
      ) : null}
      {state.success ? (
        <View style={styles.success} accessibilityLiveRegion="polite">
          <IconBadge icon="mail" tone="action" size="medium" />
          <Text accessibilityRole="alert" style={styles.cardTitle}>Inscrição recebida!</Text>
          <Text style={styles.cardText}>
            {email.trim() ? `Anotamos ${email.trim().toLowerCase()}.` : "Anotamos seu Gmail."}{" "}
            Nossa equipe libera sua conta em até 24 horas. Como você já enviou o Gmail, não precisa entrar no grupo de testadores: vá direto para o teste ou para a Play Store abaixo.
          </Text>
          <FilledButton
            label="Abrir teste na Play Store"
            onPress={() => onOpenUrl(TESTING_OPT_IN_URL)}
          />
          <OutlinedButton label="Ver o IpêBook na Play Store" onPress={guardedOpenStore} />
          <OutlinedButton
            label="Inscrever outro e-mail"
            onPress={() => {
              setEmail("");
              setName("");
              actions.reset();
            }}
          />
        </View>
      ) : (
        <>
          <Text style={styles.cardTitle}>Libere seu acesso ao teste</Text>
          <Text style={styles.cardText}>
            Informe o mesmo Gmail conectado na Play Store do seu Android para que o Google libere o aplicativo para a sua conta.
          </Text>
          <TextField
            label="Seu nome (opcional)"
            value={name}
            onChangeText={(value) => {
              if (state.error) actions.reset();
              setName(value);
            }}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailInputRef.current?.focus()}
            editable={!state.loading}
            labelBackgroundColor={colors.m3.surfaceContainerHigh}
          />
          <TextField
            inputRef={emailInputRef}
            label="Gmail"
            value={email}
            onChangeText={(value) => {
              if (state.error) actions.reset();
              setEmail(value);
            }}
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!state.loading) void actions.submit(email, name);
            }}
            editable={!state.loading}
            placeholder="voce@gmail.com"
            helperText={
              nonGmailHint
                ? "Dica: na Play Store, normalmente é uma conta @gmail.com."
                : "Use o mesmo Gmail da Play Store do seu celular."
            }
            labelBackgroundColor={colors.m3.surfaceContainerHigh}
          />
          {state.error ? <InlineErrorCard message={state.error} /> : null}
          <FilledButton
            label="Solicitar acesso com este Gmail"
            loading={state.loading}
            loadingLabel="Enviando inscrição"
            onPress={() => void actions.submit(email, name)}
          />
          <OutlinedButton label="Ver o IpêBook na Play Store" onPress={guardedOpenStore} />
        </>
      )}
      <Text style={styles.footnote}>
        Usamos seu Gmail só para liberar o acesso na Play Store (sem spam). Privacidade em ipebook.app/termos.
      </Text>
    </View>
  );

  const header = (
    <View style={[styles.topBar, wide && styles.topBarWide, Platform.OS === "ios" && { backgroundColor: "transparent", borderBottomWidth: 0 }]}>
      <View style={styles.topBarInner}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Ir para a página inicial do IpêBook"
          onPress={guardedNavigateHome}
          style={withPress(styles.logoPressable)}
        >
          <Logotipo />
        </Pressable>
        <View style={styles.topBarActions}>
          {wide ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ver o IpêBook na Play Store"
              onPress={guardedOpenStore}
              style={withPress(styles.storeTopLink)}
            >
              <AppIcon name="link" size={18} color={colors.m3.primary} />
              <Text style={styles.storeTopLinkText}>Play Store</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Voltar para a página inicial"
            onPress={guardedNavigateHome}
            style={withPress(styles.homeLink)}
          >
            <AppIcon name="home" size={18} color={colors.m3.onSurfaceVariant} />
            <Text style={styles.homeLinkText}>Início</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <ScrollEdgeScreen style={styles.page} header={header}>
      <ScrollEdgeScrollView
        {...standardVerticalScrollProps}
        contentContainerStyle={[styles.scroll, wide && styles.scrollWide, { paddingBottom: scrollBottomPadding.withoutBottomBar }]}
        keyboardShouldPersistTaps="handled"
      >
        {wide ? (
          <View style={[styles.wideRow, stackColumns && styles.wideRowStacked]}>
            <View style={styles.wideIntro}>{intro}</View>
            <View style={[styles.wideForm, stackColumns && styles.wideFormStacked]}>{formCard}</View>
          </View>
        ) : (
          <View style={styles.narrow}>
            {heroHeader}
            {formCard}
            {infoAndGuide}
          </View>
        )}
      </ScrollEdgeScrollView>
    </ScrollEdgeScreen>
  );
}
