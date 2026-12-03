import { useMemo, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { makeSeboDirectoryViewModel } from "@/di/container";
import { formatRegionalCityState } from "@/model/entities/location";
import type { SeboDirectoryEntry } from "@/model/entities/publicProfile";
import { normalizeInstagramHandle } from "@/model/validators/instagramValidator";
import { AppIcon } from "@/view/components/AppIcon";
import { Avatar } from "@/view/components/Avatar";
import { Breadcrumb } from "@/view/components/Breadcrumb";
import { Chip } from "@/view/components/Chip";
import { ErrorState } from "@/view/components/ErrorState";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { LoadingState } from "@/view/components/LoadingState";
import { ScrollEdgeScreen, ScrollEdgeScrollView } from "@/view/components/ScrollEdgeScreen";
import { SearchField } from "@/view/components/SearchField";
import { TopAppBar } from "@/view/components/TopAppBar";
import { triggerHaptic } from "@/view/haptics";
import { SeboPartnerBadge } from "@/view/listings/SeboStorefrontSection";
import { withPress } from "@/view/pressFeedback";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useHydratedWindowWidth, useIsWideWeb } from "@/view/useIsWideWeb";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";
import type { SeboDirectoryCityFilter } from "@/viewmodel/useSeboDirectoryViewModel";

export type SeboDirectoryProps = {
  onBack?: () => void;
  onOpenSebo: (slug: string) => void;
};

const CITY_FILTERS: ReadonlyArray<{ key: SeboDirectoryCityFilter; label: string }> = [
  { key: "all", label: "Todas as cidades" },
  { key: "Piripiri", label: "Piripiri" },
  { key: "Batalha", label: "Batalha" },
];

