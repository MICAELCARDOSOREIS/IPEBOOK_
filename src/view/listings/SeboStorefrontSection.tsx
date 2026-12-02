import { useMemo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { PublicProfile } from "@/model/entities/publicProfile";
import { isVerifiedSeboProfile } from "@/model/validators/storeSlugValidator";
import { AppIcon } from "@/view/components/AppIcon";
import { FilledButton } from "@/view/components/FilledButton";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { triggerHaptic } from "@/view/haptics";
import { withPress } from "@/view/pressFeedback";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";

/** Selo oficial de Sebo Parceiro exibido junto aos badges de identidade (Spec 146). */
export function SeboPartnerBadge({ tone = "wine" }: { tone?: "ipe" | "wine" } = {}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, false), [colors]);
  const isWine = tone === "wine";

  return (
    <View
      accessible
      style={[styles.partnerBadge, isWine && styles.partnerBadgeWine]}
      testID="sebo-partner-badge"
      accessibilityLabel="Sebo parceiro verificado"
    >
      <AppIcon name="shelf" size={14} color={isWine ? colors.cover.text : colors.ipe.onContainer} />
      <Text style={[styles.partnerBadgeText, isWine && styles.partnerBadgeTextWine]}>Sebo Parceiro</Text>
    </View>
  );
}

