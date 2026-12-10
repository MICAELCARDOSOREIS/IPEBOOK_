import { memo, useRef, useState } from "react";
import { type FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { Book, BookModality } from "@/model/entities/book";
import { AppIcon } from "@/view/components/AppIcon";
import { CatalogBookCard } from "@/view/components/CatalogBookCard";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { IpeMark } from "@/view/components/IpeMark";
import { triggerHaptic } from "@/view/haptics";
import { withPress } from "@/view/pressFeedback";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useHydratedWindowWidth, WIDE_WEB_MIN_WIDTH } from "@/view/useIsWideWeb";

export const MODALITY_PLURAL = {
  sale: "livros à venda",
  trade: "livros para troca",
  donation: "livros para doação",
} as const;

const carouselStylesCache = new WeakMap<ColorPalette, ReturnType<typeof createStyles>>();
function getCarouselStyles(colors: ColorPalette) {
  let cached = carouselStylesCache.get(colors);
  if (!cached) {
    cached = createStyles(colors);
    carouselStylesCache.set(colors, cached);
  }
  return cached;
}

const CAROUSEL_ITEM_WIDTH = 168;
const CAROUSEL_ITEM_GAP = tokens.spacing[12];
const CAROUSEL_ITEM_STRIDE = CAROUSEL_ITEM_WIDTH + CAROUSEL_ITEM_GAP;
export const CAROUSEL_MAX_ITEMS = 4;

export function carouselOffsetFor(index: number): number {
  return index * CAROUSEL_ITEM_STRIDE;
}

export type CatalogCarouselProps = {
  title: string;
  displayTitle?: string;
  badgeText?: string;
  books: readonly Book[];
  verifiedSeboIds?: ReadonlySet<string>;
  onNavigateToBookDetail?: (bookId: string) => void;
  onViewMore: () => void;
  viewMoreLabel: string;
  viewMoreButtonText?: string;
};

/**
 * Seção destacada da Home (Figma `02.01 · Início`, `02.02 · Explorar por seção`).
 */
