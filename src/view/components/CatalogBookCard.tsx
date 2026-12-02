import { memo, useRef, useState } from "react";
import { type GestureResponderEvent, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { Book, BookModality } from "@/model/entities/book";
import { formatBookLocation } from "@/model/entities/location";
import { AppIcon } from "@/view/components/AppIcon";
import { BookCover } from "@/view/components/BookCover";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { formatPrice } from "@/view/formatPrice";
import { triggerHaptic } from "@/view/haptics";
import { isMainTabsSwipeActive } from "@/view/mainTabsState";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { getTouchOrigin, isDragPressRelease, type TouchOrigin } from "@/view/useGuardedPress";

export type CatalogBookCardProps = {
  book: Book;
  onPress: (bookId: string) => void;
  /** Layout amplo com borda interna ao redor da capa colorido (usado na grade desktop da Home). */
  wide?: boolean;
  /** Empilha local e status em telas muito estreitas (<= 390 px). */
  compactWeb?: boolean;
  /** Destaca livros publicados por um sebo parceiro verificado (Spec 146). */
  isSebo?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  tradePriceLabel?: string;
  formatBoxLabel?: (volumes?: number) => string;
};

function createModalityTag(colors: ColorPalette): Record<BookModality, { background: string; text: string; label: string }> {
  return {
    sale: { ...colors.badge.sale, label: "Venda" },
    trade: { ...colors.badge.trade, label: "Troca" },
    donation: { ...colors.badge.donation, label: "Doação" },
  };
}

const cardStylesCache = new WeakMap<ColorPalette, ReturnType<typeof createStyles>>();
function getCardStyles(colors: ColorPalette) {
  let cached = cardStylesCache.get(colors);
  if (!cached) {
    cached = createStyles(colors);
    cardStylesCache.set(colors, cached);
  }
  return cached;
}

const modalityTagCache = new WeakMap<ColorPalette, ReturnType<typeof createModalityTag>>();
function getModalityTag(colors: ColorPalette) {
  let cached = modalityTagCache.get(colors);
  if (!cached) {
    cached = createModalityTag(colors);
    modalityTagCache.set(colors, cached);
  }
  return cached;
}

function defaultBoxLabel(volumes?: number): string {
  return volumes ? `Box (${volumes} vols)` : "Box";
}

/** Card editorial de livro do catálogo IpêBook (capa destacada por modalidade, preço, local e disponibilidade). */
function CatalogBookCardComponent({
  book,
  onPress,
  wide = false,
  compactWeb = false,
  isSebo = false,
  accessibilityLabel,
  accessibilityHint,
  tradePriceLabel = "Para troca",
  formatBoxLabel = defaultBoxLabel,
}: CatalogBookCardProps) {
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const styles = getCardStyles(colors);
  const tag = getModalityTag(colors)[book.modality];
  const [isHovered, setIsHovered] = useState(false);
  const pressOriginRef = useRef<TouchOrigin | null>(null);

  const priceText =
    book.modality === "sale" && book.price != null
      ? formatPrice(book.price)
      : book.modality === "donation"
        ? "Gratuito"
        : tradePriceLabel;

  const statusTone =
    book.status === "reserved"
      ? { background: colors.badge.reserved.background, text: colors.badge.reserved.text, label: "Reservado" }
      : book.status === "paused"
        ? { background: colors.badge.paused.background, text: colors.badge.paused.text, label: "Pausado" }
        : { background: colors.nature.sprout, text: colors.nature.foliageDeep, label: "Disponível" };

  const defaultLabel = `Ver detalhe de ${book.title}, ${book.author}${book.neighborhood ? ` em ${book.neighborhood}` : ""}${isSebo ? ", de sebo parceiro" : ""}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? defaultLabel}
      accessibilityHint={accessibilityHint}
      onPressIn={(event: GestureResponderEvent) => {
        pressOriginRef.current = getTouchOrigin(event);
      }}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
      onPress={(event: GestureResponderEvent) => {
        const origin = pressOriginRef.current;
        pressOriginRef.current = null;
        if (isMainTabsSwipeActive() || isDragPressRelease(origin, event)) {
          return;
        }
        if (isIos) triggerHaptic("light");
        onPress(book.id);
      }}
      style={({ pressed }) => [
        styles.card,
        isIos && (iosGlass ? styles.iosGlassCard : styles.iosOpaqueCard),
        wide && styles.cardWide,
        isHovered && styles.cardHovered,
        pressed && styles.cardPressed,
      ]}
    >
      {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassCardShape} /> : null}
      <View
        style={[
          styles.coverArea,
          isIos && styles.iosCoverArea,
          wide && styles.coverAreaWide,
          { backgroundColor: tag.background },
        ]}
      >
        <View style={styles.coverShadowWrap}>
          <BookCover
            id={book.id}
            title={book.title}
            author={book.author}
            photoUrl={book.photoUrl}
            variant="card"
            width={wide ? 112 : undefined}
          />
        </View>
      </View>
      <View style={[styles.meta, wide && styles.metaWide]}>
        <View style={styles.topGroup}>
          <View style={styles.modalityRow}>
            <View style={styles.pillsGroup}>
              <View style={[styles.modalityPill, { backgroundColor: tag.background }]}>
                <Text numberOfLines={1} style={[styles.modalityText, { color: tag.text }]}>
                  {tag.label}
                </Text>
              </View>
              {isSebo ? (
                <View testID="catalog-book-sebo-badge" style={styles.seboPill}>
                  <AppIcon name="shelf" size={11} color={colors.cover.text} />
                  <Text numberOfLines={1} style={styles.seboPillText}>
                    Sebo
                  </Text>
                </View>
              ) : null}
              {book.isBox ? (
                <View style={[styles.modalityPill, { backgroundColor: colors.m3.secondaryContainer }]}>
                  <Text numberOfLines={1} style={[styles.modalityText, { color: colors.m3.onSecondaryContainer }]}>
                    {formatBoxLabel(book.boxVolumesCount)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={styles.priceText}>
              {priceText}
            </Text>
          </View>
          <View style={styles.titleBlock}>
            <Text numberOfLines={2} style={styles.titleText}>
              {book.title}
            </Text>
            <Text numberOfLines={1} style={styles.authorText}>
              {book.author}
            </Text>
          </View>
        </View>
        <View style={[styles.footerRow, compactWeb && styles.footerCompact]}>
          <View style={styles.locationRow}>
            <AppIcon name="place" size={13} color={colors.nature.foliageDeep} />
            <Text numberOfLines={compactWeb ? undefined : 1} style={styles.neighborhoodText}>
              {formatBookLocation(book.neighborhood, book.city)}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: statusTone.background }]}>
            <Text style={[styles.statusPillText, { color: statusTone.text }]}>
              {statusTone.label}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export const CatalogBookCard = memo(CatalogBookCardComponent);
CatalogBookCard.displayName = "CatalogBookCard";

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: {
      flex: 1,
      width: "100%",
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderRadius: tokens.radius.large,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      elevation: 2,
      shadowColor: colors.ipe.trunk,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      ...(Platform.OS === "web"
        ? ({ cursor: "pointer", userSelect: "none", transitionProperty: "transform, box-shadow, border-color", transitionDuration: "150ms" } as never)
        : {}),
    },
    cardWide: {
      flex: 1,
      width: "100%",
      padding: tokens.spacing[14],
      gap: tokens.spacing[12],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.surface,
    },
    cardHovered: {
      borderColor: colors.m3.outline,
      elevation: 4,
      shadowOpacity: 0.14,
      shadowRadius: 10,
    },
    cardPressed: {
      borderRadius: tokens.shapeMorph.cardPressed,
      transform: [{ scale: 0.96 }],
    },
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
    iosGlassCardShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.xl,
      overflow: "hidden",
    },
    iosCoverArea: {
      borderTopLeftRadius: tokens.radius.xl,
      borderTopRightRadius: tokens.radius.xl,
    },
    coverArea: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: tokens.spacing[10],
      minHeight: 114,
      borderTopLeftRadius: tokens.radius.large,
      borderTopRightRadius: tokens.radius.large,
      overflow: "hidden",
    },
    coverAreaWide: {
      paddingVertical: tokens.spacing[16],
      borderRadius: tokens.radius.card,
    },
    coverShadowWrap: {
      borderRadius: tokens.radius.cardSmall,
      elevation: 6,
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
    },
    meta: {
      flex: 1,
      justifyContent: "space-between",
      paddingHorizontal: tokens.spacing[12],
      paddingTop: tokens.spacing[12],
      paddingBottom: tokens.spacing[10],
      gap: tokens.spacing[8],
      backgroundColor: "transparent",
      borderBottomLeftRadius: tokens.radius.large,
      borderBottomRightRadius: tokens.radius.large,
    },
    metaWide: {
      paddingHorizontal: tokens.spacing[2],
      paddingTop: tokens.spacing[2],
      paddingBottom: tokens.spacing[2],
    },
    topGroup: {
      gap: tokens.spacing[8],
    },
    modalityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: tokens.spacing[6],
    },
    pillsGroup: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: tokens.spacing[6],
    },
    modalityPill: {
      paddingHorizontal: tokens.spacing[8],
      paddingVertical: 3,
      borderRadius: tokens.radius.full,
    },
    modalityText: {
      ...tokens.typography.labelSmall,
      fontWeight: tokens.fontWeight.bold,
      color: colors.m3.onSurfaceVariant,
    },
    seboPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: tokens.spacing[8],
      paddingVertical: 3,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.cover.wine,
    },
    seboPillText: {
      ...tokens.typography.labelSmall,
      fontWeight: tokens.fontWeight.bold,
      color: colors.cover.text,
    },
    priceText: {
      ...tokens.typography.labelLarge,
      fontSize: 13,
      lineHeight: 18,
      fontWeight: tokens.fontWeight.bold,
      fontVariant: ["tabular-nums"],
      color: colors.nature.foliageDeep,
    },
    titleBlock: {
      gap: 3,
    },
    titleText: {
      ...tokens.typography.brandCardTitle,
      fontSize: 14,
      lineHeight: 20,
      color: colors.m3.onSurface,
    },
    authorText: {
      ...tokens.typography.footnote,
      fontSize: 13,
      lineHeight: 18,
      color: colors.m3.onSurfaceVariant,
    },
    footerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "nowrap",
      gap: tokens.spacing[6],
      marginTop: "auto",
      paddingTop: tokens.spacing[8],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.book.paperEdge,
    },
    footerCompact: {
      flexDirection: "column",
      alignItems: "flex-start",
    },
    locationRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[4],
      flexShrink: 1,
    },
    neighborhoodText: {
      ...tokens.typography.labelSmall,
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fontFamily.medium,
      color: colors.m3.onSurfaceVariant,
      flexShrink: 1,
    },
    statusPill: {
      flexShrink: 0,
      paddingHorizontal: tokens.spacing[8],
      paddingVertical: 2,
      borderRadius: tokens.radius.full,
    },
    statusPillText: {
      ...tokens.typography.captionSmall,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: tokens.fontWeight.bold,
    },
  });
}

export default CatalogBookCard;
