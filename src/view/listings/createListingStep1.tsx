import { useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { BookModality } from "@/model/entities/book";
import type { IsbnFeedback } from "@/viewmodel/useCreateListingViewModel";
import type { ListingBasicsErrors } from "@/viewmodel/listingBasicsValidation";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { AddPhotoCard } from "@/view/components/AddPhotoCard";
import { Chip } from "@/view/components/Chip";
import { AppIcon, type AppIconName } from "@/view/components/AppIcon";
import { IconBadge } from "@/view/components/IconBadge";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { IosCardSurface } from "@/view/components/IosCardSurface";
import { TextField } from "@/view/components/TextField";
import { TextButton } from "@/view/components/TextButton";
import { BarcodeScannerModal } from "@/view/components/BarcodeScannerModal";

import { withPress } from "@/view/pressFeedback";
const MODALITIES: { value: BookModality; label: string; icon: AppIconName; desc: string }[] = [
  { value: "sale", label: "Venda", icon: "category", desc: "Defina um preço justo em R$" },
  { value: "trade", label: "Troca", icon: "swap", desc: "Troque por outros livros" },
  { value: "donation", label: "Doação", icon: "heart", desc: "Compartilhe gratuitamente" },
];

function getModalityTheme(modality: BookModality, colors: ColorPalette) {
  const badge = colors.badge[modality];
  const isLightBadge = modality === "donation";
  const accent = isLightBadge ? colors.ipe.bloomDeep : badge.background;
  return {
    accent,
    bgSelected: colors.surface,
    bgUnselected: colors.surface,
    borderUnselected: colors.book.paperEdge,
    textSelected: colors.brandBrown,
    textUnselected: colors.text,
    descSelected: colors.m3.onSurfaceVariant,
    descUnselected: colors.m3.onSurfaceVariant,
    iconBgSelected: badge.background,
    iconBgUnselected: badge.background,
    iconColorSelected: badge.text,
    iconColorUnselected: badge.text,
    radioBorderSelected: accent,
    radioBgSelected: accent,
    radioCheckColor: colors.surface,
  };
}

export type CreateListingStep1Props = {
  isbn?: string;
  lookingUpIsbn?: boolean;
  isbnFeedback?: IsbnFeedback | null;
  onSetIsbn?: (value: string) => void;
  onLookupIsbn?: () => void;
  onScanBarcode?: (code: string) => void;
  modality: BookModality;
  title: string;
  author: string;
  price: string;
  photoUrl: string;
  loading: boolean;
  error: string | null;
  errorRef?: React.Ref<any>;
  onSetModality: (modality: BookModality) => void;
  onSetTitle: (title: string) => void;
  onSetAuthor: (author: string) => void;
  onSetPrice: (price: string) => void;
  onSetPhotoUrl: (url: string) => void;
  fieldErrors?: ListingBasicsErrors;
  onGoToPhotos: () => void;
  onOpenTerms?: () => void;
  /** Disparado ao focar em um campo de texto, informando nome e coordenada Y absoluta no formulário */
  onFocusField?: (fieldName: "title" | "author" | "price", yOffset: number) => void;
};

export function CreateListingStep1({
  isbn,
  lookingUpIsbn,
  isbnFeedback,
  onSetIsbn,
  onLookupIsbn,
  onScanBarcode,
  modality,
  title,
  author,
  price,
  photoUrl,
  loading,
  error,
  errorRef,
  onSetModality,
  onSetTitle,
  onSetAuthor,
  onSetPrice,
  onSetPhotoUrl,
  fieldErrors = {},
  onGoToPhotos,
  onOpenTerms,
  onFocusField,
}: CreateListingStep1Props) {
  const { colors } = useTheme();
  const wideWeb = useIsWideWeb();
  const [scannerVisible, setScannerVisible] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const authorInputRef = useRef<any>(null);
  const priceInputRef = useRef<any>(null);
  const containerY = useRef(0);
  const titleY = useRef(0);
  const authorY = useRef(72);
  const priceY = useRef(144);

  return (
    <>
      {wideWeb ? (
        <View style={styles.webIsbnCard}>
          <View style={styles.webIsbnHeader}>
            <View style={styles.webIsbnTextsRow}>
              <IconBadge icon="camera" tone="action" />
              <View style={styles.isbnTexts}>
                <Text style={styles.isbnTitle}>{lookingUpIsbn ? "Buscando o livro..." : "Escanear código de barras"}</Text>
                <Text style={styles.hint}>Aponte o código de barras ou ISBN na câmera para autocompletar os dados.</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir leitor de código de barras pela câmera"
              accessibilityState={{ disabled: Boolean(loading || lookingUpIsbn) }}
              disabled={loading || lookingUpIsbn}
              onPress={() => setScannerVisible(true)}
              style={withPress(styles.webScanButton)}
            >
              <AppIcon name="camera" size={16} color={colors.action} />
              <Text style={styles.webScanButtonText}>Usar câmera</Text>
            </Pressable>
          </View>

          <BarcodeScannerModal
            visible={scannerVisible}
            onClose={() => setScannerVisible(false)}
            onScan={(scannedCode) => {
              onScanBarcode?.(scannedCode);
            }}
          />

          {Platform.OS === "web" && onSetIsbn && onLookupIsbn ? (
            <>
              <TextField
                label="ISBN (opcional)"
                labelBackgroundColor={colors.m3.surfaceContainerLow}
                value={isbn ?? ""}
                onChangeText={onSetIsbn}
                editable={!loading && !lookingUpIsbn}
                keyboardType="number-pad"
                helperText="Digite o ISBN ou cole o código se ele terminar em X."
                returnKeyType="done"
                onSubmitEditing={onLookupIsbn}
              />
              <TextButton label="Buscar pelo ISBN" disabled={!isbn?.trim() || loading || lookingUpIsbn} onPress={onLookupIsbn} />
            </>
          ) : null}

          {isbnFeedback ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.isbnFeedback,
                isbnFeedback.type === "success"
                  ? styles.isbnFeedbackSuccess
                  : isbnFeedback.type === "error"
                    ? styles.isbnFeedbackError
                    : styles.isbnFeedbackInfo,
              ]}
            >
              <Text
                style={[
                  styles.isbnFeedbackText,
                  isbnFeedback.type === "success"
                    ? styles.isbnFeedbackTextSuccess
                    : isbnFeedback.type === "error"
                      ? styles.isbnFeedbackTextError
                      : styles.isbnFeedbackTextInfo,
                ]}
              >
                {isbnFeedback.message}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <IosCardSurface variant="neutral" style={styles.isbnCard}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir leitor de código de barras pela câmera"
            accessibilityState={{ disabled: Boolean(loading || lookingUpIsbn) }}
            disabled={loading || lookingUpIsbn}
            onPress={() => setScannerVisible(true)}
            style={withPress(styles.isbnHeader)}
          >
            <IconBadge icon="camera" tone="action" />
            <View style={styles.isbnTexts}>
              <Text style={styles.isbnTitle}>{lookingUpIsbn ? "Buscando o livro..." : "Escanear código de barras"}</Text>
              <Text style={styles.hint}>Título e autor entram sozinhos.</Text>
            </View>
            <AppIcon name="chevronRight" size={24} color={colors.m3.onSurfaceVariant} />
          </Pressable>

          <BarcodeScannerModal
            visible={scannerVisible}
            onClose={() => setScannerVisible(false)}
            onScan={(scannedCode) => {
              onScanBarcode?.(scannedCode);
            }}
          />
          {Platform.OS === "web" && onSetIsbn && onLookupIsbn ? (
            <>
              <TextField
                label="ISBN (opcional)"
                value={isbn ?? ""}
                onChangeText={onSetIsbn}
                editable={!loading && !lookingUpIsbn}
                keyboardType="number-pad"
                helperText="Digite o ISBN ou cole o código se ele terminar em X."
                returnKeyType="done"
                onSubmitEditing={onLookupIsbn}
              />
              <TextButton label="Buscar pelo ISBN" disabled={!isbn?.trim() || loading || lookingUpIsbn} onPress={onLookupIsbn} />
            </>
          ) : null}

          {isbnFeedback ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.isbnFeedback,
                isbnFeedback.type === "success"
                  ? styles.isbnFeedbackSuccess
                  : isbnFeedback.type === "error"
                    ? styles.isbnFeedbackError
                    : styles.isbnFeedbackInfo,
              ]}
            >
              <Text
                style={[
                  styles.isbnFeedbackText,
                  isbnFeedback.type === "success"
                    ? styles.isbnFeedbackTextSuccess
                    : isbnFeedback.type === "error"
                      ? styles.isbnFeedbackTextError
                      : styles.isbnFeedbackTextInfo,
                ]}
              >
                {isbnFeedback.message}
              </Text>
            </View>
          ) : null}
        </IosCardSurface>
      )}

      <View style={wideWeb ? styles.webDividerContainer : styles.dividerContainer}>
        <View style={styles.dividerLine} />
        <Text style={wideWeb ? styles.webDividerText : styles.dividerText}>ou preencha manualmente</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.field}>
        <Text style={styles.sectionLabel}>Modalidade</Text>
        {wideWeb ? (
          <View style={styles.webModalitiesGrid}>
            {MODALITIES.map((item) => {
              const isSelected = modality === item.value;
              const theme = getModalityTheme(item.value, colors);
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityLabel={`Modalidade ${item.label}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onSetModality(item.value)}
                  disabled={loading}
                  style={withPress([
                    styles.webModalityCard,
                    {
                      borderColor: isSelected ? theme.accent : theme.borderUnselected,
                      borderWidth: isSelected ? 2 : 1.5,
                      backgroundColor: isSelected ? theme.bgSelected : theme.bgUnselected,
                    },
                  ])}
                >
                  <View style={styles.webModalityHeader}>
                    <View
                      style={[
                        styles.webModalityIconBadge,
                        {
                          backgroundColor: isSelected ? theme.iconBgSelected : theme.iconBgUnselected,
                        },
                      ]}
                    >
                      <AppIcon
                        name={item.icon}
                        size={18}
                        color={isSelected ? theme.iconColorSelected : theme.iconColorUnselected}
                      />
                    </View>
                    <View
                      style={[
                        styles.webModalityRadio,
                        isSelected
                          ? {
                              borderColor: theme.radioBorderSelected,
                              backgroundColor: theme.radioBgSelected,
                            }
                          : {
                              borderColor: colors.m3.outline,
                              backgroundColor: colors.m3.surfaceContainerLowest,
                            },
                      ]}
                    >
                      {isSelected ? (
                        <AppIcon name="check" size={12} color={theme.radioCheckColor} />
                      ) : null}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.webModalityTitle,
                      {
                        color: isSelected ? theme.textSelected : theme.textUnselected,
                        fontWeight: isSelected ? tokens.fontWeight.bold : tokens.fontWeight.semiBold,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                  <Text
                    style={[
                      styles.webModalityDesc,
                      {
                        color: isSelected ? theme.descSelected : theme.descUnselected,
                      },
                    ]}
                  >
                    {item.desc}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.chipRow}>
            {MODALITIES.map((item) => (
              <Chip
                key={item.value}
                label={item.label}
                accessibilityLabel={`Modalidade ${item.label}`}
                tone={colors.badge[item.value]}
                selected={modality === item.value}
                onPress={() => onSetModality(item.value)}
                disabled={loading}
              />
            ))}
          </View>
        )}
      </View>

      <View
        style={styles.fieldsContainer}
        onLayout={(event) => {
          containerY.current = event.nativeEvent.layout.y;
        }}
      >
        {wideWeb ? (
          <View style={styles.webFieldsRow}>
            <View style={styles.webTitleCol}>
              <TextField
                label="Título"
                labelBackgroundColor={colors.m3.surfaceContainerLow}
                value={title}
                onChangeText={onSetTitle}
                editable={!loading}
                placeholder="Ex: Dom Casmurro"
                error={fieldErrors.title}
                returnKeyType="next"
                onSubmitEditing={() => authorInputRef.current?.focus?.()}
                onFocus={() => onFocusField?.("title", containerY.current + titleY.current)}
              />
            </View>
            <View style={styles.webAuthorCol}>
              <TextField
                inputRef={authorInputRef}
                label="Autor"
                labelBackgroundColor={colors.m3.surfaceContainerLow}
                value={author}
                onChangeText={onSetAuthor}
                editable={!loading}
                placeholder="Ex: Machado de Assis"
                error={fieldErrors.author}
                returnKeyType={modality === "sale" ? "next" : "done"}
                onSubmitEditing={() => {
                  if (modality === "sale") {
                    priceInputRef.current?.focus?.();
                  }
                }}
                onFocus={() => onFocusField?.("author", containerY.current + authorY.current)}
              />
            </View>
            {modality === "sale" ? (
              <View style={styles.webPriceCol}>
                <TextField
                  inputRef={priceInputRef}
                  label="Preço (R$)"
                  labelBackgroundColor={colors.m3.surfaceContainerLow}
                  value={price}
                  onChangeText={onSetPrice}
                  editable={!loading}
                  keyboardType="decimal-pad"
                  iosKeyboardDone
                  placeholder="Ex: 25,00"
                  error={fieldErrors.price}
                  returnKeyType="done"
                  onFocus={() => onFocusField?.("price", containerY.current + priceY.current)}
                />
              </View>
            ) : null}
          </View>
        ) : (
          <>
            <View
              onLayout={(event) => {
                titleY.current = event.nativeEvent.layout.y;
              }}
            >
              <TextField
                label="Título"
                value={title}
                onChangeText={onSetTitle}
                editable={!loading}
                placeholder="Ex: Dom Casmurro"
                error={fieldErrors.title}
                returnKeyType="next"
                onSubmitEditing={() => authorInputRef.current?.focus?.()}
                onFocus={() => onFocusField?.("title", containerY.current + titleY.current)}
              />
            </View>

            <View
              onLayout={(event) => {
                authorY.current = event.nativeEvent.layout.y;
              }}
            >
              <TextField
                inputRef={authorInputRef}
                label="Autor"
                value={author}
                onChangeText={onSetAuthor}
                editable={!loading}
                placeholder="Ex: Machado de Assis"
                error={fieldErrors.author}
                returnKeyType={modality === "sale" ? "next" : "done"}
                onSubmitEditing={() => {
                  if (modality === "sale") {
                    priceInputRef.current?.focus?.();
                  }
                }}
                onFocus={() => onFocusField?.("author", containerY.current + authorY.current)}
              />
            </View>

            {modality === "sale" ? (
              <View
                onLayout={(event) => {
                  priceY.current = event.nativeEvent.layout.y;
                }}
              >
                <TextField
                  inputRef={priceInputRef}
                  label="Preço (R$)"
                  value={price}
                  onChangeText={onSetPrice}
                  editable={!loading}
                  keyboardType="decimal-pad"
                  iosKeyboardDone
                  placeholder="Ex: 25,00"
                  error={fieldErrors.price}
                  returnKeyType="done"
                  onFocus={() => onFocusField?.("price", containerY.current + priceY.current)}
                />
              </View>
            ) : null}
          </>
        )}
      </View>

      {!wideWeb ? (
        <>
          <IosCardSurface variant="neutral" style={styles.photoCard}>
            <AddPhotoCard
              photoUrl={photoUrl}
              onPress={onGoToPhotos}
              onRemovePhoto={() => onSetPhotoUrl("")}
            />
            <View style={styles.photoTexts}>
              <Text style={styles.sectionLabel}>Foto de capa</Text>
              <Text style={styles.hint}>
                Foto leve, com boa luz. Você pode ajustar na próxima etapa.
              </Text>
            </View>
          </IosCardSurface>

          <IosCardSurface variant="glass" style={styles.nextStepsNote}>
            <AppIcon name="info" size={16} color={colors.secondaryText} />
            <Text style={[styles.hint, styles.nextStepsText]}>Conservação e local de retirada vêm nas próximas etapas.</Text>
          </IosCardSurface>
        </>
      ) : null}

      {error ? <InlineErrorCard textRef={errorRef} message={error} /> : null}
      {Platform.OS === "web" ? (
        <View style={styles.ageNotice}>
          <Text style={styles.hint}>Para anunciar, você deve ter 18 anos ou mais. </Text>
          <Pressable accessibilityRole="link" onPress={onOpenTerms}>
            <Text style={styles.ageLink}>Leia os Termos de Uso</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    ageNotice: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", paddingVertical: tokens.spacing[8] },
    ageLink: { color: colors.action, textDecorationLine: "underline", fontSize: 13 },
    field: { gap: tokens.spacing[8] },
    isbnCard: {
      gap: tokens.spacing[8],
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    webIsbnCard: {
      gap: tokens.spacing[12],
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.large,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    isbnHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
    },
    webIsbnHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[16],
    },
    webIsbnTextsRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
    },
    webScanButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingVertical: tokens.spacing[8],
      paddingHorizontal: tokens.spacing[16],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerLowest,
      borderWidth: 1,
      borderColor: colors.action,
    },
    webScanButtonText: {
      ...tokens.typography.labelMedium,
      color: colors.action,
      fontWeight: tokens.fontWeight.semiBold,
    },
    isbnTexts: { flex: 1, gap: tokens.spacing[4] },
    isbnTitle: {
      ...tokens.typography.titleMedium,
      fontFamily: tokens.typography.displayLarge.fontFamily,
      color: colors.text,
    },
    scanActionRow: {
      width: "100%",
    },
    isbnFeedback: {
      padding: tokens.spacing[8],
      borderRadius: tokens.radius.medium,
      borderWidth: 1,
    },
    isbnFeedbackSuccess: {
      backgroundColor: colors.m3.secondaryContainer,
      borderColor: colors.action,
    },
    isbnFeedbackInfo: {
      backgroundColor: colors.m3.surfaceContainerHigh,
      borderColor: colors.m3.outlineVariant,
    },
    isbnFeedbackError: {
      backgroundColor: colors.errorContainer,
      borderColor: colors.error,
    },
    isbnFeedbackText: {
      ...tokens.typography.bodyMedium,
    },
    isbnFeedbackTextSuccess: {
      color: colors.actionDeep,
      fontWeight: tokens.fontWeight.semiBold,
    },
    isbnFeedbackTextInfo: {
      color: colors.secondaryText,
    },
    isbnFeedbackTextError: {
      color: colors.error,
    },
    dividerContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
      marginVertical: tokens.spacing[4],
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.book.paperEdge,
    },
    dividerText: {
      ...tokens.typography.labelMedium,
      color: colors.secondaryText,
      textAlign: "center",
    },
    webDividerContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[16],
      marginVertical: tokens.spacing[4],
    },
    webDividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.m3.outlineVariant,
    },
    webDividerText: {
      ...tokens.typography.labelMedium,
      color: colors.secondaryText,
    },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[8] },
    webModalitiesGrid: {
      flexDirection: "row",
      gap: tokens.spacing[12],
      width: "100%",
    },
    webModalityCard: {
      flex: 1,
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.large,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1.5,
      borderColor: colors.m3.outlineVariant,
      gap: tokens.spacing[8],
    },
    webModalityCardSelected: {
      borderColor: colors.action,
      backgroundColor: colors.m3.secondaryContainer,
    },
    webModalityHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    webModalityIconBadge: {
      width: 36,
      height: 36,
      borderRadius: tokens.radius.cardSmall,
      backgroundColor: colors.m3.surfaceContainerHigh,
      alignItems: "center",
      justifyContent: "center",
    },
    webModalityIconBadgeSelected: {
      backgroundColor: colors.soft,
    },
    webModalityRadio: {
      width: 22,
      height: 22,
      borderRadius: tokens.radius.full,
      borderWidth: 1.5,
      borderColor: colors.m3.outlineVariant,
      alignItems: "center",
      justifyContent: "center",
    },
    webModalityRadioSelected: {
      borderColor: colors.action,
    },
    webModalityRadioInner: {
      width: 10,
      height: 10,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.action,
    },
    webModalityTitle: {
      ...tokens.typography.titleMedium,
      fontWeight: tokens.fontWeight.semiBold,
      color: colors.text,
    },
    webModalityTitleSelected: {
      color: colors.actionDeep,
    },
    webModalityDesc: {
      ...tokens.typography.footnote,
      color: colors.secondaryText,
      lineHeight: 16,
    },
    photoRow: { flexDirection: "row", gap: tokens.spacing[12], alignItems: "center" },
    photoCard: {
      flexDirection: "row",
      gap: tokens.spacing[12],
      alignItems: "center",
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    fieldsContainer: {
      gap: tokens.spacing[16],
    },
    nextStepsNote: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingHorizontal: Platform.OS === "ios" ? tokens.spacing[12] : 0,
      paddingVertical: Platform.OS === "ios" ? tokens.spacing[10] : tokens.spacing[2],
    },
    nextStepsText: {
      flex: 1,
      flexShrink: 1,
    },
    webPhotoCard: {
      flexDirection: "row",
      gap: tokens.spacing[16],
      alignItems: "center",
      padding: tokens.spacing[14],
      borderRadius: tokens.radius.large,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    photoTexts: { flex: 1, gap: tokens.spacing[4] },
    webFieldsRow: {
      flexDirection: "row",
      gap: tokens.spacing[16],
      alignItems: "flex-start",
    },
    webTitleCol: { flex: 1.4 },
    webAuthorCol: { flex: 1.2 },
    webPriceCol: { flex: 0.8, minWidth: 160 },
    sectionLabel: {
      ...tokens.typography.titleMedium,
      color: colors.text,
    },
    hint: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
    },
    errorText: {
      ...tokens.typography.bodyMedium,
      color: colors.error,
    },
  });
}
