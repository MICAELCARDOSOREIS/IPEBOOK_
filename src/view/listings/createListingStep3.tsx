import { useMemo, useRef } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import {
  BOOK_CATEGORIES,
  BOOK_CONDITION_LABELS,
  BOOK_CONDITIONS,
  type BookCategory,
  type BookCondition,
  MAX_BOOK_DESCRIPTION_LENGTH,
} from "@/model/entities/book";
import {
  BATALHA_MEETING_POINT_ADDRESS,
  BATALHA_MEETING_POINT_NAME,
  DEFAULT_BATALHA_CITY,
  DEFAULT_PIRIPIRI_LOCATION,
  PIRIPIRI_MEETING_POINT_NAMES,
} from "@/model/entities/location";
import { categoryTone } from "@/view/categoryTone";
import { Checkbox } from "@/view/components/Checkbox";
import { Chip } from "@/view/components/Chip";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { IosCardSurface } from "@/view/components/IosCardSurface";
import { TextField } from "@/view/components/TextField";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { useIsWideWeb } from "@/view/useIsWideWeb";

/** Categorias canônicas sugeridas para publicação (ADR 0109). */
export const LISTING_CATEGORIES = BOOK_CATEGORIES;

export type CreateListingStep3Props = {
  condition: BookCondition | null;
  category: string;
  description: string;
  synopsis?: string;
  neighborhood?: string;
  userCity?: string;
  isBox?: boolean;
  boxVolumesCount?: string;
  loading: boolean;
  error: string | null;
  errorRef?: React.Ref<any>;
  onSetCondition: (condition: BookCondition | null) => void;
  onSetCategory: (category: string) => void;
  onSetDescription: (description: string) => void;
  onSetNeighborhood?: (neighborhood: string) => void;
  onSetIsBox?: (isBox: boolean) => void;
  onSetBoxVolumesCount?: (count: string) => void;
  /** Disparado ao focar em um campo de texto, informando nome e coordenada Y no formulário */
  onFocusField?: (fieldName: string, yOffset: number) => void;
};

/**
 * Etapa 3 (`04.05 · Detalhes do livro`, nó `12:360`): conservação e categoria em chips de
 * seleção, formato do anúncio (avulso ou box) e descrição do exemplar.
 */
