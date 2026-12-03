import { useMemo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/view/components/AppIcon";
import { withPress } from "@/view/pressFeedback";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useHydratedWindowWidth } from "@/view/useIsWideWeb";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";

export type WebVisitorHeaderProps = {
  wideWeb: boolean;
  onBackToWelcome: () => void;
  onSignIn?: () => void;
  onSignUp?: () => void;
};

/** Cabeçalho discreto para visitantes sem sessão na Web pública, permitindo voltar a `/bem-vindo` ou acessar conta. */
export function WebVisitorHeader({
  wideWeb,
  onBackToWelcome,
  onSignIn,
  onSignUp,
}: WebVisitorHeaderProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const width = useHydratedWindowWidth();
  const sideInset = wideWeb ? (width >= 960 ? WEB_GUTTER : tokens.spacing[16]) : tokens.spacing[16];
  const guardedBackToWelcome = useGuardedPress(onBackToWelcome);
  const guardedSignIn = useGuardedPress(onSignIn);
  const guardedSignUp = useGuardedPress(onSignUp);

  return (
    <View role="banner" testID="web-visitor-header" style={[styles.bar, wideWeb && styles.barWide, { paddingHorizontal: sideInset }]}>
      <View style={styles.inner}>
        <View style={styles.left}>
          {wideWeb ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="IpêBook, voltar para boas-vindas"
              onPress={guardedBackToWelcome}
              style={withPress(styles.brandLink, colors.m3.focusRing)}
            >
              <Text style={styles.brand}>IpêBook</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar para boas-vindas"
            onPress={guardedBackToWelcome}
            style={withPress(styles.backButton, colors.m3.focusRing)}
          >
            <AppIcon name="back" size={18} color={colors.m3.onSurface} />
            <Text style={styles.backText}>Boas-vindas</Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          {onSignIn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Entrar"
              onPress={guardedSignIn}
              style={withPress(styles.signInButton, colors.m3.focusRing)}
            >
              <AppIcon name="person" size={16} color={colors.m3.onSurface} />
              <Text style={styles.signInText}>Entrar</Text>
            </Pressable>
          ) : null}
          {wideWeb && onSignUp ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Criar conta"
              onPress={guardedSignUp}
              style={withPress(styles.signUpButton, colors.m3.focusRing)}
            >
              <Text style={styles.signUpText}>Criar conta</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  const webPointer = Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {};
  return StyleSheet.create({
    bar: {
      minHeight: 60,
      paddingVertical: tokens.spacing[6],
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.book.paperEdge,
      justifyContent: "center",
      width: "100%",
    },
    barWide: {
      height: 72,
      paddingVertical: 0,
    },
    inner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[12],
      width: "100%",
      maxWidth: WEB_MAX_WIDTH,
      alignSelf: "center",
    },
    left: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
      flexShrink: 1,
    },
    brandLink: {
      minHeight: tokens.accessibility.touchTarget,
      justifyContent: "center",
      paddingRight: tokens.spacing[4],
      ...webPointer,
    },
    brand: {
      ...tokens.typography.brandTitle,
      letterSpacing: tokens.letterSpacing.brandTight,
      color: colors.brandBrown,
    },
    backButton: {
      minHeight: tokens.accessibility.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      paddingHorizontal: tokens.spacing[14],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      ...webPointer,
    },
    backText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.m3.onSurface,
    },
    actions: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      flexShrink: 0,
    },
    signInButton: {
      minHeight: tokens.accessibility.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[6],
      paddingHorizontal: tokens.spacing[16],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      ...webPointer,
    },
    signInText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.m3.onSurface,
    },
    signUpButton: {
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[20],
      borderRadius: tokens.radius.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.m3.primary,
      ...webPointer,
    },
    signUpText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.m3.onPrimary,
    },
  });
}

export default WebVisitorHeader;