/** Diretório público de sebos parceiros verificados (`/sebos`, Spec 146). */
export function SeboDirectory({ onBack, onOpenSebo }: SeboDirectoryProps) {
  const { colors } = useTheme();
  const wideWeb = useIsWideWeb();
  const windowWidth = useHydratedWindowWidth();
  const twoColumns = wideWeb && windowWidth >= 960;
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const styles = useMemo(() => createStyles(colors, wideWeb, twoColumns), [colors, wideWeb, twoColumns]);
  const [state, actions] = makeSeboDirectoryViewModel();
  const guardedBack = useGuardedPress(onBack);
  const guardedOpenSebo = useGuardedPress(onOpenSebo);
  const hasFilters = Boolean(state.query.trim()) || state.cityFilter !== "all";

  return (
    <ScrollEdgeScreen
      edges={["top", "bottom", "left", "right"]}
      style={styles.page}
      header={
        <TopAppBar
          contentMaxWidth={wideWeb ? WEB_MAX_WIDTH : undefined}
          title="Sebos parceiros"
          onBack={guardedBack}
        />
      }
    >
      <ScrollEdgeScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: scrollBottomPadding.withoutBottomBar },
        ]}
        {...standardVerticalScrollProps}
      >
        {wideWeb ? (
          <Breadcrumb
            items={[
              { label: "Início", onPress: guardedBack, accessibilityLabel: "Voltar para o início" },
              { label: "Sebos parceiros", isCurrent: true },
            ]}
            style={styles.breadcrumb}
          />
        ) : null}

        <View style={styles.headerBlock}>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            Sebos parceiros
          </Text>
          <Text style={styles.subtitle}>
            Livrarias e sebos verificados com vitrine própria em Piripiri, Batalha e região.
          </Text>
        </View>

        {state.loading ? (
          <LoadingState label="Carregando sebos parceiros" variant="publicProfile" />
        ) : state.error ? (
          <ErrorState message={state.error} onRetry={() => void actions.reload()} />
        ) : (
          <View style={styles.body}>
            {state.sebos.length > 0 ? (
              <View style={styles.filtersBlock}>
                <SearchField
                  placeholder="Buscar sebo por nome, cidade ou descrição"
                  value={state.query}
                  onChangeText={actions.setQuery}
                  onSubmitEditing={() => Keyboard.dismiss()}
                  onCancel={() => {
                    actions.setQuery("");
                    Keyboard.dismiss();
                  }}
                />
                <View style={styles.filterBarRow}>
                  <View style={styles.chipsRow}>
                    {CITY_FILTERS.map((city) => {
                      const selected = state.cityFilter === city.key;
                      return (
                        <Chip
                          key={city.key}
                          size="compact"
                          label={city.label}
                          accessibilityLabel={`Filtrar sebos por ${city.label}`}
                          selected={selected}
                          tone={
                            selected
                              ? { background: colors.cover.wine, text: colors.cover.text }
                              : undefined
                          }
                          onPress={() => actions.setCityFilter(city.key)}
                        />
                      );
                    })}
                  </View>
                  <View style={styles.summaryRow}>
                    <Text accessibilityLiveRegion="polite" style={styles.countSummary}>
                      {`${state.filteredSebos.length} ${
                        state.filteredSebos.length === 1
                          ? "sebo parceiro encontrado"
                          : "sebos parceiros encontrados"
                      }`}
                    </Text>
                    {hasFilters && state.filteredSebos.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Limpar filtros de sebos"
                        onPress={() => {
                          if (isIos) triggerHaptic("light");
                          actions.clearFilters();
                        }}
                        style={withPress(styles.inlineClearButton)}
                      >
                        <Text style={styles.inlineClearText}>Limpar</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            ) : null}

            {state.filteredSebos.length === 0 ? (
              <View style={styles.emptyCard} testID="sebo-directory-empty">
                <View style={styles.emptyIcon}>
                  <AppIcon name="shelf" size={26} color={colors.cover.text} />
                </View>
                <Text style={styles.emptyTitle}>
                  {hasFilters
                    ? "Nenhum sebo encontrado para este filtro"
                    : "Nenhum sebo parceiro cadastrado ainda"}
                </Text>
                <Text style={styles.emptyText}>
                  {hasFilters
                    ? "Limpe a busca ou troque a cidade selecionada para ver todos os sebos verificados."
                    : "Em breve novos sebos parceiros da região aparecerão aqui."}
                </Text>
                {hasFilters ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Limpar filtros de sebos"
                    onPress={() => {
                      if (isIos) triggerHaptic("light");
                      actions.clearFilters();
                    }}
                    style={withPress(styles.clearButton)}
                  >
                    <Text style={styles.clearButtonText}>Ver todos os sebos</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.grid}>
                {state.filteredSebos.map((sebo) => (
                  <SeboDirectoryCard
                    key={sebo.userId}
                    sebo={sebo}
                    styles={styles}
                    colors={colors}
                    iosGlass={iosGlass}
                    onOpen={() => {
                      if (isIos) triggerHaptic("light");
                      if (sebo.storeSlug) guardedOpenSebo(sebo.storeSlug);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollEdgeScrollView>
    </ScrollEdgeScreen>
  );
}

function SeboDirectoryCard({
  sebo,
  styles,
  colors,
  iosGlass,
  onOpen,
}: {
  sebo: SeboDirectoryEntry;
  styles: ReturnType<typeof createStyles>;
  colors: ColorPalette;
  iosGlass: boolean;
  onOpen: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const cityState = formatRegionalCityState(sebo.storeAddress || sebo.storeBio);
  const handle = normalizeInstagramHandle(sebo.socialHandle);
  const hasStock = sebo.availableListingsCount > 0;
  const countLabel = hasStock
    ? `${sebo.availableListingsCount} ${
        sebo.availableListingsCount === 1 ? "livro disponível" : "livros disponíveis"
      }`
    : "Acervo em preparação";

  return (
    <View
      style={[styles.card, hovered && styles.cardHovered]}
      testID={`sebo-directory-card-${sebo.storeSlug ?? sebo.userId}`}
    >
      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <View style={styles.avatarRing}>
            <Avatar name={sebo.name} photoUrl={sebo.photoUrl} size={64} />
          </View>
          <View style={styles.cardTitleBlock}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardName}>
              {sebo.name}
            </Text>
            <View style={styles.badgesRow}>
              <SeboPartnerBadge tone="wine" />
              <View style={styles.cityPill}>
                <AppIcon name="place" size={13} color={colors.nature.foliageDeep} />
                <Text style={styles.cityPillText}>{cityState}</Text>
              </View>
              {handle ? <Text style={styles.handleText}>{handle}</Text> : null}
            </View>
          </View>
        </View>

        {sebo.storeBio?.trim() ? (
          <Text numberOfLines={3} style={styles.cardBio}>
            {sebo.storeBio.trim()}
          </Text>
        ) : null}

        <View style={styles.cardMeta}>
          {sebo.storeAddress?.trim() ? (
            <View style={styles.metaRow}>
              <AppIcon name="place" size={14} color={colors.m3.onSurfaceVariant} />
              <Text numberOfLines={1} style={styles.metaText}>
                {sebo.storeAddress.trim()}
              </Text>
            </View>
          ) : null}
          {sebo.storeHours?.trim() ? (
            <View style={styles.metaRow}>
              <AppIcon name="calendar" size={14} color={colors.m3.onSurfaceVariant} />
              <Text numberOfLines={1} style={styles.metaText}>
                {sebo.storeHours.trim()}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={[styles.stockChip, hasStock ? styles.stockChipActive : styles.stockChipMuted]}>
          <AppIcon
            name="conservation"
            size={14}
            color={hasStock ? colors.nature.foliageDeep : colors.m3.onSurfaceVariant}
          />
          <Text style={[styles.stockText, !hasStock && styles.stockTextMuted]}>{countLabel}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver vitrine de ${sebo.name}`}
          accessibilityHint="Abre a página pública com todo o acervo deste sebo"
          onPress={onOpen}
          onHoverIn={() => setHovered(true)}
          onHoverOut={() => setHovered(false)}
          style={withPress([styles.openButton, iosGlass && styles.openButtonIosGlass])}
        >
          {iosGlass ? (
            <IosGlassBackdrop
              tintColor={colors.cover.wine}
              isInteractive
              style={styles.openButtonGlassShape}
            />
          ) : null}
          <Text style={styles.openButtonText}>Ver vitrine</Text>
          <AppIcon name="chevronRight" size={16} color={colors.cover.text} />
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(colors: ColorPalette, wideWeb: boolean, twoColumns: boolean) {
  return StyleSheet.create({
    page: { flex: 1, minHeight: 0, backgroundColor: colors.background },
    scrollContent: {
      paddingHorizontal: wideWeb ? WEB_GUTTER : tokens.spacing[16],
      paddingTop: tokens.spacing[12],
      width: "100%",
      maxWidth: wideWeb ? WEB_MAX_WIDTH : 640,
      alignSelf: "center",
      gap: tokens.spacing[16],
    },
    breadcrumb: { marginBottom: tokens.spacing[4] },
    headerBlock: { gap: tokens.spacing[6] },
    title: {
      ...tokens.typography.brandLargeTitle,
      color: colors.brandBrown,
      letterSpacing: tokens.letterSpacing.brandTighter,
    },
    subtitle: {
      ...tokens.typography.bodyLarge,
      color: colors.m3.onSurfaceVariant,
    },
    body: { gap: tokens.spacing[16] },
    filtersBlock: { gap: tokens.spacing[12] },
    filterBarRow: {
      flexDirection: wideWeb ? "row" : "column",
      alignItems: wideWeb ? "center" : "stretch",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: tokens.spacing[10],
    },
    chipsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
    },
    summaryRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[10],
    },
    countSummary: {
      ...tokens.typography.labelLarge,
      color: colors.m3.onSurfaceVariant,
    },
    inlineClearButton: {
      minHeight: tokens.accessibility.touchTarget,
      justifyContent: "center",
      paddingHorizontal: tokens.spacing[12],
      borderRadius: tokens.radius.full,
    },
    inlineClearText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.action,
    },
    grid: {
      flexDirection: twoColumns ? "row" : "column",
      flexWrap: twoColumns ? "wrap" : "nowrap",
      gap: tokens.spacing[16],
      alignItems: "stretch",
    },
    card: {
      ...(twoColumns ? { width: "48.5%" as never } : { width: "100%" }),
      justifyContent: "space-between",
      gap: tokens.spacing[12],
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.xl,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      ...iosNeutralCardStyle(colors),
      ...(Platform.OS === "web"
        ? ({ transitionProperty: "box-shadow, border-color", transitionDuration: "150ms" } as never)
        : {}),
    },
    cardHovered: {
      borderColor: `${colors.cover.wine}88`,
      elevation: 3,
      shadowOpacity: 0.12,
      shadowRadius: 10,
    },
    cardBody: {
      gap: tokens.spacing[12],
    },
    cardHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
    },
    avatarRing: {
      padding: 2,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.cover.wine,
      flexShrink: 0,
    },
    cardTitleBlock: {
      flex: 1,
      minWidth: 0,
      gap: tokens.spacing[6],
    },
    cardName: {
      ...tokens.typography.brandTitle,
      fontSize: 20,
      lineHeight: 26,
      color: colors.text,
    },
    badgesRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: tokens.spacing[6],
    },
    cityPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: tokens.spacing[8],
      paddingVertical: 3,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    cityPillText: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.medium,
      color: colors.text,
    },
    handleText: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.semiBold,
      color: colors.action,
    },
    cardBio: {
      ...tokens.typography.bodyMedium,
      color: colors.text,
    },
    cardMeta: {
      gap: tokens.spacing[6],
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
    },
    metaText: {
      flex: 1,
      ...tokens.typography.footnote,
      color: colors.m3.onSurfaceVariant,
    },
    cardFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
      paddingTop: tokens.spacing[8],
      borderTopWidth: 1,
      borderTopColor: colors.book.paperEdge,
    },
    stockChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      paddingHorizontal: tokens.spacing[10],
      paddingVertical: 5,
      borderRadius: tokens.radius.full,
    },
    stockChipActive: {
      backgroundColor: colors.nature.sprout,
    },
    stockChipMuted: {
      backgroundColor: colors.m3.surfaceContainerLow,
    },
    stockText: {
      ...tokens.typography.labelMedium,
      fontFamily: fontFamily.semiBold,
      color: colors.nature.foliageDeep,
    },
    stockTextMuted: {
      color: colors.m3.onSurfaceVariant,
      fontFamily: fontFamily.medium,
    },
    openButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[4],
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[16],
      borderRadius: tokens.radius.full,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.cover.wine,
      ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
    },
    openButtonIosGlass: {
      backgroundColor: "transparent",
      overflow: "hidden",
    },
    openButtonGlassShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.full,
    },
    openButtonText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.cover.text,
    },
    emptyCard: {
      alignItems: "center",
      gap: tokens.spacing[10],
      padding: tokens.spacing[24],
      borderRadius: tokens.radius.xl,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.cover.wine,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: {
      ...tokens.typography.titleMedium,
      color: colors.text,
      textAlign: "center",
    },
    emptyText: {
      ...tokens.typography.bodyMedium,
      color: colors.m3.onSurfaceVariant,
      textAlign: "center",
      maxWidth: 420,
    },
    clearButton: {
      minHeight: tokens.accessibility.touchTarget,
      paddingHorizontal: tokens.spacing[18],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    clearButtonText: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.m3.onPrimary,
    },
  });
}
