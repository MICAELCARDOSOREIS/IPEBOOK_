import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { Book, BookModality, BookStatus } from "@/model/entities/book";
import { AppIcon } from "@/view/components/AppIcon";
import { Chip } from "@/view/components/Chip";
import { FilledButton } from "@/view/components/FilledButton";
import { IconBadge } from "@/view/components/IconBadge";
import { formatPrice } from "@/view/formatPrice";
import { ShelfRow } from "@/view/listings/shelfRow";
import { standardHorizontalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, tokens } from "@/view/tokens";
import { useIsWideWeb } from "@/view/useIsWideWeb";

const MODALITY_LABELS: Readonly<Record<BookModality, string>> = {
  sale: "Venda",
  trade: "Troca",
  donation: "Doação",
};

const STATUS_LABELS: Readonly<Record<BookStatus, string>> = {
  available: "Disponível",
  paused: "Pausado",
  reserved: "Reservado",
  delivered: "Entregue",
  draft: "Rascunho",
};

export function listingSummary(book: Book): string {
  const offer =
    book.modality === "sale" && book.price ? formatPrice(book.price) : MODALITY_LABELS[book.modality];
  return [offer, book.neighborhood, STATUS_LABELS[book.status]].filter(Boolean).join(" · ");
}

export type ListingsFilter = "all" | "active" | "paused" | "reserved";

export type MyListingsListingsTabProps = {
  books: readonly Book[];
  interactionDisabled?: boolean;
  statusFilter: ListingsFilter;
  onStatusFilterChange: (filter: ListingsFilter) => void;
  onNavigateToManageListing?: (bookId: string) => void;
  onShareWhatsApp?: (book: Book) => void;
  /** Atalho para publicar o primeiro anúncio quando não há livros ativos. */
  onCreateListing?: () => void;
  /** Indica se há filtro externo (ex.: modalidade) ativo além da situação. */
  hasActiveFilter?: boolean;
  /** Navega para a negociação ativa de um livro reservado. */
  onNavigateToNegotiationForBook?: (bookId: string) => void;
  /** Seletor de abas e resumo da estante posicionado logo abaixo dos chips de filtro. */
  tabSelector?: React.ReactNode;
  /** Oculta a barra de filtros se ela já for renderizada externamente na tela pai */
  hideFilterBar?: boolean;
};

