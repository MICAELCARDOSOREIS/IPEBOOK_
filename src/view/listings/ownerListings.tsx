import { useMemo } from "react";
import { Platform, Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from "react-native";
import type { Book } from "@/model/entities/book";
import { makeOwnerListingsViewModel } from "@/di/container";
import type { OwnerListingFilter } from "@/viewmodel/useOwnerListingsViewModel";
import { tokens, fontFamily, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { formatPrice } from "@/view/formatPrice";
import { CatalogBookCard } from "@/view/components/CatalogBookCard";
import { Chip } from "@/view/components/Chip";
import { ErrorState } from "@/view/components/ErrorState";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { SearchField } from "@/view/components/SearchField";
import { AppIcon } from "@/view/components/AppIcon";
import { FilledButton } from "@/view/components/FilledButton";
import { triggerHaptic } from "@/view/haptics";
import { withPress } from "@/view/pressFeedback";
import { useHydratedWindowWidth } from "@/view/useIsWideWeb";

export type OwnerListingsProps = {
  ownerId: string;
  ownerName: string;
  onOpenBook?: (bookId: string) => void;
  wideWeb?: boolean;
  /** Quando verdadeiro, exibe busca interna e filtros mesmo com poucos itens na vitrine do sebo. */
  isSebo?: boolean;
  /** Indica se quem vê é a pessoa titular da vitrine. */
  isOwnProfile?: boolean;
  /** Atalho para publicar o primeiro livro quando o sebo ainda está com acervo vazio. */
  onCreateListing?: () => void;
  /** Atalho direto no estado vazio para o visitante perguntar sobre livros no chat. */
  onConsultStock?: () => void;
};

const BASE_FILTERS: ReadonlyArray<{ key: OwnerListingFilter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "sale", label: "Venda" },
  { key: "trade", label: "Troca" },
  { key: "donation", label: "Doação" },
];

/** "Anúncios de <nome>" / "Acervo de <nome>" no perfil público com busca e filtro internos (Spec 146). */
export function OwnerListings({
  ownerId,
  ownerName,
  onOpenBook,
  wideWeb = false,
  isSebo = false,
  isOwnProfile = false,
  onCreateListing,
  onConsultStock,
}: OwnerListingsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const windowWidth = useHydratedWindowWidth();
  const compactWeb = Platform.OS === "web" && windowWidth > 0 && windowWidth <= 390;
  const [state, actions] = makeOwnerListingsViewModel(ownerId);

  if (state.loading) return null;
  if (state.error) {
    return (
      <View style={styles.section} testID="owner-listings-error">
        <ErrorState message={state.error} onRetry={() => void actions.reload()} />
      </View>
    );
  }

  if (!isSebo && state.books.length === 0) return null;

  const headingPrefix = isSebo ? "Acervo de" : "Anúncios de";

  if (isSebo && state.books.length === 0) {
    return (
      <View style={styles.section} testID="owner-listings">
        <View style={styles.headerRow}>
          <AppIcon name="shelf" size={20} color={colors.nature.foliage} />
          <Text accessibilityRole="header" aria-level={2} style={styles.title}>
            {`${headingPrefix} ${ownerName} (0)`}
          </Text>
        </View>
        <View style={styles.emptyShowcaseCard} testID="owner-listings-sebo-empty">
          <View style={styles.emptyShowcaseIcon}>
            <AppIcon name="shelf" size={24} color={colors.nature.foliageDeep} />
          </View>
          <Text style={styles.emptyFilterTitle}>
            {isOwnProfile ? "Sua vitrine está pronta!" : "Acervo em preparação"}
          </Text>
          <Text style={styles.emptyFilterSubtitle}>
            {isOwnProfile
              ? "Publique os primeiros livros do seu sebo para liberar a busca interna e o catálogo completo."
              : `${ownerName} ainda está organizando o catálogo por aqui. Você pode perguntar direto no chat se procura algum título.`}
          </Text>
          {isOwnProfile && onCreateListing ? (
            <View style={styles.emptyShowcaseAction}>
              <FilledButton
                label="Anunciar primeiro livro"
                accessibilityLabel="Anunciar primeiro livro do sebo"
                backgroundColor={colors.cover.wine}
                textColor={colors.cover.text}
                onPress={onCreateListing}
              />
            </View>
          ) : !isOwnProfile && onConsultStock ? (
            <View style={styles.emptyShowcaseAction}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Perguntar para ${ownerName} sobre livros`}
                onPress={() => {
                  if (Platform.OS === "ios") triggerHaptic("light");
                  onConsultStock();
                }}
                style={withPress(styles.clearFilterButton)}
              >
                <Text style={styles.clearFilterText}>Perguntar sobre um livro</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  const hasBoxes = state.books.some((book) => Boolean(book.isBox));
  const showControls = isSebo || state.books.length >= 3;
  const hasActiveFilter = state.query.trim().length > 0 || state.filter !== "all";
  const filters = hasBoxes
    ? [...BASE_FILTERS, { key: "box" as const, label: "Boxes" }]
    : BASE_FILTERS;

  const renderCardCell = (book: Book, cellStyle: StyleProp<ViewStyle>) => {
    const priceLabel =
      book.modality === "sale" && book.price
        ? formatPrice(book.price)
        : book.modality === "trade"
          ? "Para trocar"
          : "Gratuito";
    return (
      <View key={book.id} style={cellStyle}>
        <CatalogBookCard
          book={book}
          compactWeb={compactWeb}
          onPress={(bookId) => onOpenBook?.(bookId)}
          accessibilityLabel={`Ver ${book.title}`}
          accessibilityHint={`${book.author} · ${priceLabel}. Toque para abrir os detalhes.`}
          tradePriceLabel="Para trocar"
          formatBoxLabel={(vols) => (vols ? `Box · ${vols}` : "Box")}
        />
      </View>
    );
  };

  return (
    <View style={styles.section} testID="owner-listings">
      <View style={styles.headerRow}>
        <AppIcon name="shelf" size={20} color={colors.nature.foliage} />
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          {`${headingPrefix} ${ownerName} (${state.books.length})`}
        </Text>
      </View>

      {showControls ? (
        <View style={styles.controlsBlock}>
          <SearchField
            value={state.query}
            onChangeText={actions.setQuery}
            placeholder={isSebo ? "Buscar título ou autor neste sebo" : "Buscar título ou autor neste perfil"}
          />
          <View
            style={[styles.filtersRow, wideWeb && styles.filtersRowWide]}
            accessibilityLabel="Filtrar anúncios por modalidade"
          >
            {filters.map((item) => {
              const tone =
                item.key === "all"
                  ? Platform.OS === "ios"
                    ? { background: colors.m3.primaryContainer, text: colors.action }
                    : { background: colors.nature.foliage, text: colors.nature.onFoliage }
                  : item.key === "box"
                    ? {
                        background: colors.m3.secondaryContainer,
                        text: colors.m3.onSecondaryContainer,
                      }
                    : colors.badge[item.key];
              return (
                <Chip
                  key={item.key}
                  label={item.label}
                  selected={state.filter === item.key}
                  tone={tone}
                  onPress={() => actions.setFilter(item.key)}
                  size="compact"
                />
              );
            })}
          </View>
          {hasActiveFilter ? (
            <View style={styles.filterStatusRow}>
              <Text accessibilityLiveRegion="polite" style={styles.filterStatusText}>
                {state.filteredBooks.length === 1
                  ? `Mostrando 1 de ${state.books.length} livros`
                  : `Mostrando ${state.filteredBooks.length} de ${state.books.length} livros`}
              </Text>
              {state.filteredBooks.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Limpar busca e filtro"
                  onPress={() => {
                    if (Platform.OS === "ios") triggerHaptic("light");
                    actions.clearFilters();
                  }}
                  style={withPress(styles.inlineClearButton)}
                >
                  <Text style={styles.inlineClearText}>Limpar filtros</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {state.filteredBooks.length === 0 ? (
        <View style={styles.emptyFilterCard} testID="owner-listings-filter-empty">
          <Text style={styles.emptyFilterTitle}>Nenhum livro encontrado com esse filtro.</Text>
          <Text style={styles.emptyFilterSubtitle}>
            Tente outro termo ou limpe os filtros para ver todo o acervo disponível.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mostrar todos os livros"
            onPress={() => {
              if (Platform.OS === "ios") triggerHaptic("light");
              actions.clearFilters();
            }}
            style={withPress(styles.clearFilterButton)}
          >
            <Text style={styles.clearFilterText}>Mostrar todos os livros</Text>
          </Pressable>
        </View>
      ) : wideWeb ? (
        <View style={styles.gridWide}>
          {state.filteredBooks.map((book) => renderCardCell(book, styles.gridCellWide))}
        </View>
      ) : (
        <View style={styles.gridMobile}>
          {Array.from({ length: Math.ceil(state.filteredBooks.length / 2) }, (_, rowIndex) => {
            const pair = state.filteredBooks.slice(rowIndex * 2, rowIndex * 2 + 2);
            return (
              <View key={pair.map((b) => b.id).join("-")} style={styles.gridMobileRow}>
                {pair.map((book) => renderCardCell(book, styles.gridMobileCell))}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    section: { gap: tokens.spacing[12], marginTop: tokens.spacing[4] },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
    },
    title: {
      ...tokens.typography.titleMedium,
      color: colors.text,
      fontFamily: fontFamily.semiBold,
      fontWeight: tokens.fontWeight.semiBold,
    },
    controlsBlock: {
      gap: tokens.spacing[10],
    },
    filtersRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[4],
      paddingVertical: tokens.spacing[2],
    },
    filtersRowWide: {
      justifyContent: "flex-start",
      gap: tokens.spacing[8],
    },
    filterStatusRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
    },
    filterStatusText: {
      ...tokens.typography.footnote,
      color: colors.m3.onSurfaceVariant,
      fontFamily: fontFamily.medium,
      fontVariant: ["tabular-nums"],
    },
    inlineClearButton: {
      minHeight: tokens.accessibility.touchTarget,
      justifyContent: "center",
      paddingHorizontal: tokens.spacing[10],
      borderRadius: tokens.radius.full,
    },
    inlineClearText: {
      ...tokens.typography.labelMedium,
      color: colors.nature.foliageDeep,
      fontFamily: fontFamily.semiBold,
      fontWeight: tokens.fontWeight.semiBold,
    },
    emptyShowcaseCard: {
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.card,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.surface,
      ...iosNeutralCardStyle(colors),
      alignItems: "center",
      gap: tokens.spacing[8],
    },
    emptyShowcaseIcon: {
      width: 44,
      height: 44,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.nature.sprout,
      borderWidth: 1,
      borderColor: `${colors.nature.foliage}35`,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyShowcaseAction: {
      marginTop: tokens.spacing[6],
    },
    emptyFilterCard: {
      padding: tokens.spacing[20],
      borderRadius: tokens.radius.card,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.m3.surfaceContainerLow,
      alignItems: "center",
      gap: tokens.spacing[8],
    },
    emptyFilterTitle: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.text,
      textAlign: "center",
    },
    emptyFilterSubtitle: {
      ...tokens.typography.footnote,
      color: colors.m3.onSurfaceVariant,
      textAlign: "center",
      maxWidth: 460,
      lineHeight: 20,
    },
    clearFilterButton: {
      marginTop: tokens.spacing[4],
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[16],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.nature.sprout,
      borderWidth: 1,
      borderColor: colors.nature.foliage,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    clearFilterText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.nature.foliageDeep,
    },
    gridWide: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[20],
      alignItems: "stretch",
    },
    gridCellWide: {
      flexGrow: 1,
      flexBasis: 215,
      minWidth: 196,
      maxWidth: 268,
      flexDirection: "column",
    },
    gridMobile: {
      flexDirection: "column",
      gap: tokens.spacing[12],
    },
    gridMobileRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "stretch",
    },
    gridMobileCell: {
      width: "48.2%",
      flexDirection: "column",
      alignSelf: "stretch",
    },
  });
}

export default OwnerListings;
