import { useMemo } from "react";
import * as Linking from "expo-linking";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/view/components/AppIcon";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { InstagramIcon } from "@/view/components/InstagramIcon";
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from "@/view/instagram";
import { SUPPORT_EMAIL } from "@/view/supportContact";

import { withPress } from "@/view/pressFeedback";
export type AboutSectionsProps = {
  onStart: () => void;
  onSignIn: () => void;
  onHelp?: () => void;
  onTerms?: () => void;
  /** Spec 108: chamada final para o teste do app em vez de criar conta e entrar. */
  betaInvite?: boolean;
  /** Quando a pessoa já está autenticada, oculta botões de cadastro/login e oferece retorno ao app. */
  authenticated?: boolean;
  onBackToApp?: () => void;
};

const STEPS = [
  { title: "Anuncie ou procure", text: "Cadastre um livro com foto ou escaneie o código de barras. Ou busque por título, autor, categoria e bairro." },
  { title: "Combine pelo chat", text: "Peça o livro, converse com a pessoa e defina se é venda, troca ou doação." },
  { title: "Combine o encontro", text: "Escolha um ponto recomendado de Piripiri, confirme o encontro e avalie a experiência." },
] as const;

const SAFETY = [
  "Encontros em pontos públicos recomendados da cidade",
  "Avaliações entre leitores e perfis com histórico",
  "Bloqueio e denúncia a qualquer momento",
  "Sem taxas: o IpêBook não cobra pelas negociações",
] as const;

/**
 * Seções da página que apresenta o app na web (Spec 092): como funciona, segurança, chamada final para
 * Criar conta e Entrar, e rodapé com Ajuda, Termos e contato. Vem depois da chamada principal da boas-vindas.
 */
export function AboutSections({
  onStart,
  onSignIn,
  onHelp,
  onTerms,
  betaInvite = false,
  authenticated = false,
  onBackToApp,
}: AboutSectionsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <>
      <View style={styles.section}>
        <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>Como funciona</Text>
        <View style={styles.steps}>
          {STEPS.map((step, index) => (
            <View key={step.title} style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepText}>{step.text}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.safety}>
        <View style={styles.safetyText}>
        <Text accessibilityRole="header" aria-level={2} style={styles.safetyTitle}>Feito para Piripiri e Batalha.</Text>
          <Text style={styles.safetyLead}>
            Livros circulam melhor quando quem negocia se sente seguro. Por isso o app cuida do encontro, não só do anúncio.
          </Text>
        </View>
        <View style={styles.safetyList}>
          {SAFETY.map((item) => (
            <View key={item} style={styles.safetyItem}>
              <AppIcon name="check" size={20} color={colors.m3.onPrimaryContainer} />
              <Text style={styles.safetyItemText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.finalCta}>
        <Text accessibilityRole="header" aria-level={2} style={styles.finalTitle}>Pronto para dar nova vida a um livro?</Text>
        <View style={styles.finalActions}>
          {authenticated ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar para o app"
              onPress={onBackToApp}
              style={withPress(styles.cta, colors.m3.focusRing)}
            >
              <Text style={styles.ctaText}>Voltar para o app</Text>
            </Pressable>
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={betaInvite ? "Quero testar o app" : "Criar conta grátis"} onPress={onStart} style={withPress(styles.cta, colors.m3.focusRing)}>
                <Text style={styles.ctaText}>{betaInvite ? "Quero testar o app" : "Criar conta"}</Text>
              </Pressable>
              {betaInvite ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel="Já tenho conta, entrar" onPress={onSignIn} style={withPress(styles.outlined, colors.m3.focusRing)}>
                  <Text style={styles.outlinedText}>Entrar</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerBrand}>IpêBook · Piripiri e Batalha, Piauí</Text>
        <View style={styles.footerLinks}>
          {onHelp ? (
            <Pressable accessibilityRole="link" accessibilityLabel="Ajuda e perguntas frequentes" onPress={onHelp}>
              <Text style={styles.footerLink}>Ajuda</Text>
            </Pressable>
          ) : null}
          {onTerms ? (
            <Pressable accessibilityRole="link" accessibilityLabel="Termos e privacidade" onPress={onTerms}>
              <Text style={styles.footerLink}>Termos e privacidade</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Instagram do IpêBook: @${INSTAGRAM_HANDLE}`}
            onPress={() => void Linking.openURL(INSTAGRAM_URL)}
            style={withPress(styles.instagramLink)}
          >
            <InstagramIcon size={20} color={colors.m3.primary} />
            <Text style={styles.footerLink}>{`@${INSTAGRAM_HANDLE}`}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Falar com a equipe: ${SUPPORT_EMAIL}`}
            onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          >
            <Text style={styles.footerLink}>{SUPPORT_EMAIL}</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    section: { gap: tokens.spacing[32] },
    sectionTitle: { ...tokens.typography.brandDisplayMd, color: colors.m3.onSurface },
    steps: { flexDirection: "row", gap: tokens.spacing[20] },
    step: {
      flex: 1,
      gap: tokens.spacing[8],
      padding: tokens.spacing[24],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    stepNumber: { width: tokens.spacing[40], height: tokens.spacing[40], borderRadius: tokens.radius.xl, alignItems: "center", justifyContent: "center", backgroundColor: colors.m3.primary },
    stepNumberText: { ...tokens.typography.titleMedium, color: colors.m3.onPrimary },
    stepTitle: { ...tokens.typography.titleBlock, color: colors.m3.onSurface },
    stepText: { ...tokens.typography.bodyLarge, color: colors.m3.onSurfaceVariant },
    safety: { flexDirection: "row", gap: tokens.spacing[48], padding: tokens.spacing[40], borderRadius: tokens.radius.xxl, backgroundColor: colors.m3.primaryContainer, alignItems: "center" },
    safetyText: { flex: 1, gap: tokens.spacing[12] },
    safetyTitle: { ...tokens.typography.displayLarge, color: colors.m3.onPrimaryContainer },
    safetyLead: { ...tokens.typography.bodyLarge, color: colors.m3.onPrimaryContainer },
    safetyList: { flex: 1, gap: tokens.spacing[16] },
    safetyItem: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12] },
    safetyItemText: { ...tokens.typography.bodyLarge, flex: 1, color: colors.m3.onPrimaryContainer },
    finalCta: { alignItems: "center", gap: tokens.spacing[24], paddingVertical: tokens.spacing[24] },
    finalTitle: { ...tokens.typography.brandDisplayMd, textAlign: "center", color: colors.m3.onSurface },
    finalActions: { flexDirection: "row", gap: tokens.spacing[16] },
    cta: { height: 52, paddingHorizontal: tokens.spacing[32], borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colors.m3.primary },
    ctaText: { ...tokens.typography.labelLarge, color: colors.m3.onPrimary },
    outlined: { height: 52, paddingHorizontal: tokens.spacing[32], borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.m3.outline },
    outlinedText: { ...tokens.typography.labelLarge, color: colors.m3.primary },
    footer: { gap: tokens.spacing[12], paddingTop: tokens.spacing[24], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.m3.outlineVariant },
    footerBrand: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
    footerLinks: { flexDirection: "row", gap: tokens.spacing[24], flexWrap: "wrap" },
    instagramLink: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[6] },
    footerLink: { ...tokens.typography.labelLarge, color: colors.m3.primary },
  });
}
