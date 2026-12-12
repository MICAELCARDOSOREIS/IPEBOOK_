import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  makeEditListingViewModel,
  makeListingPhotoViewModel,
  makeNetworkStatus,
  makeProfileViewModel,
  makeUserPreferencesViewModel,
} from "@/di/container";
import type { BookCondition, BookModality } from "@/model/entities/book";
import {
  BOOK_CATEGORIES,
  BOOK_CONDITION_LABELS,
  BOOK_CONDITIONS,
  MAX_BOOK_DESCRIPTION_LENGTH,
} from "@/model/entities/book";
import {
  BATALHA_MEETING_POINT_ADDRESS,
  BATALHA_MEETING_POINT_NAME,
  DEFAULT_BATALHA_CITY,
  DEFAULT_PIRIPIRI_LOCATION,
  formatRegionalCityState,
  PIRIPIRI_MEETING_POINT_NAMES,
  resolveRegionalCityLabel,
} from "@/model/entities/location";
import type { ImageSource } from "@/model/services/iImagePickerService";
import { categoryTone } from "@/view/categoryTone";
import { AddPhotoCard } from "@/view/components/AddPhotoCard";
import { AppIcon } from "@/view/components/AppIcon";
import { Breadcrumb } from "@/view/components/Breadcrumb";
import { Checkbox } from "@/view/components/Checkbox";
import { Chip } from "@/view/components/Chip";
import { ErrorState } from "@/view/components/ErrorState";
import { FilledButton } from "@/view/components/FilledButton";
import { ImageCropModal } from "@/view/components/ImageCropModal";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { LoadingState } from "@/view/components/LoadingState";
import { OfflineState } from "@/view/components/OfflineState";
import { OpenAppSettingsButton } from "@/view/components/OpenAppSettingsButton";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { PermissionPromptDialog } from "@/view/components/PermissionPromptDialog";
import { PhotoSourceSheet } from "@/view/components/PhotoSourceSheet";
import { ScrollEdgeScreen, ScrollEdgeScrollView } from "@/view/components/ScrollEdgeScreen";
import { TextButton } from "@/view/components/TextButton";
import { TextField } from "@/view/components/TextField";
import { TopAppBar } from "@/view/components/TopAppBar";
import { formatPrice } from "@/view/formatPrice";
import { createEditListingStyles, EDIT_WIDE_MAX_WIDTH } from "@/view/listings/editListingStyles";
import { hasPhotoPermission } from "@/view/listings/photoPermission";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { useKeyboardVisible } from "@/view/useKeyboardVisible";

export type EditListingProps = {
  bookId: string;
  sessionUserId: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
};

const MODALITIES: { value: BookModality; label: string }[] = [
  { value: "sale", label: "Venda" },
  { value: "trade", label: "Troca" },
  { value: "donation", label: "Doação" },
];

/** Categorias canônicas oferecidas na publicação e edição (ADR 0109). */
const CATEGORIES = BOOK_CATEGORIES;

