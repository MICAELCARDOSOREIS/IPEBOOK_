import { useMemo, useState } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { FilledButton } from "@/view/components/FilledButton";
import { Logotipo } from "@/view/components/Logotipo";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { ScreenContainer } from "@/view/components/ScreenContainer";
import { triggerHaptic } from "@/view/haptics";
import { accessibility, colors as lightColors, fontFamily, tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { WEB_MAX_WIDTH, WEB_GUTTER } from "@/view/webLayout";
import { AppIcon } from "@/view/components/AppIcon";
import { AboutSections } from "@/view/onboarding/aboutSections";
import { useGuardedPress } from "@/view/useGuardedPress";
import { standardVerticalScrollProps, scrollBottomPadding } from "@/view/scrollProps";
import illustration from "./ilustracao-classicos.png";

import { withPress } from "@/view/pressFeedback";
export type WelcomeProps = {
  onStart: () => void;
  onSignIn: () => void;
  /** Links do rodapé da página na web larga. */
  onHelp?: () => void;
  onTerms?: () => void;
  onExplore?: () => void;
  /** Spec 108: no site, os botões chamam para o teste do app em vez de entrar ou criar conta. */
  betaInvite?: boolean;
  /** Quando a pessoa já está autenticada (ex.: via Conhecer o IpêBook), oculta cadastro/login. */
  authenticated?: boolean;
  onBackToApp?: () => void;
};

/**
 * Boas-vindas do primeiro acesso (Figma `01.01`, Android `324:38` / Web `146:457`).
 * Ver issue #98 e ADR 0022. Na Web, também oferece acesso à busca pública.
 */
const MODALITY_CONFIG = {
  Venda: {
    icon: "bookmark" as const,
    description: "Defina o preço em reais e combine a entrega no seu bairro.",
  },
  Troca: {
    icon: "swap" as const,
    description: "Ofereça um livro da sua estante e combine a troca sem intermediários.",
  },
  Doação: {
    icon: "heart" as const,
    description: "Doe para quem vai ler. Sem cobrança pelo exemplar.",
  },
} as const;

type ModalityKey = keyof typeof MODALITY_CONFIG;

export default function Welcome({
  onStart,
  onSignIn,
  onHelp,
  onTerms,
  onExplore,
  betaInvite = false,
  authenticated = false,
  onBackToApp,
}: WelcomeProps) {
  const guardedStart = useGuardedPress(onStart);
  const guardedSignIn = useGuardedPress(onSignIn);
  const guardedHelp = useGuardedPress(onHelp);
  const guardedTerms = useGuardedPress(onTerms);
  const guardedExplore = useGuardedPress(onExplore);
  const guardedBackToApp = useGuardedPress(onBackToApp);
  const [selectedModality, setSelectedModality] = useState<ModalityKey | null>("Venda");
  const labels = betaInvite
    ? { header: "Quero testar", start: "Quero testar o app", signIn: "Ver na Play Store" }
    : { header: "Criar conta", start: "Começar agora", signIn: "Já tenho conta" };
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const styles = useMemo(() => createStyles(colors), [colors]);
  const wideWeb = useIsWideWeb();

  // Web larga (Figma `01.01` Web `146:457`): cabeçalho, chamada em duas colunas, três modalidades e rodapé.
  // Cores canônicas vibrantes de modalidade fixadas com alto contraste (ADR 0104) nos dois modos de tema.
  if (wideWeb) {
    const cards = [
      {
        label: "Venda",
        icon: MODALITY_CONFIG.Venda.icon,
        tone: lightColors.badge.sale.background,
        on: lightColors.badge.sale.text,
        chipBg: "rgba(255, 255, 255, 0.16)",
        text: MODALITY_CONFIG.Venda.description,
      },
      {
        label: "Troca",
        icon: MODALITY_CONFIG.Troca.icon,
        tone: lightColors.badge.trade.background,
        on: lightColors.badge.trade.text,
        chipBg: "rgba(255, 255, 255, 0.16)",
        text: MODALITY_CONFIG.Troca.description,
      },
      {
        label: "Doação",
        icon: MODALITY_CONFIG.Doação.icon,
        tone: lightColors.badge.donation.background,
        on: lightColors.badge.donation.text,
        chipBg: "rgba(69, 26, 3, 0.10)",
        text: MODALITY_CONFIG.Doação.description,
      },
    ] as const;
    return (
      <ScrollView
        style={styles.wideRoot}
        contentContainerStyle={[styles.wideContent, { paddingBottom: scrollBottomPadding.withoutBottomBar }]}
        {...standardVerticalScrollProps}
      >
        <View testID="welcome-wide-header" role="banner" style={styles.wideHeader}>
          <Logotipo />
          <View style={styles.wideHeaderActions}>
            {authenticated ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar para o app"
                onPress={guardedBackToApp}
                style={withPress(styles.wideHeaderCta, colors.m3.focusRing)}
              >
                <Text style={styles.wideCtaText}>Voltar para o app</Text>
              </Pressable>
            ) : (
              <>
                {betaInvite ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Entrar"
                    onPress={guardedSignIn}
                    style={withPress(styles.wideSignInButton, colors.m3.focusRing)}
                  >
                    <AppIcon name="person" size={16} color={colors.m3.onSurface} />
                    <Text style={styles.wideSignInText}>Entrar</Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={labels.header}
                  onPress={guardedStart}
                  style={withPress(styles.wideHeaderCta, colors.m3.focusRing)}
                >
                  <Text style={styles.wideCtaText}>{labels.header}</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        <View style={styles.wideHero}>
          <View style={styles.wideHeroText}>
            <View style={styles.wideLocation} accessible accessibilityLabel="Beta em Piripiri e Batalha, PI">
              <View style={styles.locationDot} />
              <Text style={styles.locationText}>Piripiri e Batalha · Piauí</Text>
            </View>
            <View style={styles.wideTitleBlock}>
              <Text accessibilityRole="header" style={styles.wideTitle}>Uma boa história</Text>
              <Text style={[styles.wideTitle, styles.wideTitleAccent]}>merece continuar.</Text>
            </View>
            <Text style={styles.wideLead}>
              Encontre, troque, venda ou doe livros com quem mora perto de você. Sem taxas e com encontro em local público.
            </Text>
            <View style={styles.wideActions}>
              {authenticated ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Voltar para o app"
                  onPress={guardedBackToApp}
                  style={withPress(styles.wideCta, colors.m3.focusRing)}
                >
                  <Text style={styles.wideCtaText}>Voltar para o app</Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={labels.start}
                    onPress={guardedStart}
                    style={withPress(styles.wideCta, colors.m3.focusRing)}
                  >
                    <Text style={styles.wideCtaText}>{labels.start}</Text>
                  </Pressable>
                  {onExplore ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={guardedExplore}
                      style={withPress(styles.wideOutlined, colors.m3.focusRing)}
                    >
                      <Text style={styles.wideOutlinedText}>Explorar livros</Text>
                    </Pressable>
                  ) : betaInvite ? null : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={labels.signIn}
                      onPress={guardedSignIn}
                      style={withPress(styles.wideOutlined, colors.m3.focusRing)}
                    >
                      <Text style={styles.wideOutlinedText}>{labels.signIn}</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>
          </View>
          <View style={styles.widePanel}>
            <Image source={illustration} style={styles.wideIllustration} resizeMode="contain" accessible={false} importantForAccessibility="no" />
          </View>
        </View>

        <View style={styles.wideCards}>
          {cards.map((card) => (
            <View key={card.label} testID={`wide-card-${card.label}`} style={[styles.wideCard, { backgroundColor: card.tone }]}>
              <View
                testID={`wide-card-badge-${card.label}`}
                style={[styles.wideCardBadge, { backgroundColor: card.chipBg }]}
              >
                <AppIcon name={card.icon} size={20} color={card.on} />
              </View>
              <Text style={[styles.wideCardTitle, { color: card.on }]}>{card.label}</Text>
              <Text style={[styles.wideCardText, { color: card.on }]}>{card.text}</Text>
            </View>
          ))}
        </View>

        <AboutSections
          onStart={guardedStart}
          onSignIn={guardedSignIn}
          onHelp={guardedHelp}
          onTerms={guardedTerms}
          betaInvite={betaInvite}
          authenticated={authenticated}
          onBackToApp={guardedBackToApp}
        />
      </ScrollView>
    );
  }

  return (
    <ScreenContainer
      maxWidth={560}
      paddingTop={tokens.spacing[12]}
      paddingBottom={tokens.spacing[24]}
      contentStyle={{ gap: tokens.spacing[12] }}
    >
      <View style={styles.header}>
        <Logotipo />
        <View
          style={[styles.location, isIos && styles.iosLocation]}
          accessible
          accessibilityLabel="Beta em Piripiri e Batalha, PI"
        >
          <View style={styles.locationDot} />
          <Text style={styles.locationText}>PIRIPIRI E BATALHA · PIAUÍ</Text>
        </View>
      </View>

      <Text accessibilityRole="header" style={styles.title}>Uma boa história</Text>
      <View style={styles.highlight}>
        <Text style={[styles.title, styles.highlightText]}>merece continuar.</Text>
      </View>

      <Image
        source={illustration}
        style={styles.illustration}
        resizeMode="contain"
        accessible={false}
        importantForAccessibility="no"
      />

      <Text style={styles.subtitle}>Livros de quem mora perto de você.</Text>

      <View style={styles.modalities} accessible accessibilityLabel="Modalidades: venda, troca e doação">
        {(
          [
            ["Venda", colors.badge.sale],
            ["Troca", colors.badge.trade],
            ["Doação", colors.badge.donation],
          ] as const
        ).map(([label, tone]) => {
          const isSelected = selectedModality === label;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`${label}: toque para ver detalhes`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                if (isIos) triggerHaptic("selection");
                setSelectedModality((prev) => (prev === label ? null : label));
              }}
              style={withPress([
                styles.modality,
                isIos && styles.iosModality,
                {
                  backgroundColor: isSelected ? tone.background : colors.m3.surfaceContainerLowest,
                  borderColor: tone.background,
                },
              ])}
            >
              <View
                style={[
                  styles.modalityDot,
                  { backgroundColor: isSelected ? tone.text : tone.background },
                ]}
              />
              <Text
                style={[
                  styles.modalityText,
                  { color: isSelected ? tone.text : colors.m3.onSurface },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selectedModality ? (
        <View
          style={[
            styles.modalityInfoCard,
            {
              backgroundColor:
                selectedModality === "Venda"
                  ? colors.badge.sale.background
                  : selectedModality === "Troca"
                    ? colors.badge.trade.background
                    : colors.badge.donation.background,
            },
          ]}
        >
          <AppIcon
            name={MODALITY_CONFIG[selectedModality].icon}
            size={18}
            color={
              selectedModality === "Venda"
                ? colors.badge.sale.text
                : selectedModality === "Troca"
                  ? colors.badge.trade.text
                  : colors.badge.donation.text
            }
          />
          <Text
            style={[
              styles.modalityInfoText,
              {
                color:
                  selectedModality === "Venda"
                    ? colors.badge.sale.text
                    : selectedModality === "Troca"
                      ? colors.badge.trade.text
                      : colors.badge.donation.text,
              },
            ]}
          >
            {MODALITY_CONFIG[selectedModality].description}
          </Text>
        </View>
      ) : null}

      <View
        style={[styles.trustBadge, isIos && styles.iosTrustBadge]}
        accessible
        accessibilityLabel="Encontros em locais públicos de Piripiri sem taxas"
      >
        <AppIcon name="place" size={16} color={colors.action} />
        <Text style={styles.trustBadgeText}>Encontros em locais públicos de Piripiri · Sem taxas</Text>
      </View>

      <View style={styles.actions}>
        {authenticated ? (
          <FilledButton label="Voltar para o app" onPress={guardedBackToApp} />
        ) : (
          <>
            <FilledButton label={betaInvite ? labels.start : "Começar"} onPress={guardedStart} />
            {betaInvite ? null : <OutlinedButton label={labels.signIn} onPress={guardedSignIn} />}
            {onExplore ? <OutlinedButton label="Explorar livros" onPress={guardedExplore} /> : null}
          </>
        )}
      </View>

      {onHelp || onTerms ? (
        <View style={styles.footerLinks}>
          {onHelp ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Como funciona o IpêBook"
              onPress={guardedHelp}
              style={withPress(styles.footerLink)}
            >
              <Text style={styles.footerLinkText}>Como funciona?</Text>
            </Pressable>
          ) : null}
          {onHelp && onTerms ? <Text style={styles.footerLinkSeparator}>·</Text> : null}
          {onTerms ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Termos de uso"
              onPress={guardedTerms}
              style={withPress(styles.footerLink)}
            >
              <Text style={styles.footerLinkText}>Termos de uso</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
  wideRoot: { flex: 1, backgroundColor: colors.background },
  wideContent: {
    width: "100%",
    maxWidth: WEB_MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: WEB_GUTTER,
    paddingTop: tokens.spacing[20],
    paddingBottom: tokens.spacing[40],
    gap: tokens.spacing[48],
  },
  wideHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 60,
    paddingBottom: tokens.spacing[16],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.book.paperEdge,
    width: "100%",
  },
  wideHeaderActions: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12] },
  wideSignInButton: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacing[8],
    paddingHorizontal: tokens.spacing[20],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.m3.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
  },
  wideSignInText: {
    ...tokens.typography.labelLarge,
    color: colors.m3.onSurface,
    fontFamily: fontFamily.semiBold,
  },
  wideHeaderCta: {
    height: 44,
    paddingHorizontal: tokens.spacing[24],
    borderRadius: tokens.radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.m3.primary,
  },
  wideCta: {
    height: 52,
    paddingHorizontal: tokens.spacing[32],
    borderRadius: tokens.radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.m3.primary,
    shadowColor: colors.m3.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 2,
  },
  wideCtaText: {
    ...tokens.typography.labelLarge,
    color: colors.m3.onPrimary,
    fontFamily: fontFamily.semiBold,
  },
  wideOutlined: {
    height: 52,
    paddingHorizontal: tokens.spacing[28],
    borderRadius: tokens.radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.m3.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: colors.m3.outlineVariant,
  },
  wideOutlinedText: {
    ...tokens.typography.labelLarge,
    color: colors.m3.onSurface,
    fontFamily: fontFamily.semiBold,
  },
  wideHero: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.spacing[48], width: "100%" },
  wideHeroText: { flex: 1.15, gap: tokens.spacing[20], alignItems: "flex-start" },
  wideLocation: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[8],
    backgroundColor: colors.m3.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    borderRadius: tokens.radius.full,
    paddingHorizontal: tokens.spacing[14],
    paddingVertical: tokens.spacing[6],
  },
  wideTitleBlock: { gap: tokens.spacing[2] },
  wideTitle: {
    ...tokens.typography.brandHero,
    lineHeight: 62,
    letterSpacing: tokens.letterSpacing.brandTighter,
    color: colors.m3.onSurface,
  },
  wideTitleAccent: { color: colors.actionDeep },
  wideLead: {
    ...tokens.typography.webLead,
    lineHeight: 29,
    color: colors.m3.onSurfaceVariant,
    maxWidth: 500,
  },
  wideActions: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[12], marginTop: tokens.spacing[4] },
  widePanel: {
    flex: 1,
    maxWidth: 620,
    height: 380,
    borderRadius: tokens.radius.xxl,
    backgroundColor: colors.m3.primary,
    borderWidth: 1,
    borderColor: colors.actionDeep,
    alignItems: "center",
    justifyContent: "center",
    padding: tokens.spacing[20],
    shadowColor: colors.m3.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 3,
  },
  wideIllustration: { width: "90%", height: "90%" },
  wideCards: { flexDirection: "row", gap: tokens.spacing[20] },
  wideCard: {
    flex: 1,
    gap: tokens.spacing[10],
    padding: tokens.spacing[24],
    borderRadius: tokens.radius.xl,
    shadowColor: colors.m3.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 2,
  },
  wideCardBadge: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.cardSmall,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[2],
  },
  wideCardTitle: {
    ...tokens.typography.titleBlock,
  },
  wideCardText: {
    ...tokens.typography.bodyLarge,
    opacity: 0.92,
  },
  wideFooter: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: accessibility.touchTarget,
  },
  location: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[6],
    backgroundColor: colors.m3.surfaceContainerHigh,
    borderRadius: tokens.radius.full,
    paddingHorizontal: tokens.spacing[12],
    paddingVertical: tokens.spacing[6],
  },
  iosLocation: {
    backgroundColor: colors.m3.surfaceContainer,
  },
  locationDot: {
    width: tokens.spacing[6],
    height: tokens.spacing[6],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.action,
  },
  locationText: {
    ...tokens.typography.labelMedium,
    color: colors.m3.onSurfaceVariant,
  },
  title: {
    ...tokens.typography.displayLarge,
    color: colors.m3.onSurface,
  },
  highlight: {
    alignSelf: "flex-start",
    backgroundColor: colors.m3.tertiaryContainer,
    borderRadius: tokens.radius.small,
    paddingHorizontal: tokens.spacing[6],
  },
  highlightText: {
    color: colors.m3.onTertiaryContainer,
  },
  illustration: { width: "100%", height: 220 },
  subtitle: {
    ...tokens.typography.bodyLarge,
    color: colors.m3.onSurfaceVariant,
  },
  modalities: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[8] },
  modality: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[8],
    minHeight: accessibility.touchTarget,
    borderWidth: 1,
    borderRadius: tokens.radius.full,
    paddingHorizontal: tokens.spacing[16],
    paddingVertical: tokens.spacing[8],
  },
  iosModality: {
    minHeight: accessibility.touchTarget,
    borderRadius: 22,
  },
  modalityDot: {
    width: 8,
    height: 8,
    borderRadius: tokens.radius.full,
  },
  modalityText: {
    ...tokens.typography.bodyMedium,
    fontFamily: fontFamily.semiBold,
  },
  modalityInfoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[12],
    paddingHorizontal: tokens.spacing[16],
    paddingVertical: tokens.spacing[12],
    borderRadius: tokens.radius.medium,
  },
  modalityInfoText: {
    ...tokens.typography.bodyMedium,
    flex: 1,
  },
  trustBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[8],
    paddingHorizontal: tokens.spacing[12],
    paddingVertical: tokens.spacing[8],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.m3.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.ipe.container,
    alignSelf: "flex-start",
  },
  iosTrustBadge: {
    borderColor: colors.m3.tertiaryContainer,
  },
  trustBadgeText: {
    ...tokens.typography.labelSmall,
    color: colors.m3.onSurfaceVariant,
  },
  actions: { gap: tokens.spacing[8], marginTop: tokens.spacing[8] },
  footerLinks: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacing[12],
    paddingTop: tokens.spacing[8],
  },
  footerLink: {
    minHeight: accessibility.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: tokens.spacing[8],
  },
  footerLinkText: {
    ...tokens.typography.labelMedium,
    color: colors.m3.onSurfaceVariant,
    textDecorationLine: "underline",
  },
  footerLinkSeparator: {
    color: colors.m3.outlineVariant,
  },
  });
}