export function CreateListingStep3({
  condition,
  category,
  description,
  synopsis,
  neighborhood = "",
  userCity = DEFAULT_PIRIPIRI_LOCATION,
  isBox = false,
  boxVolumesCount = "",
  loading,
  error,
  errorRef,
  onSetCondition,
  onSetCategory,
  onSetDescription,
  onSetNeighborhood,
  onSetIsBox,
  onSetBoxVolumesCount,
  onFocusField,
}: CreateListingStep3Props) {
  const { colors } = useTheme();
  const wideWeb = useIsWideWeb();
  const styles = useMemo(() => createStyles(colors, wideWeb), [colors, wideWeb]);
  const displayedCategories = useMemo(() => {
    if (category && !(LISTING_CATEGORIES as readonly string[]).includes(category)) {
      return [category, ...LISTING_CATEGORIES];
    }
    return LISTING_CATEGORIES;
  }, [category]);
  const descY = useRef(0);

  const descriptionTooLong = description.length > MAX_BOOK_DESCRIPTION_LENGTH;

  return (
    <View style={styles.container}>
      {/* 1. Conservação do exemplar */}
      <View style={styles.field}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>Conservação</Text>
          <Text style={styles.sectionHint}>Como está o exemplar?</Text>
        </View>
        <View style={styles.chipRow}>
          {BOOK_CONDITIONS.map((cond: BookCondition) => (
            <Chip
              key={cond}
              size="regular"
              label={BOOK_CONDITION_LABELS[cond]}
              accessibilityLabel={`Conservação ${BOOK_CONDITION_LABELS[cond]}`}
              selected={condition === cond}
              onPress={() => onSetCondition(condition === cond ? null : cond)}
              disabled={loading}
            />
          ))}
        </View>
      </View>

      {/* 2. Categoria temática */}
      <View style={styles.field}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>Categoria</Text>
          <Text style={styles.sectionHint}>Gênero principal da obra</Text>
        </View>
        <View style={styles.chipRow}>
          {displayedCategories.map((cat) => (
            <Chip
              key={cat}
              size="regular"
              label={cat}
              accessibilityLabel={`Categoria ${cat}`}
              tone={categoryTone(cat)}
              selected={category === cat}
              onPress={() => onSetCategory(category === cat ? "" : cat)}
              disabled={loading}
            />
          ))}
        </View>
      </View>

      {/* 3. Formato do anúncio (Box ou Coleção) */}
      <IosCardSurface variant="neutral" style={styles.boxCard}>
        <Checkbox
          label="Box ou coleção de livros"
          description="Marque se este anúncio reúne mais de um volume"
          checked={Boolean(isBox)}
          onChange={(checked) => onSetIsBox?.(checked)}
          disabled={loading}
        />
        {isBox ? (
          <View style={styles.boxVolumesContainer}>
            <TextField
              label="Volumes (opcional)"
              labelBackgroundColor={Platform.OS === "ios" ? colors.m3.surfaceContainerLowest : colors.surface}
              value={boxVolumesCount}
              onChangeText={(text) => onSetBoxVolumesCount?.(text)}
              editable={!loading}
              placeholder="Ex: 3, 5, 7"
              keyboardType="number-pad"
              iosKeyboardDone
              returnKeyType="done"
              helperText="De 2 a 100 volumes componentes da coleção"
            />
          </View>
        ) : null}
      </IosCardSurface>

      {/* 4. Local de retirada conforme a cidade do cadastro */}
      <View style={styles.field}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>Local de retirada</Text>
          <Text style={styles.sectionHint}>
            {userCity === DEFAULT_BATALHA_CITY ? "Entrega em Batalha, PI" : "Opcional · padrão Piripiri"}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {userCity === DEFAULT_BATALHA_CITY ? (
            <View style={{ gap: 6 }}>
              <Chip
                size="regular"
                label={BATALHA_MEETING_POINT_NAME}
                accessibilityLabel={`Local de retirada ${BATALHA_MEETING_POINT_NAME}`}
                selected={
                  neighborhood === BATALHA_MEETING_POINT_NAME ||
                  neighborhood === DEFAULT_BATALHA_CITY ||
                  !neighborhood.trim()
                }
                onPress={() => onSetNeighborhood?.(BATALHA_MEETING_POINT_NAME)}
                disabled={loading}
              />
              <Text style={styles.sectionHint}>{BATALHA_MEETING_POINT_ADDRESS}</Text>
            </View>
          ) : (
            PIRIPIRI_MEETING_POINT_NAMES.map((locationName) => {
              const isSelected = neighborhood === locationName;
              return (
                <Chip
                  key={locationName}
                  size="regular"
                  label={locationName}
                  accessibilityLabel={`Local de retirada ${locationName}`}
                  selected={isSelected}
                  onPress={() =>
                    onSetNeighborhood?.(isSelected ? DEFAULT_PIRIPIRI_LOCATION : locationName)
                  }
                  disabled={loading}
                />
              );
            })
          )}
        </View>
      </View>

      {/* 5. Sinopse encontrada pelo ISBN (quando disponível) */}
      {synopsis?.trim() ? (
        <IosCardSurface variant="neutral" style={styles.synopsisCard}>
          <Text style={styles.synopsisTitle}>Sinopse preenchida pelo ISBN</Text>
          <Text numberOfLines={5} style={styles.synopsisBody}>
            {synopsis.trim()}
          </Text>
        </IosCardSurface>
      ) : null}

      {/* 6. Descrição detalhada do anúncio */}
      <View
        style={styles.field}
        onLayout={(event) => {
          descY.current = event.nativeEvent.layout.y;
        }}
      >
        <TextField
          label="Descrição"
          labelBackgroundColor={wideWeb ? colors.m3.surfaceContainerLow : undefined}
          value={description}
          onChangeText={onSetDescription}
          editable={!loading}
          placeholder="Ex: Marcas leves de uso, páginas completas, sem grifos."
          maxLength={MAX_BOOK_DESCRIPTION_LENGTH}
          multiline
          helperText={`${description.length}/${MAX_BOOK_DESCRIPTION_LENGTH}`}
          helperTextAlign="right"
          onFocus={() => onFocusField?.("description", descY.current)}
          error={
            descriptionTooLong
              ? `A descrição deve ter no máximo ${MAX_BOOK_DESCRIPTION_LENGTH} caracteres.`
              : undefined
          }
        />
      </View>

      {error ? <InlineErrorCard textRef={errorRef} message={error} /> : null}
    </View>
  );
}

function createStyles(colors: ColorPalette, wideWeb: boolean) {
  return StyleSheet.create({
    container: {
      gap: tokens.spacing[20],
    },
    field: {
      gap: tokens.spacing[8],
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
    },
    sectionLabel: {
      ...tokens.typography.bodyLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.text,
    },
    sectionHint: {
      ...tokens.typography.footnote,
      color: colors.secondaryText,
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
    },
    boxCard: {
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      gap: tokens.spacing[12],
    },
    boxVolumesContainer: {
      paddingLeft: tokens.spacing[8],
      paddingTop: tokens.spacing[4],
    },
    synopsisCard: {
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      gap: tokens.spacing[6],
    },
    synopsisTitle: {
      ...tokens.typography.footnote,
      fontFamily: fontFamily.semiBold,
      color: colors.m3.primary,
    },
    synopsisBody: {
      ...tokens.typography.footnote,
      color: colors.secondaryText,
      lineHeight: 20,
    },
  });
}