/** Figma `04.09 · Editar anúncio` (nó `19:242`). */
export default function EditListing({
  bookId,
  sessionUserId,
  onSaved,
  onCancel,
}: EditListingProps) {
  const guardedCancel = useGuardedPress(onCancel);
  const guardedSaved = useGuardedPress(onSaved);
  const [state, actions] = makeEditListingViewModel(bookId, sessionUserId);
  const [profileState] = makeProfileViewModel(sessionUserId);
  const [preferencesState] = makeUserPreferencesViewModel(sessionUserId);
  const [photoState, photoActions] = makeListingPhotoViewModel(sessionUserId);
  const userCity = resolveRegionalCityLabel(
    profileState.profile?.storeAddress ??
      preferencesState.preferences?.neighborhood ??
      state.book?.city ??
      state.neighborhood,
  );
  const { isOnline } = makeNetworkStatus();
  const { colors } = useTheme();
  const styles = useMemo(() => createEditListingStyles(colors), [colors]);
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [sheetSlot, setSheetSlot] = useState<{ slot: "cover" | "extra"; index?: number } | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{
    slot: "cover" | "extra";
    index?: number;
    source: ImageSource;
  } | null>(null);
  // Web larga: metadados à esquerda e fotos compactas, negociação e ações à direita.
  const wide = useIsWideWeb();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const isKeyboardVisible = useKeyboardVisible();
  const scrollRef = useRef<any>(null);
  const focusScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authorInputRef = useRef<any>(null);
  const descInputRef = useRef<any>(null);
  const priceInputRef = useRef<any>(null);
  const remainingDescriptionChars = MAX_BOOK_DESCRIPTION_LENGTH - state.description.length;
  const descriptionTooLong = remainingDescriptionChars < 0;
  const parsedPrice = Number(state.price.trim().replace(",", "."));
  const priceHelperText =
    state.price.trim().length > 0 && Number.isFinite(parsedPrice) && parsedPrice > 0
      ? `Será exibido como ${formatPrice(parsedPrice)}`
      : "Informe o valor em reais (R$)";
  const sectionFieldBg = colors.m3.surfaceContainerLow;

  const displayedCategories = useMemo(() => {
    if (state.category && !(CATEGORIES as readonly string[]).includes(state.category)) {
      return [state.category, ...CATEGORIES];
    }
    return CATEGORIES;
  }, [state.category]);

  const scrollFocusedFieldIntoView = useCallback(() => {
    // Na Web o próprio navegador gerencia rolagem e foco sem competir com scrollTo.
    if (wide || Platform.OS === "web") return;
    if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
    focusScrollTimerRef.current = setTimeout(() => {
      const focused = (TextInput as unknown as { State?: { currentlyFocusedInput?: () => unknown } }).State?.currentlyFocusedInput?.();
      if (focused && scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard) {
        scrollRef.current.scrollResponderScrollNativeHandleToKeyboard(focused, 96, true);
      }
    }, 80);
  }, [wide]);

  useEffect(() => {
    if (wide || Platform.OS === "web") return undefined;
    const subs = [
      Keyboard.addListener("keyboardDidShow", scrollFocusedFieldIntoView),
      ...(Platform.OS === "ios" ? [Keyboard.addListener("keyboardWillShow", scrollFocusedFieldIntoView)] : []),
    ];
    return () => {
      if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
      for (const sub of subs) sub.remove();
    };
  }, [wide, scrollFocusedFieldIntoView]);

  const handleSubmit = async () => {
    Keyboard.dismiss();
    const result = await actions.submit();
    if (result) guardedSaved();
  };

  const handleRemoveExtraPhoto = (index: number) => {
    if (actions.setPhotoAt) actions.setPhotoAt(index, "");
    else actions.removePhoto(index);
  };

  const handleChoosePhoto = (slot: "cover" | "extra", source: ImageSource, slotIndex?: number) => {
    const side =
      slot === "cover" ? "cover" : slotIndex === 0 ? "spine" : slotIndex === 1 ? "back" : undefined;
    void photoActions.choose(source, side).then((url) => {
      if (!url) return;
      if (slot === "cover") actions.setPhotoUrl(url);
      else if (slotIndex !== undefined && actions.setPhotoAt) actions.setPhotoAt(slotIndex, url);
      else actions.addPhoto(url);
    });
  };

  const bookSide =
    sheetSlot?.slot === "cover"
      ? "cover"
      : sheetSlot?.index === 0
        ? "spine"
        : sheetSlot?.index === 1
          ? "back"
          : undefined;
  const photoTitle =
    bookSide === "spine" ? "Foto da lombada" : bookSide === "back" ? "Foto do verso" : "Foto da capa";

  if (state.loading) {
    return (
      <SafeAreaView style={styles.page}>
        <TopAppBar contentMaxWidth={wide ? EDIT_WIDE_MAX_WIDTH : 480} title="Editar anúncio" onBack={guardedCancel} />
        <View style={styles.statusContainer}>
          <LoadingState
            label="Carregando anúncio"
            srText="Carregando dados do anúncio…"
            variant="form"
          />
        </View>
      </SafeAreaView>
    );
  }

  if (state.error && !state.book) {
    return (
      <SafeAreaView style={styles.page}>
        <TopAppBar contentMaxWidth={wide ? EDIT_WIDE_MAX_WIDTH : 480} title="Editar anúncio" onBack={guardedCancel} />
        <View style={styles.statusContainer}>
          {isOnline ? (
            <ErrorState message={state.error} onRetry={() => void actions.load()} />
          ) : (
            <OfflineState onRetry={() => void actions.load()} />
          )}
          {onCancel && (
            <View style={styles.backButtonContainer}>
              <FilledButton label="Voltar" onPress={guardedCancel} />
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const photosSection = (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Fotos do livro</Text>
        <Text style={styles.sectionHint}>
          {wide ? "Clique em um espaço para trocar ou no X para remover" : "Toque para trocar ou no X para remover"}
        </Text>
      </View>
      <View testID="edit-listing-photo-grid" style={wide ? styles.photoGridWide : styles.photoGrid}>
        <AddPhotoCard
          label="Foto da capa"
          photoUrl={state.photoUrl || undefined}
          onPress={() => setSheetSlot({ slot: "cover" })}
          onRemovePhoto={() => {
            actions.setPhotoUrl("");
            setShowPhotoInput(false);
          }}
          style={wide ? styles.coverSlotWide : styles.coverSlot}
        />
        <View style={wide ? styles.sideSlotsWide : styles.sideSlots}>
          <AddPhotoCard
            label="Lombada"
            photoUrl={state.photos[0] || undefined}
            onPress={() => setSheetSlot({ slot: "extra", index: 0 })}
            onRemovePhoto={() => handleRemoveExtraPhoto(0)}
            style={wide ? styles.sideSlotWide : styles.sideSlot}
          />
          <AddPhotoCard
            label="Verso"
            photoUrl={state.photos[1] || undefined}
            onPress={() => setSheetSlot({ slot: "extra", index: 1 })}
            onRemovePhoto={() => handleRemoveExtraPhoto(1)}
            style={wide ? styles.sideSlotWide : styles.sideSlot}
          />
        </View>
      </View>
      {photoState.uploading ? (
        <View accessibilityLiveRegion="polite" style={styles.uploadingRow}>
          <ActivityIndicator color={colors.action} accessibilityLabel="Enviando foto" />
          <Text style={styles.photoHelperText}>Enviando a foto…</Text>
        </View>
      ) : null}
      {photoState.error ? (
        <View style={styles.photoErrorBlock}>
          <InlineErrorCard message={photoState.error} />
          {Platform.OS === "ios" && photoState.permissionDenied ? <OpenAppSettingsButton /> : null}
        </View>
      ) : null}
      {showPhotoInput ? (
        <View style={styles.photoUrlBlock}>
          <TextField
            label="URL da foto da capa"
            labelBackgroundColor={sectionFieldBg}
            value={state.photoUrl}
            onChangeText={actions.setPhotoUrl}
            editable={!state.saving}
            placeholder="https://exemplo.com/capa.jpg"
            autoCapitalize="none"
            onFocus={scrollFocusedFieldIntoView}
          />
          <View style={styles.photoLinkToggleRow}>
            <TextButton
              label="Ocultar link da capa"
              disabled={state.saving}
              onPress={() => setShowPhotoInput(false)}
            />
          </View>
        </View>
      ) : (
        <View style={styles.photoLinkToggleRow}>
          <TextButton
            label={state.photoUrl ? "Editar link da capa" : "Prefiro colar o link da capa"}
            disabled={state.saving}
            onPress={() => setShowPhotoInput(true)}
          />
        </View>
      )}
    </View>
  );

  const titleField = (
    <TextField
      label="Título do livro"
      labelBackgroundColor={sectionFieldBg}
      value={state.title}
      onChangeText={actions.setTitle}
      editable={!state.saving}
      placeholder="Ex: Dom Casmurro"
      returnKeyType="next"
      onSubmitEditing={() => authorInputRef.current?.focus?.()}
      onFocus={scrollFocusedFieldIntoView}
    />
  );

  const authorField = (
    <TextField
      inputRef={authorInputRef}
      label="Autor do livro"
      labelBackgroundColor={sectionFieldBg}
      value={state.author}
      onChangeText={actions.setAuthor}
      editable={!state.saving}
      placeholder="Ex: Machado de Assis"
      returnKeyType="next"
      onSubmitEditing={() => descInputRef.current?.focus?.()}
      onFocus={scrollFocusedFieldIntoView}
    />
  );

  const aboutBookSection = (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Sobre o livro</Text>
        <Text style={styles.sectionHint}>Título, autor e estado do exemplar</Text>
      </View>

      {wide ? (
        <View testID="edit-listing-title-author-row" style={styles.wideTextFieldsRow}>
          <View style={styles.wideTextFieldHalf}>{titleField}</View>
          <View style={styles.wideTextFieldHalf}>{authorField}</View>
        </View>
      ) : (
        <>
          {titleField}
          {authorField}
        </>
      )}

      <View style={styles.field}>
        <View style={styles.fieldHeaderRow}>
          <Text style={styles.sectionLabel}>Categoria</Text>
          <Text style={styles.fieldHint}>{state.category || "Opcional"}</Text>
        </View>
        <View style={styles.categoryRow} testID="edit-listing-category-row">
          {displayedCategories.map((category) => (
            <Chip
              key={category}
              size="compact"
              label={category}
              accessibilityLabel={`Categoria ${category}`}
              tone={categoryTone(category)}
              selected={state.category === category}
              onPress={() => actions.setCategory(state.category === category ? "" : category)}
              disabled={state.saving}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <View style={styles.fieldHeaderRow}>
          <Text style={styles.sectionLabel}>Estado de conservação</Text>
          <Text style={styles.fieldHint}>Opcional</Text>
        </View>
        <View style={styles.modalityRow}>
          {BOOK_CONDITIONS.map((condition: BookCondition) => (
            <Chip
              key={condition}
              size="compact"
              label={BOOK_CONDITION_LABELS[condition]}
              accessibilityLabel={`Conservação ${BOOK_CONDITION_LABELS[condition]}`}
              selected={state.condition === condition}
              onPress={() =>
                actions.setCondition(state.condition === condition ? null : condition)
              }
              disabled={state.saving}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.sectionLabel}>Formato do anúncio</Text>
        <Checkbox
          label="Box ou coleção de livros"
          description="Marque se este anúncio reúne mais de um volume"
          checked={Boolean(state.isBox)}
          onChange={actions.setIsBox}
          disabled={state.saving}
        />
        {state.isBox ? (
          <View style={styles.boxVolumesField}>
            <TextField
              label="Volumes (opcional)"
              labelBackgroundColor={sectionFieldBg}
              value={state.boxVolumesCount}
              onChangeText={actions.setBoxVolumesCount}
              editable={!state.saving}
              placeholder="Ex: 3, 5, 7"
              keyboardType="number-pad"
              iosKeyboardDone
              returnKeyType="done"
              helperText="De 2 a 100 volumes componentes da coleção"
              onFocus={scrollFocusedFieldIntoView}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  const descriptionSection = (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Descrição e detalhes</Text>
        <Text style={styles.sectionHint}>Conte sobre marcas de uso, edição ou grifos</Text>
      </View>
      <TextField
        inputRef={descInputRef}
        label="Descrição"
        labelBackgroundColor={sectionFieldBg}
        value={state.description}
        onChangeText={actions.setDescription}
        editable={!state.saving}
        placeholder="Ex: Marcas leves de uso, páginas completas."
        maxLength={MAX_BOOK_DESCRIPTION_LENGTH}
        multiline
        onFocus={scrollFocusedFieldIntoView}
        error={
          descriptionTooLong
            ? `A descrição deve ter no máximo ${MAX_BOOK_DESCRIPTION_LENGTH} caracteres.`
            : undefined
        }
      />
      <View style={styles.descriptionFooterRow}>
        <Text style={[styles.photoHelperText, descriptionTooLong && styles.descriptionCounterError]}>
          {remainingDescriptionChars >= 0
            ? `Restam ${remainingDescriptionChars} caracteres`
            : `Limite excedido em ${Math.abs(remainingDescriptionChars)} caracteres`}
        </Text>
        <Text style={[styles.photoHelperText, descriptionTooLong && styles.descriptionCounterError]}>
          {`${state.description.length}/${MAX_BOOK_DESCRIPTION_LENGTH}`}
        </Text>
      </View>
    </View>
  );

  const negotiationSection = (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Negociação e retirada</Text>
        <Text style={styles.sectionHint}>Como quer circular este livro em Piripiri</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.sectionLabel}>Modalidade</Text>
        <View style={styles.modalityRow}>
          {MODALITIES.map((m) => (
            <Chip
              key={m.value}
              label={m.label}
              accessibilityLabel={`Modalidade ${m.label}`}
              tone={colors.badge[m.value]}
              selected={state.modality === m.value}
              onPress={() => actions.setModality(m.value)}
              disabled={state.saving}
            />
          ))}
        </View>
      </View>

      {state.modality === "sale" && (
        <TextField
          inputRef={priceInputRef}
          label="Preço do livro"
          labelBackgroundColor={sectionFieldBg}
          value={state.price}
          onChangeText={actions.setPrice}
          editable={!state.saving}
          keyboardType="decimal-pad"
          iosKeyboardDone
          placeholder="Ex: 29,90"
          helperText={priceHelperText}
          returnKeyType="done"
          onFocus={scrollFocusedFieldIntoView}
        />
      )}

      <View style={styles.field}>
        <View style={styles.fieldHeaderRow}>
          <Text style={styles.sectionLabel}>Local de retirada</Text>
          <Text style={styles.fieldHint}>Opcional</Text>
        </View>
        <View style={styles.modalityRow}>
          {userCity === DEFAULT_BATALHA_CITY ? (
            <View style={{ gap: 6 }}>
              <Chip
                label={BATALHA_MEETING_POINT_NAME}
                accessibilityLabel={`Ponto de encontro ${BATALHA_MEETING_POINT_NAME}`}
                selected={
                  state.neighborhood === BATALHA_MEETING_POINT_NAME ||
                  state.neighborhood === DEFAULT_BATALHA_CITY ||
                  !state.neighborhood.trim()
                }
                onPress={() => actions.setNeighborhood(BATALHA_MEETING_POINT_NAME)}
                disabled={state.saving}
              />
              <Text style={styles.fieldHint}>{BATALHA_MEETING_POINT_ADDRESS}</Text>
            </View>
          ) : (
            PIRIPIRI_MEETING_POINT_NAMES.map((locationName) => {
              const isSelected = state.neighborhood === locationName;
              return (
                <Chip
                  key={locationName}
                  label={locationName}
                  accessibilityLabel={`Ponto de encontro ${locationName}`}
                  selected={isSelected}
                  onPress={() =>
                    actions.setNeighborhood(isSelected ? DEFAULT_PIRIPIRI_LOCATION : locationName)
                  }
                  disabled={state.saving}
                />
              );
            })
          )}
        </View>
        <View style={styles.cityInfoRow}>
          <AppIcon name="place" size={15} color={colors.secondaryText} />
          <Text style={styles.cityInfoText}>
            {`Retirada presencial em ${formatRegionalCityState(userCity)}`}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <ScrollEdgeScreen edges={wide ? ["top", "left", "right", "bottom"] : ["top", "left", "right"]} style={styles.page} header={<TopAppBar contentMaxWidth={wide ? EDIT_WIDE_MAX_WIDTH : 480} title="Editar anúncio" onBack={guardedCancel} />}>
      <ScrollEdgeScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: wide
              ? tokens.spacing[48]
              : isKeyboardVisible
                ? tokens.spacing[32]
                : scrollBottomPadding.withBottomBar,
          },
        ]}
        {...standardVerticalScrollProps}
      >
        <View style={[styles.content, wide && styles.contentWide]}>
          {wide ? (
            <View style={styles.wideIntro}>
              <Breadcrumb
                items={[
                  { label: "Estante", onPress: () => guardedCancel(), accessibilityLabel: "Voltar para Estante" },
                  { label: state.title || "Anúncio", onPress: () => guardedCancel() },
                  { label: "Editar", isCurrent: true },
                ]}
                style={styles.breadcrumb}
              />
              <Text style={styles.subtitle}>Atualize as informações do seu livro.</Text>
            </View>
          ) : (
            <Text style={styles.subtitle}>Atualize as informações do seu livro.</Text>
          )}

          {wide ? (
            <View testID="edit-listing-wide-columns" style={[styles.columns, styles.columnsWide]}>
              <View testID="edit-listing-wide-left" style={[styles.column, styles.wideLeftColumn]}>
                {aboutBookSection}
                {descriptionSection}
              </View>
              <View testID="edit-listing-wide-right" style={[styles.column, styles.wideRightColumn]}>
                {photosSection}
                {negotiationSection}
                <View style={[styles.sectionCard, styles.wideActionsCard]} testID="edit-listing-wide-actions">
                  {state.error ? (
                    <Text accessibilityRole="alert" style={styles.errorText}>
                      {state.error}
                    </Text>
                  ) : null}

                  {state.success ? (
                    <Text accessibilityRole="alert" style={styles.successText}>
                      Anúncio atualizado com sucesso!
                    </Text>
                  ) : null}

                  <View style={styles.wideActionsRow}>
                    {onCancel ? (
                      <View style={styles.wideCancelButton}>
                        <OutlinedButton
                          label="Cancelar"
                          disabled={state.saving}
                          onPress={guardedCancel}
                        />
                      </View>
                    ) : null}
                    <View style={styles.widePrimaryButton}>
                      <FilledButton
                        label="Salvar alterações"
                        loading={state.saving}
                        loadingLabel="Salvando"
                        disabled={state.saving}
                        onPress={() => void handleSubmit()}
                      />
                    </View>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.columns}>
              <View style={styles.column}>
                {photosSection}
                {aboutBookSection}
              </View>
              <View style={styles.column}>
                {descriptionSection}
                {negotiationSection}
              </View>
            </View>
          )}

          <PhotoSourceSheet
            visible={sheetSlot !== null}
            title={photoTitle}
            bookSide={bookSide}
            onChoose={(source) => {
              const slot = sheetSlot;
              setSheetSlot(null);
              if (!slot) return;
              void hasPhotoPermission(source).then((granted) => {
                if (granted) {
                  handleChoosePhoto(slot.slot, source, slot.index);
                } else {
                  setPendingPhoto({ ...slot, source });
                }
              });
            }}
            onClose={() => setSheetSlot(null)}
          />

          <PermissionPromptDialog
            permission="photos"
            status={pendingPhoto ? "explain" : "idle"}
            onAllow={() => {
              const pending = pendingPhoto;
              setPendingPhoto(null);
              if (pending) handleChoosePhoto(pending.slot, pending.source, pending.index);
            }}
            onLater={() => setPendingPhoto(null)}
            onDismiss={() => setPendingPhoto(null)}
          />

          <ImageCropModal
            visible={Boolean(photoState.pendingCrop)}
            image={photoState.pendingCrop?.raw ?? null}
            side={photoState.pendingCrop?.side}
            aspect={photoState.pendingCrop?.aspect ?? [5, 8]}
            onConfirm={(crop) => void photoActions.confirmCrop(crop)}
            onCancel={photoActions.cancelCrop}
          />
        </View>
      </ScrollEdgeScrollView>

      {!wide && !isKeyboardVisible ? (
        <SafeAreaView
          edges={["bottom"]}
          style={[styles.actionBar, isIos && (iosGlass ? styles.iosActionBarGlass : styles.iosActionBarOpaque)]}
          testID="edit-listing-action-bar"
        >
          {isIos && iosGlass ? <IosGlassBackdrop style={StyleSheet.absoluteFill} /> : null}
          <View style={styles.actionBarInner}>
            {state.error ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {state.error}
              </Text>
            ) : null}

            {state.success ? (
              <Text accessibilityRole="alert" style={styles.successText}>
                Anúncio atualizado com sucesso!
              </Text>
            ) : null}

            <View style={styles.actionBarRow}>
              {onCancel ? (
                <View style={styles.actionBarCancel}>
                  <TextButton
                    label="Cancelar"
                    disabled={state.saving}
                    onPress={guardedCancel}
                  />
                </View>
              ) : null}
              <View style={styles.actionBarPrimary}>
                <FilledButton
                  label="Salvar alterações"
                  loading={state.saving}
                  loadingLabel="Salvando"
                  disabled={state.saving}
                  onPress={() => void handleSubmit()}
                />
              </View>
            </View>
          </View>
        </SafeAreaView>
      ) : null}
    </ScrollEdgeScreen>
  );
}
