import { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/view/components/AppIcon";
import { triggerHaptic } from "@/view/haptics";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";

export type HomeFloatingAddButtonProps = {
  onPress: () => void;
  testID?: string;
};

export const FLOATING_ADD_BUTTON_SIZE = 56;
export const IOS_FLOATING_ADD_BUTTON_SIZE = 54;

export function getFloatingAddButtonBottom(insetBottom: number, isIos: boolean): number {
  const navBarPaddingBottom = insetBottom > 0 ? insetBottom + tokens.spacing[8] : tokens.spacing[12];
  const navBarDockHeight = 80;
  return isIos
    ? Math.max(tokens.spacing[16], insetBottom - (IOS_FLOATING_ADD_BUTTON_SIZE + 4))
    : navBarPaddingBottom + navBarDockHeight + tokens.spacing[12];
}

/**
 * Botão Flutuante de Anunciar Livro (FAB Material 3 - Estilo Ipêbook)
 * Renderizado no canto inferior direito das abas principais (Início, Explorar e Estante) em telas móveis, acima do dock.
 */
export function HomeFloatingAddButton({
  onPress,
  testID = "home-floating-add-button",
}: HomeFloatingAddButtonProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const isIos = Platform.OS === "ios";
  const reduceTransparency = useOpaqueIosSurfaces();
  const iosGlass = isIos && !reduceTransparency;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isHovered, setIsHovered] = useState(false);

  const bottom = getFloatingAddButtonBottom(insets.bottom, isIos);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Anunciar livro"
      android_ripple={Platform.OS === "android" ? { color: colors.m3.onPrimaryContainer, borderless: false } : undefined}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
      onPress={() => {
        if (isIos) triggerHaptic("light");
        onPress();
      }}
      style={({ pressed }) => [
        styles.floatingChatButton,
        isIos && (iosGlass ? styles.iosGlassButton : styles.iosOpaqueButton),
        { bottom },
        isHovered && styles.floatingChatButtonHovered,
        pressed && styles.floatingChatButtonPressed,
      ]}
    >
      {iosGlass ? (
        <IosGlassBackdrop isInteractive style={styles.iosGlassShape} />
      ) : null}
      <AppIcon name="add" size={isIos ? 26 : 24} color={isIos ? colors.m3.onSurface : colors.m3.onPrimaryContainer} />
    </Pressable>
  );
}

function createStyles(colors: ColorPalette) {
  const isWeb = Platform.OS === "web";
  const webFabBg =
    colors.surface === "#FCFAF5" ? "rgba(235, 244, 236, 0.92)" : "rgba(39, 66, 44, 0.90)";

  return StyleSheet.create({
    floatingChatButton: {
      position: "absolute",
      right: Platform.OS === "ios" ? 6 : tokens.spacing[16],
      width: Platform.OS === "ios" ? IOS_FLOATING_ADD_BUTTON_SIZE : FLOATING_ADD_BUTTON_SIZE,
      height: Platform.OS === "ios" ? IOS_FLOATING_ADD_BUTTON_SIZE : FLOATING_ADD_BUTTON_SIZE,
      borderRadius: tokens.radius.card,
      backgroundColor: isWeb ? webFabBg : colors.m3.primaryContainer,
      alignItems: "center",
      justifyContent: "center",
      elevation: 6,
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      zIndex: 90,
      ...(isWeb
        ? ({
            cursor: "pointer",
            userSelect: "none",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
          } as never)
        : {}),
    },
    floatingChatButtonHovered: {
      transform: [{ scale: 1.05 }],
      elevation: 8,
      shadowOpacity: 0.26,
      shadowRadius: 12,
    },
    floatingChatButtonPressed: {
      transform: [{ scale: 0.94 }],
      opacity: 0.9,
    },
    iosGlassButton: {
      borderRadius: tokens.radius.full,
      borderWidth: 0,
      backgroundColor: "transparent",
      elevation: 0,
      shadowOpacity: 0,
    },
    iosOpaqueButton: {
      borderRadius: tokens.radius.full,
      borderWidth: 1,
      backgroundColor: colors.m3.surfaceContainer,
      borderColor: colors.m3.outlineVariant,
    },
    iosGlassShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.full,
      overflow: "hidden",
    },
  });
}