/** Cartão editorial com apresentação, endereço/ponto de retirada e horário do sebo parceiro. */
export function SeboStorefrontInfo({
  profile,
  wideWeb = false,
}: {
  profile: PublicProfile;
  wideWeb?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, wideWeb), [colors, wideWeb]);

  if (!isVerifiedSeboProfile(profile)) return null;

  const bio = profile.storeBio?.trim();
  const address = profile.storeAddress?.trim();
  const hours = profile.storeHours?.trim();

  if (!bio && !address && !hours) return null;

  return (
    <View style={styles.card} testID="sebo-storefront-info">
      {bio ? <Text style={styles.bioText}>{bio}</Text> : null}
      {address || hours ? (
        <View style={[styles.metaGrid, Boolean(bio) && styles.metaGridBorder]}>
          {address ? (
            <View style={styles.metaItem}>
              <View style={[styles.metaIconDot, styles.metaIconPlace]}>
                <AppIcon name="place" size={14} color={colors.nature.foliageDeep} />
              </View>
              <Text style={styles.metaValue}>{address}</Text>
            </View>
          ) : null}
          {hours ? (
            <View style={styles.metaItem}>
              <View style={[styles.metaIconDot, styles.metaIconHours]}>
                <AppIcon name="calendar" size={14} color={colors.book.leather} />
              </View>
              <Text style={styles.metaValue}>{hours}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export type SeboStorefrontActionsProps = {
  profile: PublicProfile;
  resolvedUserId: string;
  wideWeb: boolean;
  isOwnProfile: boolean;
  linkCopied: boolean;
  shareError: string | null;
  manualShareLink?: string;
  onShareWhatsApp?: () => void;
  onCopyLink?: () => void;
  onOpenProfile?: () => void;
  onCreateListing?: () => void;
  onEditProfile?: () => void;
};

/** Atalhos de dono da loja, compartilhamento no WhatsApp, cópia do link e acesso ao perfil completo. */
export function SeboStorefrontActions({
  profile,
  wideWeb,
  isOwnProfile,
  linkCopied,
  shareError,
  manualShareLink,
  onShareWhatsApp,
  onCopyLink,
  onOpenProfile,
  onCreateListing,
  onEditProfile,
}: SeboStorefrontActionsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, wideWeb), [colors, wideWeb]);
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;

  if (!isVerifiedSeboProfile(profile)) return null;

  const ownerSlug = profile.storeSlug?.trim();

  const shareQuickButtons = (
    <>
      {onShareWhatsApp ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Compartilhar vitrine de ${profile.name} no WhatsApp`}
          accessibilityHint="Abre o WhatsApp com o link direto desta vitrine"
          onPress={() => {
            if (isIos) triggerHaptic("light");
            onShareWhatsApp();
          }}
          style={withPress([styles.whatsappIconButton, iosGlass && styles.iosGlassButton])}
        >
          {iosGlass ? (
            <IosGlassBackdrop
              tintColor={colors.nature.sprout}
              isInteractive
              style={styles.iosGlassShape}
            />
          ) : null}
          <AppIcon name="whatsapp" size={18} color={colors.nature.foliageDeep} />
        </Pressable>
      ) : null}
      {onCopyLink ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copiar link da vitrine de ${profile.name}`}
          accessibilityHint="Copia o endereço desta loja para usar no Instagram ou WhatsApp"
          onPress={() => {
            if (isIos) triggerHaptic("light");
            onCopyLink();
          }}
          style={withPress([styles.iconActionButton, iosGlass && styles.iosGlassButton])}
        >
          {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassShape} /> : null}
          <AppIcon
            name={linkCopied ? "check" : "link"}
            size={18}
            color={linkCopied ? colors.nature.foliageDeep : colors.text}
          />
        </Pressable>
      ) : null}
    </>
  );

  const profileShortcutButton = onOpenProfile ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${profile.name}`}
      accessibilityHint="Abre avaliações, histórico e segurança deste perfil"
      onPress={() => {
        if (isIos) triggerHaptic("light");
        onOpenProfile();
      }}
      style={withPress([
        styles.compactButton,
        iosGlass && styles.iosGlassButton,
        (isOwnProfile || !wideWeb) && styles.ownerSecondaryHalf,
      ])}
    >
      {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassShape} /> : null}
      <AppIcon name="person" size={16} color={colors.text} />
      <Text numberOfLines={1} style={styles.compactButtonText}>Ver perfil</Text>
    </Pressable>
  ) : null;

  const shareFeedback = (
    <>
      {linkCopied ? (
        <View style={styles.feedbackFullRow}>
          <Text style={styles.feedbackSuccessText}>Link copiado!</Text>
          <Text accessibilityLiveRegion="polite" style={styles.feedbackSuccessText}>
            Link da vitrine copiado para compartilhar.
          </Text>
        </View>
      ) : null}
      {shareError ? (
        <View style={styles.feedbackFullRow}>
          <Text accessibilityRole="alert" style={styles.feedbackErrorText}>
            {shareError}
          </Text>
        </View>
      ) : null}
      {manualShareLink ? (
        <View style={styles.manualLinkBox}>
          <Text style={styles.manualLinkLabel}>Copie o endereço da vitrine:</Text>
          <Text selectable style={styles.manualLinkUrl}>{manualShareLink}</Text>
        </View>
      ) : null}
    </>
  );

  if (isOwnProfile) {
    return (
      <View style={styles.ownerActionsStack}>
        {ownerSlug ? (
          <View style={styles.ownerShowcaseBanner} testID="sebo-owner-banner">
            <View style={styles.ownerShowcaseTextCol}>
              <Text style={styles.ownerShowcaseTitle}>Sua vitrine pública no IpêBook</Text>
              <Text numberOfLines={1} selectable style={styles.ownerShowcaseUrl}>
                {`ipebook.app/sebo/${ownerSlug}`}
              </Text>
            </View>
            <View style={styles.ownerBannerQuickActions}>{shareQuickButtons}</View>
          </View>
        ) : null}

        <View style={styles.ownerButtonsRow}>
          {onCreateListing ? (
            <View style={styles.ownerPrimaryButtonWrap}>
              <FilledButton
                label="Anunciar livro"
                accessibilityLabel="Anunciar livro no seu sebo"
                backgroundColor={colors.cover.wine}
                textColor={colors.cover.text}
                onPress={onCreateListing}
              />
            </View>
          ) : null}
          {!ownerSlug ? shareQuickButtons : null}
          {onEditProfile || profileShortcutButton ? (
            <View style={styles.ownerSecondaryPair}>
              {onEditProfile ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Editar dados do sebo"
                  onPress={onEditProfile}
                  style={withPress([styles.compactButton, styles.ownerSecondaryHalf])}
                >
                  <AppIcon name="edit" size={16} color={colors.text} />
                  <Text numberOfLines={1} style={styles.compactButtonText}>Editar sebo</Text>
                </Pressable>
              ) : null}
              {profileShortcutButton}
            </View>
          ) : null}
        </View>

        {shareFeedback}
      </View>
    );
  }

  return (
    <>
      {profileShortcutButton}
      {shareQuickButtons}
      {shareFeedback}
    </>
  );
}

function createStyles(colors: ColorPalette, wideWeb: boolean) {
  return StyleSheet.create({
    partnerBadge: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 34,
      gap: tokens.spacing[4],
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[4],
      borderRadius: tokens.radius.full,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.ipe.container,
      borderWidth: 1,
      borderColor: colors.ipe.bloom,
    },
    partnerBadgeWine: {
      backgroundColor: colors.cover.wine,
      borderColor: colors.cover.wine,
    },
    partnerBadgeText: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.semiBold,
      fontWeight: tokens.fontWeight.bold,
      color: colors.ipe.onContainer,
    },
    partnerBadgeTextWine: {
      color: colors.cover.text,
    },
    card: {
      width: "100%",
      paddingTop: tokens.spacing[10],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.book.paperEdge,
      gap: tokens.spacing[8],
    },
    bioText: {
      ...tokens.typography.bodyMedium,
      fontSize: 14,
      color: colors.text,
      lineHeight: 20,
    },
    metaGrid: {
      flexDirection: wideWeb ? "row" : "column",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
    },
    metaGridBorder: {
      paddingTop: tokens.spacing[2],
    },
    metaItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      ...(wideWeb ? { marginRight: tokens.spacing[14] } : {}),
    },
    metaIconDot: {
      width: 26,
      height: 26,
      borderRadius: tokens.radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    metaIconPlace: {
      backgroundColor: colors.nature.sprout,
    },
    metaIconHours: {
      backgroundColor: colors.book.pageCard,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    metaValue: {
      ...tokens.typography.footnote,
      fontSize: 13,
      color: colors.text,
      fontFamily: fontFamily.medium,
      lineHeight: 18,
      flexShrink: 1,
    },
    ownerShowcaseBanner: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[10],
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[10],
      borderRadius: tokens.radius.medium,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: `${colors.cover.wine}45`,
      ...iosNeutralCardStyle(colors),
    },
    ownerShowcaseTextCol: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    ownerShowcaseTitle: {
      ...tokens.typography.labelSmall,
      fontFamily: fontFamily.semiBold,
      color: colors.cover.wine,
    },
    ownerShowcaseUrl: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.medium,
      color: colors.text,
    },
    ownerBannerQuickActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      flexShrink: 0,
    },
    ownerActionsStack: {
      width: "100%",
      gap: tokens.spacing[10],
    },
    ownerButtonsRow: {
      flexDirection: wideWeb ? "row" : "column",
      alignItems: wideWeb ? "center" : "stretch",
      gap: tokens.spacing[8],
    },
    ownerPrimaryButtonWrap: {
      ...(wideWeb ? { minWidth: 184 } : { width: "100%" }),
    },
    ownerSecondaryPair: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      ...(wideWeb ? {} : { width: "100%" }),
    },
    ownerSecondaryHalf: {
      ...(wideWeb ? {} : { flex: 1 }),
    },
    whatsappIconButton: {
      width: tokens.accessibility.touchTarget,
      height: tokens.accessibility.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: tokens.radius.full,
      borderWidth: 1,
      borderColor: colors.nature.foliage,
      backgroundColor: colors.nature.sprout,
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    iconActionButton: {
      width: tokens.accessibility.touchTarget,
      height: tokens.accessibility.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: tokens.radius.full,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.m3.surfaceContainerLow,
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    compactButton: {
      minHeight: Platform.OS === "web" ? tokens.accessibility.touchTarget : 46,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[6],
      borderRadius: tokens.radius.full,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.m3.surfaceContainerLow,
      paddingHorizontal: tokens.spacing[14],
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    iosGlassButton: {
      backgroundColor: "transparent",
      borderColor: "transparent",
      overflow: "hidden",
    },
    iosGlassShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.full,
    },
    compactButtonText: {
      ...tokens.typography.labelLarge,
      fontSize: 13,
      color: colors.text,
      fontFamily: fontFamily.semiBold,
      fontWeight: tokens.fontWeight.semiBold,
    },
    feedbackFullRow: {
      width: "100%",
      alignItems: "center",
    },
    feedbackSuccessText: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.semiBold,
      color: colors.nature.foliageDeep,
      textAlign: "center",
      lineHeight: 18,
    },
    feedbackErrorText: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.semiBold,
      color: colors.error,
      textAlign: "center",
      lineHeight: 18,
    },
    manualLinkBox: {
      width: "100%",
      maxWidth: 460,
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.medium,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.m3.surfaceContainerLow,
      gap: tokens.spacing[4],
    },
    manualLinkLabel: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
      fontFamily: fontFamily.semiBold,
    },
    manualLinkUrl: {
      ...tokens.typography.footnote,
      color: colors.text,
      fontFamily: fontFamily.medium,
    },
  });
}