function CatalogCarouselComponent({
  title,
  displayTitle,
  badgeText,
  books,
  verifiedSeboIds,
  onNavigateToBookDetail,
  onViewMore,
  viewMoreLabel,
  viewMoreButtonText = "Ver mais",
}: CatalogCarouselProps) {
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Book> | null>(null);
  const lastIndex = Math.max(0, books.length - 1);
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const styles = getCarouselStyles(colors);
  const windowWidth = useHydratedWindowWidth();
  const wideWeb = Platform.OS === "web" && windowWidth >= WIDE_WEB_MIN_WIDTH;
  const compactWeb = Platform.OS === "web" && windowWidth > 0 && windowWidth <= 390;
  const guardedNavigateToBookDetail = useGuardedPress((id: string) => onNavigateToBookDetail?.(id));

  function goTo(nextIndex: number) {
    const clamped = Math.max(0, Math.min(nextIndex, lastIndex));
    setIndex(clamped);
    listRef.current?.scrollToOffset?.({ offset: carouselOffsetFor(clamped), animated: true });
  }

  return (
    <View style={styles.carouselSection} testID={`carousel-${title}`}>
      <View style={styles.carouselHeader}>
        <View style={styles.carouselTitleGroup}>
          <Text
            accessibilityRole="header"
            accessibilityLabel={Platform.OS === "web" ? (displayTitle ?? title) : title}
            numberOfLines={compactWeb ? undefined : 1}
            style={styles.carouselTitle}
          >
            {displayTitle ?? title}
          </Text>
          {badgeText ? (
            <View style={styles.carouselBadge}>
              <Text style={styles.carouselBadgeText}>{badgeText}</Text>
            </View>
          ) : null}
        </View>
        {wideWeb ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Item anterior de ${title}`}
            accessibilityState={{ disabled: index <= 0 }}
            disabled={index <= 0}
            onPress={() => goTo(index - 1)}
            style={withPress([styles.carouselNavButton, styles.carouselNavButtonLeft])}
          >
            <Text style={styles.carouselNavText}>‹</Text>
          </Pressable>
        )}
        {wideWeb ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Próximo item de ${title}`}
            accessibilityState={{ disabled: index >= lastIndex }}
            disabled={index >= lastIndex}
            onPress={() => goTo(index + 1)}
            style={withPress([styles.carouselNavButton, styles.carouselNavButtonRight])}
          >
            <Text style={styles.carouselNavText}>›</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={viewMoreLabel}
          onPress={() => {
            if (isIos) triggerHaptic("light");
            onViewMore();
          }}
          style={withPress([styles.viewMoreButton, isIos && (iosGlass ? styles.iosViewMoreGlass : styles.iosViewMoreOpaque)])}
        >
          {iosGlass ? <IosGlassBackdrop isInteractive style={{ borderRadius: tokens.radius.full }} /> : null}
          <Text style={[styles.viewMoreText, isIos && styles.iosViewMoreText]}>{viewMoreButtonText}</Text>
          <AppIcon name="chevronRight" size={16} color={isIos ? colors.action : colors.m3.primary} />
        </Pressable>
      </View>
      {wideWeb ? (
        <View style={styles.booksGridContainerWide}>
          {books.map((item) => (
            <View key={item.id} style={styles.booksGridCellWide}>
              <CatalogBookCard
                book={item}
                wide
                compactWeb={compactWeb}
                isSebo={Boolean(verifiedSeboIds?.has(item.ownerId))}
                onPress={guardedNavigateToBookDetail}
              />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.booksGridContainer}>
          {Array.from({ length: Math.ceil(books.length / 2) }, (_, rowIndex) => {
            const pair = books.slice(rowIndex * 2, rowIndex * 2 + 2);
            return (
              <View key={pair.map((b) => b.id).join("-")} style={styles.booksGridRow}>
                {pair.map((item) => (
                  <View key={item.id} style={styles.booksGridCell}>
                    <CatalogBookCard
                      book={item}
                      compactWeb={compactWeb}
                      isSebo={Boolean(verifiedSeboIds?.has(item.ownerId))}
                      onPress={guardedNavigateToBookDetail}
                    />
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      )}
      {wideWeb ? null : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Explorar catálogo completo de ${title}`}
        onPress={onViewMore}
        style={withPress([
          styles.viewMoreBottomButton,
          isIos && (iosGlass ? styles.iosGlassCard : styles.iosOpaqueCard),
        ])}
      >
        {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassCardShape} /> : null}
        <View style={styles.viewMoreBottomIconBox}>
          <AppIcon name="search" size={22} color={colors.nature.foliageDeep} />
        </View>
        <View style={styles.viewMoreBottomTextBox}>
          <Text style={styles.viewMoreBottomTitle}>
            {viewMoreButtonText === "Ver mais" ? "Ver mais no Explorar" : viewMoreButtonText}
          </Text>
          <Text style={styles.viewMoreBottomSubtitle}>
            Consulte todos os livros disponíveis em Piripiri
          </Text>
        </View>
        <View style={styles.viewMoreBottomChevronBox}>
          <AppIcon name="chevronRight" size={22} color={colors.nature.foliageDeep} />
        </View>
      </Pressable>
      )}
    </View>
  );
}

export const CatalogCarousel = memo(CatalogCarouselComponent);
CatalogCarousel.displayName = "CatalogCarousel";

export type HomeShortcutsSectionProps = {
  wideWeb: boolean;
  donationSummary: string;
  onNavigateToSearch: (filter?: { modality?: BookModality; neighborhood?: string }) => void;
  onNavigateToHelp?: () => void;
};

/**
 * Atalhos comunitários na parte inferior da Home (grade 3 colunas na web larga ou banner de doações no celular).
 */
export function HomeShortcutsSection({
  wideWeb,
  donationSummary,
  onNavigateToSearch,
  onNavigateToHelp,
}: HomeShortcutsSectionProps) {
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const styles = getCarouselStyles(colors);
  const [isBannerHovered, setIsBannerHovered] = useState(false);

  if (wideWeb) {
    return (
      <View style={styles.shortcuts}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Doações da semana: ${donationSummary}`}
          onPress={() => onNavigateToSearch({ modality: "donation" })}
          style={withPress(styles.shortcut)}
        >
          <View style={[styles.shortcutIconBadge, { backgroundColor: colors.badge.donation.background }]}>
            <AppIcon name="bookmark" size={24} color={colors.badge.donation.text} />
          </View>
          <View style={styles.shortcutText}>
            <Text style={styles.shortcutTitle}>Doações da semana</Text>
            <Text style={styles.shortcutBody}>{donationSummary}</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Troque o que já leu"
          onPress={() => onNavigateToSearch({ modality: "trade" })}
          style={withPress(styles.shortcut)}
        >
          <View style={[styles.shortcutIconBadge, { backgroundColor: colors.badge.trade.background }]}>
            <AppIcon name="swap" size={24} color={colors.badge.trade.text} />
          </View>
          <View style={styles.shortcutText}>
            <Text style={styles.shortcutTitle}>Troque o que já leu</Text>
            <Text style={styles.shortcutBody}>
              Proponha uma troca direto pelo chat, sem intermediários.
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Encontro recomendado: Locais públicos sugeridos e avaliação depois de cada troca"
          disabled={!onNavigateToHelp}
          onPress={() => onNavigateToHelp?.()}
          style={withPress(styles.shortcut)}
        >
          <View style={[styles.shortcutIconBadge, { backgroundColor: colors.badge.sale.background }]}>
            <AppIcon name="checkCircle" size={24} color={colors.badge.sale.text} />
          </View>
          <View style={styles.shortcutText}>
            <Text style={styles.shortcutTitle}>Encontro recomendado</Text>
            <Text style={styles.shortcutBody}>
              Locais públicos sugeridos e avaliação depois de cada troca.
            </Text>
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Doações da semana: ${donationSummary}`}
      onHoverIn={() => setIsBannerHovered(true)}
      onHoverOut={() => setIsBannerHovered(false)}
      onPress={() => onNavigateToSearch({ modality: "donation" })}
      style={({ pressed }) => [
        styles.donationBanner,
        iosGlass && styles.iosGlassBanner,
        isBannerHovered && styles.donationBannerHovered,
        pressed && styles.donationBannerPressed,
      ]}
    >
      {iosGlass ? (
        <IosGlassBackdrop
          tintColor={colors.ipe.bloom}
          isInteractive
          style={styles.iosGlassCardShape}
        />
      ) : null}
      <View style={styles.donationBannerIconBox}>
        <AppIcon name="bookmark" size={22} color={colors.ipe.onContainer} />
      </View>
      <View style={styles.donationBannerTextBox}>
        <Text style={styles.donationBannerTitle}>Doações da semana</Text>
        <Text style={styles.donationBannerSubtitle}>{donationSummary}</Text>
      </View>
      <View style={[styles.donationBannerChevronBox, isBannerHovered && styles.donationBannerChevronBoxHovered]}>
        <AppIcon name="chevronRight" size={22} color={colors.ipe.onContainer} />
      </View>
    </Pressable>
  );
}

export type HomeEmptyCatalogSectionProps = {
  carouselDisplayTitle: string;
  hasAnyBooks: boolean;
  isOnline?: boolean;
  isSpecificNeighborhood: boolean;
  effectiveNeighborhood: string;
  selectedModality: BookModality | "all";
  onExploreAllPiripiri: () => void;
  onChangeNeighborhood: () => void;
  onResetModality?: () => void;
  onRetry?: () => void;
};

/**
 * Estado vazio da estante na Home (com ações para explorar toda Piripiri ou trocar de local).
 */
export function HomeEmptyCatalogSection({
  carouselDisplayTitle,
  hasAnyBooks,
  isOnline = true,
  isSpecificNeighborhood,
  effectiveNeighborhood,
  selectedModality,
  onExploreAllPiripiri,
  onChangeNeighborhood,
  onResetModality,
  onRetry,
}: HomeEmptyCatalogSectionProps) {
  const { colors } = useTheme();
  const styles = getCarouselStyles(colors);

  const isOfflineWithoutCache = !isOnline && !hasAnyBooks;
  const isFilteredByModalityOnly =
    hasAnyBooks && !isSpecificNeighborhood && selectedModality !== "all";

  const titleText = isOfflineWithoutCache
    ? "Você está sem internet"
    : hasAnyBooks && isSpecificNeighborhood
      ? `Ainda não há ${selectedModality === "all" ? "livros" : MODALITY_PLURAL[selectedModality]} no ${effectiveNeighborhood}.`
      : isFilteredByModalityOnly
        ? `Ainda não há ${MODALITY_PLURAL[selectedModality]} em Piripiri.`
        : "Ainda não há livros por aqui.";

  const bodyText = isOfflineWithoutCache
    ? "Conecte-se à internet para carregar os livros disponíveis em Piripiri."
    : hasAnyBooks && isSpecificNeighborhood
      ? "Seja a primeira pessoa a fazer a estante circular neste local ou explore livros em toda Piripiri."
      : isFilteredByModalityOnly
        ? "Explore todas as modalidades disponíveis na estante comunitária."
        : "Quando houver livros disponíveis, eles aparecerão neste espaço.";

  const showExploreAll = hasAnyBooks && isSpecificNeighborhood;
  const showChangeNeighborhood = hasAnyBooks && isSpecificNeighborhood;
  const showResetModality = isFilteredByModalityOnly && Boolean(onResetModality);
  const showRetry = isOfflineWithoutCache && Boolean(onRetry);
  const hasActions = showExploreAll || showChangeNeighborhood || showResetModality || showRetry;

  return (
    <View style={styles.empty}>
      <Text accessibilityRole="header" style={styles.carouselTitle}>{carouselDisplayTitle}</Text>
      <View testID="home-empty-catalog-card" style={styles.emptyCard}>
        <View style={styles.emptyIpeContainer}>
          <IpeMark size={56} />
        </View>
        <Text style={styles.emptyTitle}>{titleText}</Text>
        <Text style={styles.body}>{bodyText}</Text>
        {hasActions ? (
          <View style={styles.emptyActionsRow}>
            {showExploreAll ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver livros em toda Piripiri"
                onPress={onExploreAllPiripiri}
                style={withPress(styles.emptyPrimaryButton)}
              >
                <AppIcon name="search" size={18} color={colors.m3.onPrimary} />
                <Text style={styles.emptyPrimaryButtonText}>Explorar toda Piripiri</Text>
              </Pressable>
            ) : null}
            {showChangeNeighborhood ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Selecionar outro local"
                onPress={onChangeNeighborhood}
                style={withPress(styles.emptySecondaryButton)}
              >
                <AppIcon name="place" size={16} color={colors.m3.onSurfaceVariant} />
                <Text style={styles.emptySecondaryButtonText}>Trocar local</Text>
              </Pressable>
            ) : null}
            {showResetModality ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver todas as modalidades"
                onPress={onResetModality}
                style={withPress(styles.emptyPrimaryButton)}
              >
                <Text style={styles.emptyPrimaryButtonText}>Ver todos os livros</Text>
              </Pressable>
            ) : null}
            {showRetry ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tentar novamente carregar o catálogo"
                onPress={onRetry}
                style={withPress(styles.emptyPrimaryButton)}
              >
                <Text style={styles.emptyPrimaryButtonText}>Tentar novamente</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    donationBanner: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: tokens.spacing[16],
      paddingVertical: tokens.spacing[14],
      minHeight: tokens.spacing[64],
      gap: tokens.spacing[12],
      marginBottom: tokens.spacing[12],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.ipe.bloom,
      borderWidth: 1,
      borderColor: "rgba(69, 26, 3, 0.08)",
      elevation: 2,
      shadowColor: colors.ipe.trunk,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
      ...(Platform.OS === "web"
        ? ({ cursor: "pointer", userSelect: "none", } as never)
        : {}),
    },
    donationBannerHovered: { transform: [{ scale: 1.01 }], elevation: 4, shadowOpacity: 0.18, shadowRadius: 12, },
    donationBannerPressed: { transform: [{ scale: 0.985 }], opacity: 0.92, },
    donationBannerIconBox: {
      width: tokens.spacing[40],
      height: tokens.spacing[40],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.ipe.petalSoft,
      justifyContent: "center",
      alignItems: "center",
      elevation: 1,
      shadowColor: colors.ipe.trunk,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
    },
    donationBannerTextBox: { flex: 1, gap: tokens.spacing[2], },
    donationBannerTitle: { fontFamily: tokens.fontFamily.brand, fontSize: 16, lineHeight: 22, fontWeight: tokens.fontWeight.bold, color: colors.ipe.onContainer, },
    donationBannerSubtitle: { fontFamily: tokens.fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.ipe.onContainer, opacity: 0.88, },
    donationBannerChevronBox: { width: tokens.spacing[28], height: tokens.spacing[28], borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", },
    donationBannerChevronBoxHovered: { transform: [{ translateX: 2 }], },
    carouselSection: { marginBottom: tokens.spacing[12] },
    carouselHeader: { position: "relative", flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: tokens.spacing[16], gap: Platform.OS === "ios" ? tokens.spacing[6] : 0 },
    carouselTitleGroup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: Platform.OS === "ios" ? tokens.spacing[6] : tokens.spacing[8], marginRight: Platform.OS === "ios" ? 0 : tokens.spacing[8], },
    carouselTitle: {
      flexShrink: 1,
      ...tokens.typography.brandTitle,
      ...(Platform.OS === "ios" ? { fontSize: 19, lineHeight: 25 } : null),
      color: colors.brandBrown,
    },
    carouselBadge: {
      flexShrink: 0,
      paddingHorizontal: Platform.OS === "ios" ? tokens.spacing[6] : tokens.spacing[8],
      paddingVertical: 2,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      alignSelf: "center",
    },
    carouselBadgeText: { ...tokens.typography.labelSmall, fontSize: 12, fontWeight: tokens.fontWeight.medium, color: colors.m3.onSurfaceVariant, },
    viewMoreButton: {
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[4],
      minHeight: 38,
      paddingHorizontal: tokens.spacing[14],
      paddingVertical: tokens.spacing[6],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      justifyContent: "center",
    },
    viewMoreText: { ...tokens.typography.labelLarge, color: colors.m3.primary, },
    iosViewMoreGlass: {
      minHeight: 44,
      paddingHorizontal: tokens.spacing[12],
      borderCurve: "continuous",
      overflow: "hidden",
      backgroundColor: "transparent",
      borderColor: "transparent",
    },
    iosViewMoreOpaque: {
      minHeight: 44,
      paddingHorizontal: tokens.spacing[12],
      borderCurve: "continuous",
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderColor: colors.m3.outlineVariant,
    },
    iosViewMoreText: {
      color: colors.action,
    },
    carouselRow: { position: "relative", marginHorizontal: -tokens.spacing[16], },
    carouselNavButton: {
      position: "absolute",
      top: 0,
      zIndex: 2,
      width: tokens.accessibility.touchTarget,
      height: tokens.accessibility.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      opacity: 0,
    },
    carouselNavButtonLeft: { left: 0 },
    carouselNavButtonRight: { left: tokens.accessibility.touchTarget },
    carouselNavText: { ...tokens.typography.titleBar, color: colors.action, fontWeight: tokens.fontWeight.bold },
    shortcuts: { flexDirection: "row", gap: tokens.spacing[24] },
    shortcut: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[16],
      padding: tokens.spacing[20],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    shortcutIconBadge: {
      width: 48,
      height: 48,
      borderRadius: tokens.radius.medium,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    shortcutText: { flex: 1, gap: tokens.spacing[4] },
    shortcutTitle: { ...tokens.typography.brandCardTitle, color: colors.brandBrown },
    shortcutBody: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
    iosOpaqueCard: {
      borderRadius: tokens.radius.xl,
      borderCurve: "continuous",
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderColor: tokens.ios.separator,
    },
    iosGlassCard: {
      borderRadius: tokens.radius.xl,
      borderCurve: "continuous",
      backgroundColor: "transparent",
      borderColor: "transparent",
      overflow: "hidden",
    },
    iosGlassBanner: {
      borderRadius: tokens.radius.xl,
      borderCurve: "continuous",
      backgroundColor: "transparent",
      borderColor: "transparent",
      overflow: "hidden",
    },
    iosGlassCardShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.xl,
      overflow: "hidden",
    },
    booksGridContainer: { flexDirection: "column", gap: tokens.spacing[14], },
    booksGridRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "stretch", },
    booksGridContainerWide: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: tokens.spacing[24], width: "100%" },
    booksGridCell: { width: "48.2%", flexDirection: "column", alignSelf: "stretch", },
    booksGridCellWide: { flex: 1, flexBasis: 240, minWidth: 200, flexDirection: "column", },
    viewMoreBottomButton: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      minHeight: tokens.spacing[64],
      paddingHorizontal: tokens.spacing[16],
      paddingVertical: tokens.spacing[14],
      gap: tokens.spacing[12],
      marginTop: tokens.spacing[16],
      marginBottom: 0,
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
      elevation: 2,
      shadowColor: colors.ipe.trunk,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    viewMoreBottomIconBox: {
      width: tokens.spacing[40],
      height: tokens.spacing[40],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.nature.sprout,
      alignItems: "center",
      justifyContent: "center",
      elevation: 1,
      shadowColor: colors.ipe.trunk,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
    },
    viewMoreBottomTextBox: { flex: 1, gap: tokens.spacing[2] },
    viewMoreBottomTitle: { fontFamily: tokens.fontFamily.brand, fontSize: 16, lineHeight: 22, fontWeight: tokens.fontWeight.bold, color: colors.m3.onSurface, },
    viewMoreBottomSubtitle: { fontFamily: tokens.fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.m3.onSurfaceVariant, },
    viewMoreBottomChevronBox: { width: tokens.spacing[28], height: tokens.spacing[28], borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", },
    empty: { gap: tokens.spacing[12], marginBottom: tokens.spacing[24] },
    emptyCard: {
      width: "100%",
      backgroundColor: colors.book.pageCard,
      borderRadius: tokens.radius.card,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
      paddingVertical: tokens.spacing[24],
      paddingHorizontal: tokens.spacing[24],
      gap: tokens.spacing[12],
      alignItems: "center",
    },
    emptyIpeContainer: {
      width: 72,
      height: 72,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.ipe.container,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: tokens.spacing[4],
    },
    emptyActionsRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: tokens.spacing[12], marginTop: tokens.spacing[8], alignItems: "center", },
    emptyPrimaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[8],
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[20],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.primary,
    },
    emptyPrimaryButtonText: { ...tokens.typography.labelLarge, color: colors.m3.onPrimary, fontWeight: tokens.fontWeight.semiBold },
    emptySecondaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[6],
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[18],
      borderRadius: tokens.radius.full,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
      backgroundColor: colors.m3.surfaceContainerLowest,
    },
    emptySecondaryButtonText: { ...tokens.typography.labelLarge, color: colors.m3.onSurfaceVariant, fontWeight: tokens.fontWeight.medium },
    emptyTitle: { ...tokens.typography.titleMedium, fontFamily: fontFamily.semiBold, color: colors.m3.onSurface, lineHeight: tokens.lineHeight[24], textAlign: "center" },
    body: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant, lineHeight: tokens.lineHeight[20], textAlign: "center", maxWidth: 440 },
  });
}
