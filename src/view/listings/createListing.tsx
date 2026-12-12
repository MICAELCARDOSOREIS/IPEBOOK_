import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Keyboard, Platform, type ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { makeCreateListingViewModel, makeListingPhotoViewModel, makeNetworkStatus, makeProfileViewModel, makeUserPreferencesViewModel } from "@/di/container";
import type { Book } from "@/model/entities/book";
import { BOOK_CONDITION_LABELS } from "@/model/entities/book";
import { BATALHA_MEETING_POINT_NAME, DEFAULT_BATALHA_CITY, formatListingPreviewLocation, resolveRegionalCityLabel } from "@/model/entities/location";
import { AppIcon } from "@/view/components/AppIcon";
import { BookCover } from "@/view/components/BookCover";
import { Dialog } from "@/view/components/Dialog";
import { FilledButton } from "@/view/components/FilledButton";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { ModalityCoverArea } from "@/view/components/ModalityCoverArea";
import { ScrollEdgeScreen, ScrollEdgeScrollView } from "@/view/components/ScrollEdgeScreen";
import { StepProgress } from "@/view/components/StepProgress";
import { Tag } from "@/view/components/Tag";
import { TextButton } from "@/view/components/TextButton";
import { TopAppBar } from "@/view/components/TopAppBar";
import { CreateListingStep1 } from "@/view/listings/createListingStep1";
import { CreateListingStep2 } from "@/view/listings/createListingStep2";
import { CreateListingStep3 } from "@/view/listings/createListingStep3";
import { CreateListingSuccess } from "@/view/listings/createListingSuccess";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, tokens } from "@/view/tokens";
import { useFormErrorAnnouncer } from "@/view/useFormErrorAnnouncer";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { useKeyboardVisible } from "@/view/useKeyboardVisible";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";
import {
  type ListingBasicsErrors,
  validateListingBasics,
} from "@/viewmodel/listingBasicsValidation";

export type CreateListingProps = {
  sessionUserId: string | null;
  /** Rascunho no servidor a retomar (Spec 017), vindo da rota `/rascunhos`. */
  initialDraftId?: string;
  onCreated?: () => void;
  onCancel?: () => void;
  onViewMyListings?: () => void;
  onGoHome?: () => void;
  onOpenTerms?: () => void;
};

const TOTAL_STEPS = 3;

const STEP_TITLES: Record<number, string> = {
  1: "Anunciar livro",
  2: "Fotos do livro",
  3: "Revisão e publicação",
};

const STEP_LABELS: Record<number, string> = { 1: "Livro", 2: "Fotos", 3: "Revisão e publicação" };

/**
 * Fluxo de publicação em três etapas, conforme o Figma `04.01 · Anunciar — etapa 1` (nó
 * `12:210`), `04.04 · Mostre seu livro` (nó `28:685`) e `04.05 · Detalhes do livro` (nó
 * `12:360`), terminando em `04.07 · Anúncio publicado` (nó `12:418`).
 */