export function MyListingsListingsTab({
  books,
  interactionDisabled = false,
  statusFilter,
  onStatusFilterChange,
  onNavigateToManageListing,
  onShareWhatsApp,
  onCreateListing,
  hasActiveFilter = false,
  onNavigateToNegotiationForBook,
  tabSelector,
  hideFilterBar = false,
}: MyListingsListingsTabProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const wideWeb = useIsWideWeb();

  const activeCount = books.filter((b) => b.status === "available").length;
  const pausedCount = books.filter((b) => b.status === "paused").length;
  const reservedCount = books.filter((b) => b.status === "reserved").length;

  const filteredBooks = books.filter((b) => {
    if (statusFilter === "active") return b.status === "available";
    if (statusFilter === "paused") return b.status === "paused";
    if (statusFilter === "reserved") return b.status === "reserved";
    return true;
  });

  // Cada situação usa a sua cor canônica exclusiva (Todos verde vivo botânico, Ativo verde floresta escuro, Pausado cinza ardósia, Reservado amarelo ouro).
  const filterChips: { key: ListingsFilter; label: string; a11y: string; tone?: { background: string; text: string } }[] = [
    { key: "all", label: `Todos (${books.length})`, a11y: "Filtrar por Todos", tone: { background: colors.nature.foliage, text: colors.nature.onFoliage } },
    { key: "active", label: `Ativos (${activeCount})`, a11y: "Filtrar por Ativos", tone: colors.badge.available },
    { key: "paused", label: `Pausados (${pausedCount})`, a11y: "Filtrar por Pausados", tone: colors.badge.paused },
    { key: "reserved", label: `Reservados (${reservedCount})`, a11y: "Filtrar por Reservados", tone: colors.badge.reserved },
  ];

  return (
    <>
      {/* Fileira horizontal única de filtros no padrão da Home e do Explorar */}
      {!hideFilterBar ? (
        wideWeb ? (
          <View style={styles.filterRowWide}>
            {filterChips.map((chip) => (
              <Chip
                key={chip.key}
                size="compact"
                label={chip.label}
                accessibilityLabel={chip.a11y}
                tone={chip.tone}
                selected={statusFilter === chip.key}
                onPress={() => onStatusFilterChange(chip.key)}
              />
            ))}
          </View>
        ) : (
          <ScrollView
            horizontal
            {...standardHorizontalScrollProps}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
            style={styles.filterScrollView}
          >
            {filterChips.map((chip) => (
              <Chip
                key={chip.key}
                size="compact"
                label={chip.label}
                accessibilityLabel={chip.a11y}
                tone={chip.tone}
                selected={statusFilter === chip.key}
                onPress={() => onStatusFilterChange(chip.key)}
              />
            ))}
          </ScrollView>
        )
      ) : null}
      {tabSelector}
      {filteredBooks.length === 0 ? (
        <View style={styles.empty}>
          <IconBadge icon="shelf" tone="neutral" size="large" />
          <Text style={styles.emptyTitle}>
            {statusFilter !== "all" || hasActiveFilter
              ? "Nenhum anúncio encontrado neste filtro."
              : "Você ainda não tem anúncios ativos."}
          </Text>
          {statusFilter !== "all" || hasActiveFilter ? (
            <View style={styles.emptyAction}>
              <FilledButton
                label="Ver todos os anúncios"
                onPress={() => onStatusFilterChange("all")}
              />
            </View>
          ) : onCreateListing ? (
            <View style={styles.emptyAction}>
              <FilledButton
                label="Anunciar livro"
                onPress={onCreateListing}
              />
            </View>
          ) : null}
        </View>
      ) : (
        <View pointerEvents={interactionDisabled ? "none" : "auto"} style={wideWeb ? styles.listCardWide : styles.listSectionMobile}>
          {wideWeb ? (
            <>
              <View style={styles.listHeaderRow}>
                <Text style={styles.listTitle}>
                  {`${filteredBooks.length} ${filteredBooks.length === 1 ? "anúncio" : "anúncios"}`}
                </Text>
              </View>
              <View style={styles.tableHeader}>
                <View style={styles.tableHeaderMain}>
                  <View style={{ flex: 3, minWidth: 220 }}>
                    <Text style={styles.tableHeaderText}>Livro</Text>
                  </View>
                  <View style={{ flex: 1.5, minWidth: 120 }}>
                    <Text style={styles.tableHeaderText}>Modalidade</Text>
                  </View>
                  <View style={{ flex: 1.5, minWidth: 120 }}>
                    <Text style={styles.tableHeaderText}>Local</Text>
                  </View>
                  <View style={{ flex: 1.2, minWidth: 100 }}>
                    <Text style={styles.tableHeaderText}>Situação</Text>
                  </View>
                </View>
                <View style={{ width: 148, alignItems: "flex-end" }}>
                  <Text style={styles.tableHeaderText}>Ação</Text>
                </View>
              </View>
            </>
          ) : null}
          {filteredBooks.map((book) => (
            <ShelfRow
              key={book.id}
              wide={
                wideWeb
                  ? {
                      statusVariant:
                        book.status === "available"
                          ? "available"
                          : book.status === "reserved"
                            ? "reserved"
                            : "paused",
                      statusLabel: STATUS_LABELS[book.status],
                      offer:
                        book.modality === "sale" && book.price
                          ? formatPrice(book.price)
                          : MODALITY_LABELS[book.modality],
                    }
                  : undefined
              }
              book={book}
              summary={listingSummary(book)}
              accessibilityLabel={
                book.status === "reserved" && onNavigateToNegotiationForBook
                  ? `Ver negociação de ${book.title}`
                  : `Gerenciar anúncio de ${book.title}`
              }
              onPress={() => {
                if (interactionDisabled) return;
                if (book.status === "reserved" && onNavigateToNegotiationForBook) onNavigateToNegotiationForBook(book.id);
                else onNavigateToManageListing?.(book.id);
              }}
              onShareWhatsApp={onShareWhatsApp ? () => onShareWhatsApp(book) : undefined}
            />
          ))}
        </View>
      )}
      {/* `05.01` traz a dica de uso depois da lista, com ícone informativo para clareza ergonômica. */}
      {filteredBooks.length > 0 ? (
        <View style={[styles.orientationBox, !wideWeb && styles.orientationBoxMobile]}>
          <AppIcon name="info" size={16} color={colors.secondaryText} />
          <Text style={styles.orientationHint}>
            Toque em um livro para gerenciar, pausar ou abrir a conversa.
          </Text>
        </View>
      ) : null}
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    filterRowWide: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingVertical: tokens.spacing[4],
    },
    filterScrollView: {
      marginHorizontal: -tokens.spacing[16],
      paddingVertical: tokens.spacing[4],
    },
    filterScroll: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingLeft: tokens.spacing[16],
      paddingRight: tokens.spacing[32],
    },
    empty: { paddingTop: tokens.spacing[48], alignItems: "center", gap: tokens.spacing[12] },
    emptyTitle: {
      ...tokens.typography.bodyLarge,
      color: colors.m3.onSurface,
      textAlign: "center",
    },
    emptyAction: { marginTop: tokens.spacing[16], width: "100%" },
    listSectionMobile: {
      gap: tokens.spacing[12],
    },
    listCardWide: {
      paddingBottom: tokens.spacing[8],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      overflow: "hidden",
      elevation: 1,
      shadowColor: colors.ipe.trunk,
      shadowOpacity: 0.05,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    },
    listHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: tokens.spacing[24],
      paddingTop: tokens.spacing[16],
      paddingBottom: tokens.spacing[12],
    },
    tableHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[16],
      paddingHorizontal: tokens.spacing[24],
      paddingVertical: tokens.spacing[12],
      backgroundColor: colors.m3.surfaceContainerLow,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.book.paperEdge,
    },
    tableHeaderMain: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[16],
    },
    tableHeaderText: {
      ...tokens.typography.labelLarge,
      fontWeight: tokens.fontWeight.semiBold,
      color: colors.m3.onSurfaceVariant,
    },
    listTitle: {
      ...tokens.typography.titleMedium,
      fontVariant: ["tabular-nums"],
      color: colors.m3.onSurface,
    },
    orientationBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      marginTop: tokens.spacing[10],
      paddingHorizontal: tokens.spacing[4],
      paddingBottom: tokens.spacing[8],
    },
    orientationBoxMobile: {
      paddingRight: tokens.spacing[64],
    },
    orientationHint: {
      ...tokens.typography.labelSmall,
      color: colors.secondaryText,
      flex: 1,
    },
  });
}