export default function CreateListing({
  sessionUserId,
  initialDraftId,
  onCreated,
  onCancel,
  onViewMyListings,
  onGoHome,
  onOpenTerms,
}: CreateListingProps) {
  const guardedCancel = useGuardedPress(onCancel);
  const guardedViewMyListings = useGuardedPress(onViewMyListings);
  const guardedGoHome = useGuardedPress(onGoHome);
  const guardedCreated = useGuardedPress(onCreated);
  const [state, actions] = makeCreateListingViewModel();
  const [profileState] = makeProfileViewModel(sessionUserId);
  const [preferencesState] = makeUserPreferencesViewModel(sessionUserId);
  const userCity = resolveRegionalCityLabel(
    profileState.profile?.storeAddress ?? preferencesState.preferences?.neighborhood,
  );
  const { isOnline } = makeNetworkStatus();
  const [photoState, photoActions] = makeListingPhotoViewModel(sessionUserId);
  const { colors } = useTheme();
  const wideWeb = useIsWideWeb();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const isKeyboardVisible = useKeyboardVisible();
  const styles = useMemo(() => createStyles(colors, wideWeb), [colors, wideWeb]);
  const [step, setStep] = useState(1);
  const [confirmSaveForLater, setConfirmSaveForLater] = useState(false);
  const [localDraftSavedNotice, setLocalDraftSavedNotice] = useState(false);
  const [published, setPublished] = useState<Book | null>(null);
  // Erros da etapa 1 só aparecem depois da primeira tentativa de avançar.
  const [basicsTouched, setBasicsTouched] = useState(false);
  const errorRef = useFormErrorAnnouncer(state.error);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(false);

  const hasDraftContent = Boolean(
    state.isbn.trim() ||
      state.title.trim() ||
      state.author.trim() ||
      state.description.trim() ||
      state.photoUrl.trim() ||
      state.neighborhood.trim() ||
      state.category.trim() ||
      state.price.trim() ||
      state.photos.length > 0 ||
      state.condition !== null,
  );

  useEffect(() => {
    if (initialDraftId) {
      let active = true;
      void actions.loadServerDraft(initialDraftId).then((step) => {
        if (active && step) {
          setStep(step);
        }
      });
      return () => {
        active = false;
      };
    }
    void actions.loadDraft();
  }, [initialDraftId]);

  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      return;
    }
    if (hasDraftContent && !published && !state.success) {
      void actions.saveDraft();
    }
  }, [
    hasDraftContent,
    published,
    state.success,
    state.isbn,
    state.title,
    state.author,
    state.category,
    state.modality,
    state.price,
    state.city,
    state.neighborhood,
    state.condition,
    state.description,
    state.photoUrl,
    state.photos,
    actions,
  ]);

  const basicsErrors: ListingBasicsErrors = basicsTouched
    ? validateListingBasics({
        title: state.title,
        author: state.author,
        modality: state.modality,
        price: state.price,
      })
    : {};

  // Cada etapa começa do topo, senão a nova tela abre no meio do conteúdo anterior.
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
  }, [step]);

  useEffect(() => {
    if (state.city !== userCity) actions.setCity(userCity);
  }, [userCity, state.city, actions.setCity]);

  useEffect(() => {
    if (userCity === DEFAULT_BATALHA_CITY && !state.neighborhood.trim() && !initialDraftId) {
      actions.setNeighborhood(BATALHA_MEETING_POINT_NAME);
    }
  }, [userCity, state.neighborhood, initialDraftId, actions.setNeighborhood]);

  // No Android, o botão/gesto Voltar recua uma etapa em vez de abandonar o anúncio.
  useEffect(() => {
    if (published || step === 1) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep((current) => current - 1);
      return true;
    });
    return () => sub.remove();
  }, [published, step]);

  const handleGoToStep2 = () => {
    const errors = validateListingBasics({
      title: state.title,
      author: state.author,
      modality: state.modality,
      price: state.price,
    });
    if (Object.keys(errors).length > 0) {
      setBasicsTouched(true);
      scrollRef.current?.scrollTo?.({ y: 0, animated: true });
      return;
    }
    void actions.saveDraft();
    setStep(2);
  };

  const handleGoToStep3 = () => {
    void actions.saveDraft();
    setStep(3);
  };

  const handleSubmit = async () => {
    if (!isOnline) return;
    const result = await actions.submit(sessionUserId);
    if (result) {
      setPublished(result);
      guardedCreated();
    }
  };

  useEffect(() => {
    if (isOnline) setLocalDraftSavedNotice(false);
  }, [isOnline]);

  const handleSaveForLater = async () => {
    if (!isOnline) {
      await actions.saveDraft();
      setLocalDraftSavedNotice(true);
      return;
    }
    setLocalDraftSavedNotice(false);
    const saved = await actions.saveForLater(sessionUserId, step);
    if (saved) {
      guardedCancel();
    }
  };

  // Com a barra de ações fixa, o erro da submissão fica no fim do conteúdo rolável.
  useEffect(() => {
    if (published || !state.error) return;
    // `scrollToEnd` pode não existir no ambiente de teste do ScrollView.
    scrollRef.current?.scrollToEnd?.({ animated: true });
  }, [published, state.error]);

  const scrollFocusedFieldIntoView = useCallback(() => {
    if (wideWeb || Platform.OS === "web") return;
    if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
    focusScrollTimerRef.current = setTimeout(() => {
      const focused = (TextInput as unknown as { State?: { currentlyFocusedInput?: () => unknown } }).State?.currentlyFocusedInput?.();
      const scrollNode = scrollRef.current as
        | (React.ComponentRef<typeof ScrollView> & {
            scrollResponderScrollNativeHandleToKeyboard?: (
              nodeHandle: unknown,
              additionalOffset?: number,
              preventNegativeScrollOffset?: boolean,
            ) => void;
          })
        | null;
      if (focused && scrollNode?.scrollResponderScrollNativeHandleToKeyboard) {
        scrollNode.scrollResponderScrollNativeHandleToKeyboard(focused, 96, true);
      }
    }, 80);
  }, [wideWeb]);

  useEffect(() => {
    if (wideWeb || Platform.OS === "web") return undefined;
    const subs = [
      Keyboard.addListener("keyboardDidShow", scrollFocusedFieldIntoView),
      ...(Platform.OS === "ios" ? [Keyboard.addListener("keyboardWillShow", scrollFocusedFieldIntoView)] : []),
    ];
    return () => {
      if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
      for (const sub of subs) sub.remove();
    };
  }, [wideWeb, scrollFocusedFieldIntoView]);

  if (published) {
    return (
      <CreateListingSuccess
        published={published}
        onViewMyListings={guardedViewMyListings}
        onGoHome={guardedGoHome}
      />
    );
  }

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
      return;
    }
    guardedCancel();
  };

  const handleFocusField = (_fieldName: string, yOffset: number) => {
    // Na Web o próprio navegador gerencia rolagem e foco sem competir com scrollTo.
    if (wideWeb || Platform.OS === "web") return;
    if (Platform.OS === "ios") {
      scrollFocusedFieldIntoView();
      return;
    }
    // No mobile, rola para posicionar o campo com 20dp de respiro na área visível
    setTimeout(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, yOffset - 20),
        animated: true,
      });
    }, 100);
  };

  return (
    <ScrollEdgeScreen edges={["top", "left", "right"]} style={styles.page} header={<TopAppBar contentMaxWidth={wideWeb ? WEB_MAX_WIDTH : undefined} title={STEP_TITLES[step]} onBack={handleBack} />}>
      <ScrollEdgeScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: wideWeb
              ? 140
              : isKeyboardVisible
                ? 320
                : scrollBottomPadding.withoutBottomBar,
          },
        ]}
        {...standardVerticalScrollProps}
      >
        <View style={wideWeb ? styles.wideLayout : undefined}>
        <View style={styles.content}>
          {wideWeb ? (
            <View style={styles.webStepperCard}>
              <View style={styles.webStepperRow}>
                {/* 1. Livro */}
                <View style={[styles.webStepItem, step >= 1 && styles.webStepItemActive]}>
                  <View
                    style={[
                      styles.webStepBadge,
                      step > 1 ? styles.webStepBadgeDone : step === 1 ? styles.webStepBadgeActive : styles.webStepBadgePending,
                    ]}
                  >
                    {step > 1 ? (
                      <AppIcon name="check" size={14} color={colors.nature.onFoliage} />
                    ) : (
                      <Text style={[styles.webStepBadgeText, step === 1 && styles.webStepBadgeTextActive]}>1</Text>
                    )}
                  </View>
                  <View style={styles.webStepTextCol}>
                    <Text style={[styles.webStepTitle, step === 1 && styles.webStepTitleActive]}>Livro</Text>
                    <Text style={styles.webStepSubtitle}>Título e modalidade</Text>
                  </View>
                </View>

                <View style={[styles.webStepConnector, step > 1 && styles.webStepConnectorDone]} />

                {/* 2. Fotos */}
                <View style={[styles.webStepItem, step >= 2 && styles.webStepItemActive]}>
                  <View
                    style={[
                      styles.webStepBadge,
                      step > 2 ? styles.webStepBadgeDone : step === 2 ? styles.webStepBadgeActive : styles.webStepBadgePending,
                    ]}
                  >
                    {step > 2 ? (
                      <AppIcon name="check" size={14} color={colors.nature.onFoliage} />
                    ) : (
                      <Text style={[styles.webStepBadgeText, step === 2 && styles.webStepBadgeTextActive]}>2</Text>
                    )}
                  </View>
                  <View style={styles.webStepTextCol}>
                    <Text style={[styles.webStepTitle, step === 2 && styles.webStepTitleActive]}>Fotos</Text>
                    <Text style={styles.webStepSubtitle}>Capa, lombada e verso</Text>
                  </View>
                </View>

                <View style={[styles.webStepConnector, step > 2 && styles.webStepConnectorDone]} />

                {/* 3. Detalhes */}
                <View style={[styles.webStepItem, step >= 3 && styles.webStepItemActive]}>
                  <View
                    style={[
                      styles.webStepBadge,
                      step === 3 ? styles.webStepBadgeActive : styles.webStepBadgePending,
                    ]}
                  >
                    <Text style={[styles.webStepBadgeText, step === 3 && styles.webStepBadgeTextActive]}>3</Text>
                  </View>
                  <View style={styles.webStepTextCol}>
                    <Text style={[styles.webStepTitle, step === 3 && styles.webStepTitleActive]}>Revisão e publicação</Text>
                    <Text style={styles.webStepSubtitle}>Conservação e detalhes</Text>
                  </View>
                </View>
              </View>

              <View style={styles.webProgressTrackArea}>
                <View style={styles.webProgressTrack}>
                  <View testID="step-progress-fill" style={[styles.webProgressFill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
                </View>
                <Text style={styles.webStepAccessibilityLabel}>{`Etapa ${step} de ${TOTAL_STEPS}`}</Text>
              </View>
            </View>
          ) : (
            <StepProgress currentStep={step} totalSteps={TOTAL_STEPS} stepLabel={STEP_LABELS[step]} />
          )}

          {hasDraftContent ? (
            <View style={styles.draftBanner}>
              <View style={styles.draftBannerLeft}>
                <AppIcon name="checkCircle" size={16} color={colors.nature.foliageDeep} />
                <Text style={styles.draftBannerText}>Rascunho salvo neste aparelho</Text>
              </View>
              <TextButton
                label="Limpar"
                accessibilityLabel="Limpar rascunho"
                onPress={() => {
                  actions.reset();
                  setLocalDraftSavedNotice(false);
                  setBasicsTouched(false);
                  setStep(1);
                }}
              />
            </View>
          ) : null}

          <View style={wideWeb ? styles.formCardWeb : styles.formCardMobile}>
            {step === 1 ? (
              <CreateListingStep1
                isbn={state.isbn}
                lookingUpIsbn={state.lookingUpIsbn}
                isbnFeedback={state.isbnFeedback}
                onSetIsbn={actions.setIsbn}
                onLookupIsbn={() => void actions.lookupIsbn()}
                onScanBarcode={(code) => void actions.handleBarcodeScanned(code)}
                modality={state.modality}
                title={state.title}
                author={state.author}
                price={state.price}
                photoUrl={state.photoUrl}
                loading={state.loading}
                error={state.error}
                errorRef={errorRef}
                onSetModality={actions.setModality}
                onSetTitle={actions.setTitle}
                onSetAuthor={actions.setAuthor}
                onSetPrice={actions.setPrice}
                onSetPhotoUrl={actions.setPhotoUrl}
                fieldErrors={basicsErrors}
                onGoToPhotos={handleGoToStep2}
                onOpenTerms={onOpenTerms}
                onFocusField={handleFocusField}
              />
            ) : null}

            {step === 2 ? (
              <CreateListingStep2
                photoUrl={state.photoUrl}
                photos={state.photos}
                loading={state.loading}
                error={state.error}
                errorRef={errorRef}
                onSetPhotoUrl={actions.setPhotoUrl}
                onRemovePhoto={(index) => actions.setPhotoAt(index, "")}
                uploading={photoState.uploading}
                photoError={photoState.error}
                photoPermissionDenied={photoState.permissionDenied}
                pendingCrop={photoState.pendingCrop}
                onConfirmCrop={(crop) => void photoActions.confirmCrop(crop)}
                onCancelCrop={photoActions.cancelCrop}
                onChoosePhoto={(slot, source, slotIndex) => {
                  const side =
                    slot === "cover" ? "cover" : slotIndex === 0 ? "spine" : slotIndex === 1 ? "back" : undefined;
                  void photoActions.choose(source, side).then((url) => {
                    if (!url) return;
                    if (slot === "cover") actions.setPhotoUrl(url);
                    else if (slotIndex !== undefined) actions.setPhotoAt(slotIndex, url);
                    else actions.addPhoto(url);
                  });
                }}
              />
            ) : null}

            {step === 3 ? (
              <CreateListingStep3
                condition={state.condition}
                category={state.category}
                description={state.description}
                synopsis={state.edition.synopsis}
                neighborhood={state.neighborhood}
                userCity={userCity}
                isBox={state.isBox}
                boxVolumesCount={state.boxVolumesCount}
                loading={state.loading}
                error={state.error}
                errorRef={errorRef}
                onSetCondition={actions.setCondition}
                onSetCategory={actions.setCategory}
                onSetDescription={actions.setDescription}
                onSetNeighborhood={actions.setNeighborhood}
                onSetIsBox={actions.setIsBox}
                onSetBoxVolumesCount={actions.setBoxVolumesCount}
                onFocusField={handleFocusField}
              />
            ) : null}
          </View>
        </View>
        {wideWeb ? (
          <View style={styles.previewCard}>
            <View style={styles.previewCardHeader}>
              <Text style={styles.previewLiveText}>Prévia</Text>
              <Text style={styles.previewHint}>
                {state.title.trim()
                  ? `Como os leitores em ${state.city} verão seu anúncio`
                  : "Preencha o título para ver o anúncio como os leitores verão"}
              </Text>
            </View>
            <View style={styles.previewBook}>
              <ModalityCoverArea modality={state.modality}>
                <BookCover
                  id="previa"
                  title={state.title.trim() || "IpêBook"}
                  author={state.author.trim() || undefined}
                  photoUrl={state.photoUrl || undefined}
                  variant="card"
                />
              </ModalityCoverArea>
              {!state.photoUrl ? (
                <Text style={styles.previewCoverEmptyText}>A capa entra na próxima etapa</Text>
              ) : null}
              <View style={styles.previewMeta}>
                <Tag variant={state.modality} />
                {state.isBox ? (
                  <Tag
                    variant="box"
                    label={state.boxVolumesCount ? `Box (${state.boxVolumesCount} vols)` : "Box"}
                  />
                ) : null}
                {state.category.trim() ? (
                  <Tag variant="available" label={state.category.trim()} />
                ) : null}
                <Text style={styles.previewPrice}>
                  {state.modality === "sale"
                    ? (state.price.trim() ? `R$ ${state.price.trim()}` : "Preço a definir")
                    : state.modality === "trade"
                      ? "Para trocar"
                      : "Gratuito"}
                </Text>
              </View>
              <Text style={state.title.trim() ? styles.previewTitle : styles.previewPlaceholder}>
                {state.title.trim() || "O título aparece aqui"}
              </Text>
              <Text style={state.author.trim() ? styles.previewAuthor : styles.previewPlaceholder}>
                {state.author.trim() || "O autor aparece aqui"}
              </Text>
              <View style={styles.previewLocationRow}>
                <AppIcon name="place" size={14} color={colors.secondaryText} />
                <Text style={styles.previewLocationText}>
                  {formatListingPreviewLocation(state.neighborhood)}
                </Text>
              </View>
              {state.condition ? (
                <View style={styles.previewConditionRow}>
                  <AppIcon name="conservation" size={14} color={colors.secondaryText} />
                  <Text style={styles.previewConditionText}>
                    {BOOK_CONDITION_LABELS[state.condition]}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.previewNoteBox}>
              <View style={styles.previewNoteHeader}>
                <View style={styles.previewLockBadge}>
                  <AppIcon name="lock" size={12} color={colors.action} />
                </View>
                <Text style={styles.previewNoteTitle}>Privacidade</Text>
              </View>
              <Text style={styles.previewNote}>
                Privacidade garantida: só o bairro/local de retirada aparece no anúncio. Seu endereço residencial, telefone e e-mail nunca são exibidos.
              </Text>
            </View>
          </View>
        ) : null}
        </View>
      </ScrollEdgeScrollView>

      {/* Barra de ação: oculta no mobile enquanto o teclado estiver aberto para não encobrir os inputs */}
      {!wideWeb && isKeyboardVisible ? null : (
        <SafeAreaView
          edges={["bottom"]}
          style={[styles.actionBar, isIos && (iosGlass ? styles.iosActionBarGlass : styles.iosActionBarOpaque)]}
          testID="create-listing-action-bar"
        >
          {isIos && iosGlass ? <IosGlassBackdrop style={StyleSheet.absoluteFill} /> : null}
          <View style={styles.actionBarInner}>
            {localDraftSavedNotice ? (
              <Text accessibilityLiveRegion="polite" style={styles.offlineNotice}>
                Rascunho salvo neste aparelho. Conecte-se para publicar ou sincronizar.
              </Text>
            ) : !isOnline && step === 3 ? (
              <Text accessibilityLiveRegion="polite" style={styles.offlineNotice}>
                Conecte-se à internet para publicar.
              </Text>
            ) : null}
            {wideWeb ? (
              <View style={styles.webActionRow}>
                <View style={styles.webSecondaryActions}>
                  <TextButton
                    label="Salvar para depois"
                    disabled={state.loading}
                    onPress={() => void handleSaveForLater()}
                  />
                </View>
                <View style={styles.webPrimaryActions}>
                  {step > 1 ? (
                    <TextButton
                      label="Voltar à etapa anterior"
                      disabled={state.loading}
                      onPress={() => setStep(step - 1)}
                    />
                  ) : null}
                  <View style={styles.webPrimaryButtonWrapper}>
                    {step === 1 ? (
                      <FilledButton label="Continuar" onPress={handleGoToStep2} />
                    ) : null}

                    {step === 2 ? <FilledButton label="Usar estas fotos" onPress={handleGoToStep3} /> : null}

                    {step === 3 ? (
                      <FilledButton
                        label="Publicar anúncio"
                        disabled={!isOnline}
                        loading={state.loading}
                        loadingLabel="Publicando"
                        onPress={() => void handleSubmit()}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.actionButtonsCol}>
                {step === 1 ? (
                  <FilledButton label="Continuar" onPress={handleGoToStep2} />
                ) : null}

                {step === 2 ? <FilledButton label="Usar estas fotos" onPress={handleGoToStep3} /> : null}

                {step === 3 ? (
                  <FilledButton
                    label="Publicar anúncio"
                    disabled={!isOnline}
                    loading={state.loading}
                    loadingLabel="Publicando"
                    onPress={() => void handleSubmit()}
                  />
                ) : null}

                {/* Ações secundárias organizadas lado a lado sem quebra */}
                <View style={[styles.secondaryRow, step === 1 && styles.secondaryRowSingle]}>
                  {step > 1 ? (
                    <TextButton label="Voltar" accessibilityLabel="Voltar à etapa anterior" disabled={state.loading} onPress={() => setStep(step - 1)} />
                  ) : null}
                  <TextButton
                    label="Salvar rascunho"
                    accessibilityLabel="Salvar rascunho para depois"
                    disabled={state.loading}
                    onPress={() => {
                      if (Platform.OS === "ios") setConfirmSaveForLater(true);
                      else void handleSaveForLater();
                    }}
                  />
                </View>
              </View>
            )}
          </View>
        </SafeAreaView>
      )}
      {confirmSaveForLater ? (
        <Dialog
          visible
          title="Salvar para depois?"
          message={
            isOnline
              ? "Seu anúncio ficará em Rascunhos para você continuar quando quiser."
              : "Sem internet agora: o rascunho ficará salvo neste aparelho para você continuar depois."
          }
          confirmLabel="Salvar rascunho"
          cancelLabel="Continuar editando"
          onConfirm={() => {
            setConfirmSaveForLater(false);
            void handleSaveForLater();
          }}
          onCancel={() => setConfirmSaveForLater(false)}
        />
      ) : null}
    </ScrollEdgeScreen>
  );
}

function createStyles(colors: ColorPalette, wideWeb: boolean) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1, width: "100%" },
    scrollContent: {
      padding: wideWeb ? 0 : tokens.spacing[16],
      paddingBottom: wideWeb ? 140 : tokens.spacing[24],
    },
    wideLayout: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: tokens.spacing[32],
      width: "100%",
      maxWidth: WEB_MAX_WIDTH,
      paddingHorizontal: WEB_GUTTER,
      alignSelf: "center",
      paddingTop: tokens.spacing[8],
    },
    webStepperCard: {
      width: "100%",
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      gap: tokens.spacing[12],
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
      elevation: 1,
    },
    webStepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", },
    webStepItem: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12], opacity: 0.7, },
    webStepItemActive: { opacity: 1, },
    webStepBadge: { width: 28, height: 28, borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", },
    webStepBadgePending: { backgroundColor: colors.m3.surfaceContainerHigh, borderWidth: 1, borderColor: colors.m3.outlineVariant, },
    webStepBadgeActive: { backgroundColor: colors.action, },
    webStepBadgeDone: { backgroundColor: colors.actionDeep, },
    webStepBadgeText: { ...tokens.typography.labelSmall, color: colors.secondaryText, fontWeight: tokens.fontWeight.bold, },
    webStepBadgeTextActive: { color: colors.m3.onPrimary, },
    webStepTextCol: { gap: 2, },
    webStepTitle: { ...tokens.typography.labelLarge, fontWeight: tokens.fontWeight.semiBold, color: colors.secondaryText, },
    webStepTitleActive: { color: colors.text, fontWeight: tokens.fontWeight.bold, },
    webStepSubtitle: { ...tokens.typography.footnote, color: colors.secondaryText, fontSize: 11, },
    webStepConnector: { flex: 1, height: 2, backgroundColor: colors.m3.outlineVariant, marginHorizontal: tokens.spacing[12], },
    webStepConnectorDone: { backgroundColor: colors.action, },
    webProgressTrackArea: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: tokens.spacing[4], },
    webProgressTrack: { flex: 1, height: 4, backgroundColor: colors.m3.secondaryContainer, borderRadius: tokens.radius.full, overflow: "hidden", marginRight: tokens.spacing[12], },
    webProgressFill: { height: 4, backgroundColor: colors.action, borderRadius: tokens.radius.full, },
    webStepAccessibilityLabel: { ...tokens.typography.footnote, color: colors.secondaryText, fontSize: 12, },
    formCardMobile: { width: "100%", gap: tokens.spacing[16], },
    formCardWeb: {
      width: "100%",
      backgroundColor: colors.m3.surfaceContainerLow,
      borderRadius: tokens.radius.xl,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      padding: tokens.spacing[20],
      gap: tokens.spacing[14],
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 8,
      elevation: 1,
    },
    previewCard: {
      width: 420,
      maxWidth: "38%",
      flexShrink: 0,
      gap: tokens.spacing[16],
      padding: tokens.spacing[20],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      position: wideWeb ? ("sticky" as "relative") : "relative",
      top: tokens.spacing[24],
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 1,
    },
    previewCardHeader: { gap: tokens.spacing[6], },
    previewLiveText: { ...tokens.typography.titleMedium, color: colors.text, fontWeight: tokens.fontWeight.bold, },
    offlineNotice: { ...tokens.typography.footnote, color: colors.secondaryText, textAlign: "center" },
    previewHint: { ...tokens.typography.footnote, color: colors.secondaryText, },
    previewLabel: { ...tokens.typography.labelLarge, color: colors.m3.onSurfaceVariant },
    previewCoverEmpty: {
      height: 120,
      borderRadius: tokens.radius.large,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.m3.outline,
      backgroundColor: colors.m3.surfaceContainerLow,
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[8],
    },
    previewCoverEmptyText: { ...tokens.typography.footnote, color: colors.secondaryText, textAlign: "center", },
    previewPlaceholder: { ...tokens.typography.bodyMedium, color: colors.secondaryText, fontStyle: "italic", },
    previewBook: {
      gap: tokens.spacing[8],
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
      elevation: 1,
    },
    previewTitle: { ...tokens.typography.titleMedium, fontFamily: tokens.typography.displayLarge.fontFamily, color: colors.m3.onSurface, },
    previewAuthor: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
    previewLocationRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[4],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.book.paperEdge,
      paddingTop: tokens.spacing[8],
      marginTop: tokens.spacing[4],
    },
    previewLocationText: { ...tokens.typography.footnote, color: colors.secondaryText, fontSize: 12, },
    previewMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: tokens.spacing[8], paddingTop: tokens.spacing[4], },
    previewPrice: { ...tokens.typography.labelLarge, fontWeight: tokens.fontWeight.bold, color: colors.nature.foliageDeep, marginLeft: "auto", },
    previewConditionRow: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[4], },
    previewConditionText: { ...tokens.typography.footnote, color: colors.secondaryText, fontSize: 11, },
    previewNoteBox: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.book.paperEdge, borderRadius: tokens.radius.medium, padding: tokens.spacing[12], gap: tokens.spacing[6], },
    previewNoteHeader: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[6], },
    previewLockBadge: { width: 20, height: 20, borderRadius: tokens.radius.full, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", },
    previewNoteTitle: { ...tokens.typography.labelSmall, color: colors.actionDeep, fontWeight: tokens.fontWeight.bold, fontSize: 11, },
    previewNote: { ...tokens.typography.footnote, color: colors.m3.onSurfaceVariant, lineHeight: 16, fontSize: 11, },
    content: {
      flex: wideWeb ? 1 : undefined,
      minWidth: wideWeb ? 0 : undefined,
      width: wideWeb ? undefined : "100%",
      maxWidth: wideWeb ? undefined : 560,
      alignSelf: wideWeb ? "stretch" : "center",
      gap: tokens.spacing[16],
    },
    actionBar: {
      width: "100%",
      ...(Platform.OS === "web" ? { position: "absolute" as const, bottom: 0, left: 0, right: 0, zIndex: 10 } : {}),
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.book.paperEdge,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
      elevation: 4,
    },
    iosActionBarGlass: {
      backgroundColor: "transparent",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.glass.stroke,
      overflow: "hidden",
    },
    iosActionBarOpaque: {
      backgroundColor: colors.m3.surfaceContainer,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.ios.separator,
    },
    actionBarInner: {
      width: "100%",
      maxWidth: wideWeb ? WEB_MAX_WIDTH : 560,
      alignSelf: "center",
      paddingHorizontal: wideWeb ? WEB_GUTTER : tokens.spacing[16],
      paddingTop: Platform.OS === "ios" ? tokens.spacing[10] : tokens.spacing[16],
      paddingBottom: Platform.OS === "ios" ? tokens.spacing[2] : tokens.spacing[12],
    },
    webActionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%", },
    webSecondaryActions: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[8], },
    webPrimaryActions: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12], },
    webPrimaryButtonWrapper: { minWidth: 200, },
    actionButtonsCol: { width: wideWeb ? 640 : "100%", gap: tokens.spacing[4], },
    secondaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: tokens.spacing[8], },
    secondaryRowSingle: { justifyContent: "center", },
    draftBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[4],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.nature.sprout,
      borderWidth: 1,
      borderColor: `${colors.nature.foliage}30`,
      gap: tokens.spacing[8],
    },
    draftBannerLeft: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[6], flex: 1, },
    draftBannerText: { ...tokens.typography.labelSmall, color: colors.nature.foliageDeep, fontWeight: tokens.fontWeight.medium, },
  });
}
