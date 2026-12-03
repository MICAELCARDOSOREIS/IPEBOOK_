import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import {
  makeAuthViewModel,
  makeBookDetailViewModel,
  makeMyListingsViewModel,
  makeNetworkStatus,
  makePublicProfileViewModel,
  makeRequestNegotiationViewModel,
  makeShareListingViewModel,
} from "@/di/container";
import { extractBookSidePhotos } from "@/model/bookPhotos";
import { BOOK_CONDITION_LABELS, type BookModality } from "@/model/entities/book";
import { formatBookLocation } from "@/model/entities/location";
import { buildBookOpenGraph } from "@/model/formatters/openGraphFormatter";
import { AppIcon } from "@/view/components/AppIcon";
import { Avatar } from "@/view/components/Avatar";
import { Breadcrumb } from "@/view/components/Breadcrumb";
import { CachedBookNotice } from "@/view/components/CachedBookNotice";
import { ErrorState } from "@/view/components/ErrorState";
import { FilledButton } from "@/view/components/FilledButton";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { ListingShareCard } from "@/view/components/ListingShareCard";
import { LoadingState } from "@/view/components/LoadingState";
import { OfflineState } from "@/view/components/OfflineState";
import { formatPrice } from "@/view/formatPrice";
import { triggerHaptic } from "@/view/haptics";
import { BookDetailHeroSection, BookDetailReportSection, DetailRow, ShareListingFeedback } from "@/view/listings/BookDetailSections";
import { ProposalSheet } from "@/view/listings/ProposalSheet";
import { PhotoGallery } from "@/view/listings/photoGallery";
import { ReservedListingSheet } from "@/view/listings/ReservedListingSheet";
import { withPress } from "@/view/pressFeedback";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, fontFamily, tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { useOnRefocus } from "@/view/useRefocusKey";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";
import { updateWebSocialMeta } from "@/view/webMeta";
import { useReloadOnReconnect } from "@/viewmodel/useReloadOnReconnect";
import { SHARE_BASE_URL } from "@/viewmodel/useShareListingViewModel";

interface ModalityThemeColors {
  background: string;
  text: string;
  label: string;
  container: string;
  onContainer: string;
  border: string;
}

function createModalityTag(colors: ColorPalette): Record<BookModality, ModalityThemeColors> {
  const brandBrown = colors.brandBrown ?? colors.badge?.trade?.background ?? "#58331F";
  const natureFoliage = colors.nature?.foliage ?? "#2B6334";
  const natureFoliageDeep = colors.nature?.foliageDeep ?? colors.badge?.sale?.background ?? "#1E4E27";
  const natureSprout = colors.nature?.sprout ?? "#EBF4EC";
  const ipeContainer = colors.ipe?.container ?? "#FEF3C7";
  const ipeOnContainer = colors.ipe?.onContainer ?? "#451A03";
  const ipeBloomDeep = colors.ipe?.bloomDeep ?? "#D97706";

  return {
    sale: { background: colors.badge?.sale?.background ?? "#1E4E27", text: colors.badge?.sale?.text ?? "#FFFFFF", label: "Venda", container: natureSprout, onContainer: natureFoliageDeep, border: natureFoliage },
    trade: { background: colors.badge?.trade?.background ?? brandBrown, text: colors.badge?.trade?.text ?? "#FFFFFF", label: "Troca", container: "#F4EAE4", onContainer: brandBrown, border: brandBrown },
    donation: { background: colors.badge?.donation?.background ?? "#F5B718", text: colors.badge?.donation?.text ?? "#451A03", label: "Doação", container: ipeContainer, onContainer: ipeOnContainer, border: ipeBloomDeep },
  };
}

export type BookDetailProps = {
  bookId: string;
  onBack: () => void;
  onNavigateToUserProfile?: (ownerId: string) => void;
  onNavigateToReport?: (bookId: string) => void;
  onNavigateToSignIn?: () => void;
  onNavigateToManageListing?: (bookId: string) => void;
  onNavigateToMyRequests?: () => void;
  onNavigateToNegotiation?: (requestId: string) => void;
  onNavigateToCategorySearch?: (category: string) => void;
  focusKey?: number;
};

export default function BookDetail({
  bookId,
  focusKey,
  onBack,
  onNavigateToUserProfile,
  onNavigateToReport,
  onNavigateToSignIn,
  onNavigateToManageListing,
  onNavigateToMyRequests,
  onNavigateToNegotiation,
  onNavigateToCategorySearch,
}: BookDetailProps) {
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const reduceTransparency = useOpaqueIosSurfaces();
  const iosGlass = isIos && !reduceTransparency;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const modalityTag = useMemo(() => createModalityTag(colors), [colors]);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [authState] = makeAuthViewModel();
  const sessionUserId = authState.user?.id ?? null;
  const [state, actions] = makeBookDetailViewModel(bookId, sessionUserId);
  const { isOnline } = makeNetworkStatus();
  useReloadOnReconnect(isOnline, actions.reload);
  useOnRefocus(focusKey, () => {
    void actions.reload();
  });
  const [negotiation, negotiationActions] = makeRequestNegotiationViewModel();
  const [share, shareActions] = makeShareListingViewModel();
  const shareButtonRef = useRef<React.ComponentRef<typeof View>>(null);
  const book = state.book;
  const [ownerProfileState] = makePublicProfileViewModel(book?.ownerId ?? "");
  const [galleryVisible, setGalleryVisible] = useState(false);
  const [reservedSheetVisible, setReservedSheetVisible] = useState(false);
  const [proposalSheetVisible, setProposalSheetVisible] = useState(false);
  const [myListingsState] = makeMyListingsViewModel(
    proposalSheetVisible && book?.modality === "trade" ? sessionUserId : null,
  );
  const [proposalSubmitting, setProposalSubmitting] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  useEffect(() => {
    if (!book) return;
    const meta = buildBookOpenGraph({
      id: book.id,
      title: book.title,
      author: book.author,
      tradeType: book.modality === "sale" ? "sell" : book.modality,
      price: book.price,
      photoUrl: book.photoUrl,
      neighborhood: book.neighborhood,
      isBox: book.isBox,
      boxVolumesCount: book.boxVolumesCount,
    });
    updateWebSocialMeta(meta);
  }, [book]);

  const guardedBack = useGuardedPress(onBack);
  const guardedNavigateToUserProfile = useGuardedPress((ownerId: string) => onNavigateToUserProfile?.(ownerId));
  const guardedNavigateToReport = useGuardedPress((id: string) => onNavigateToReport?.(id));
  const guardedNavigateToSignIn = useGuardedPress(onNavigateToSignIn);
  const guardedNavigateToManageListing = useGuardedPress((id: string) => onNavigateToManageListing?.(id));
  const guardedNavigateToNegotiation = useGuardedPress((requestId: string) => onNavigateToNegotiation?.(requestId));

  // Imagem de compartilhamento: o cartão fica fora da tela e é capturado em PNG depois que a capa carrega.
  const shareCardRef = useRef<React.ComponentRef<typeof View>>(null);
  const coverSettled = useRef(false);
  const coverWaiters = useRef<Array<() => void>>([]);
  const onCoverSettled = () => {
    coverSettled.current = true;
    coverWaiters.current.splice(0).forEach((resolve) => resolve());
  };
  const captureShareImage = async () => {
    if (book?.photoUrl && !coverSettled.current) {
      await new Promise<void>((resolve) => {
        coverWaiters.current.push(resolve);
        setTimeout(resolve, 2500);
      });
    }
    return captureRef(shareCardRef, { format: "png", quality: 1, result: "tmpfile" });
  };
  const sidePhotos = useMemo(() => extractBookSidePhotos(book?.photos), [book?.photos]);
  const photos = book
    ? [book.photoUrl, sidePhotos.spinePhotoUrl, sidePhotos.backPhotoUrl, ...sidePhotos.extras].filter(
        (url): url is string => Boolean(url),
      )
    : [];

  const formattedPrice = useMemo(() => {
    if (!book) return "";
    if (book.modality === "sale" && book.price != null) {
      return formatPrice(book.price);
    }
    if (book.modality === "trade") {
      return "Por outro livro";
    }
    return "Gratuito";
  }, [book]);

  const conditionLabel = (book?.condition && BOOK_CONDITION_LABELS[book.condition]) || "Bom estado";
  const categoryLabel = book?.category || "Literatura";
  const neighborhoodLabel = formatBookLocation(book?.neighborhood);
  const primaryActionLabel = book ? PRIMARY_ACTION_LABEL[book.modality] : "";
  const insets = useSafeAreaInsets();
  const wideWeb = useIsWideWeb();
  const heroColors = book ? modalityTag[book.modality] : null;

  const isOwner = Boolean(sessionUserId && book && book.ownerId === sessionUserId);
  const activeRequestId = negotiation.activeRequestId;
  const isAccepted = negotiation.activeRequestStatus === "accepted";
  const isRequested = Boolean(book && (negotiation.requestedListingIds.includes(book.id) || Boolean(activeRequestId)));

  const { checkActiveRequest } = negotiationActions;
  useEffect(() => {
    if (book?.id && sessionUserId && book.ownerId !== sessionUserId) {
      void checkActiveRequest(book.id, sessionUserId);
    }
  }, [book?.id, sessionUserId, book?.ownerId, checkActiveRequest]);

  const navigateToActiveNegotiation = useCallback(() => {
    if (activeRequestId && onNavigateToNegotiation) {
      guardedNavigateToNegotiation(activeRequestId);
    } else {
      onNavigateToMyRequests?.();
    }
  }, [activeRequestId, onNavigateToNegotiation, guardedNavigateToNegotiation, onNavigateToMyRequests]);

  const handlePrimaryAction = useCallback(() => {
    if (!book) return;
    if (Platform.OS === "ios") {
      triggerHaptic("selection");
    }
    if (!sessionUserId) {
      guardedNavigateToSignIn();
      return;
    }
    if (isRequested) {
      navigateToActiveNegotiation();
      return;
    }
    setProposalError(null);
    setProposalSheetVisible(true);
  }, [book, sessionUserId, isRequested, navigateToActiveNegotiation, guardedNavigateToSignIn]);

  const handleProposalSubmit = useCallback(
    async (options: { initialMessage?: string; offeredBookId?: string }) => {
      if (!isOnline || !book || !sessionUserId) return;
      setProposalSubmitting(true);
      setProposalError(null);
      try {
        const created = await negotiationActions.request(book.id, sessionUserId, options);
        if (created) {
          setProposalSheetVisible(false);
          if (onNavigateToNegotiation) {
            guardedNavigateToNegotiation(created.id);
          } else {
            onNavigateToMyRequests?.();
          }
        }
      } catch (err) {
        setProposalError(err instanceof Error ? err.message : "Não foi possível enviar a proposta.");
      } finally {
        setProposalSubmitting(false);
      }
    },
    [book, isOnline, sessionUserId, negotiationActions, onNavigateToNegotiation, guardedNavigateToNegotiation, onNavigateToMyRequests],
  );

  const handleStatusPress = () => {
    if (!book) return;
    if (book.status === "reserved" || book.status === "delivered") {
      if (isOwner) {
        guardedNavigateToManageListing(book.id);
      } else if (isRequested) {
        navigateToActiveNegotiation();
      } else {
        setReservedSheetVisible(true);
      }
      return;
    }
    if (isRequested) {
      navigateToActiveNegotiation();
    }
  };

  const statusA11yLabel = useMemo(() => {
    if (!book) return "";
    if (book.status === "reserved") {
      if (isOwner) return "Livro reservado. Toque para gerenciar anúncio e acompanhar";
      if (isRequested) return "Livro reservado para você. Toque para ver seus pedidos";
      return "Livro reservado. Toque para saber mais e entrar na lista de espera";
    }
    if (book.status === "delivered") {
      if (isOwner) return "Livro entregue. Toque para gerenciar anúncio";
      if (isRequested) return "Livro entregue. Toque para ver seus pedidos";
      return "Livro entregue. Toque para saber mais";
    }
    if (isRequested) {
      return "Negociação solicitada. Toque para ver seus pedidos";
    }
    return "";
  }, [book, isOwner, isRequested]);

  const shareableListing = useMemo(
    () =>
      book
        ? {
            title: book.title,
            author: book.author,
            modality: book.modality,
            price: book.price,
            neighborhood: book.neighborhood,
            condition: book.condition,
            category: book.category,
            isBox: book.isBox,
            boxVolumesCount: book.boxVolumesCount,
            photoUrl: book.photoUrl,
          }
        : undefined,
    [book],
  );

  const handleShareLink = useCallback(() => {
    void shareActions.share(book?.id ?? bookId, shareableListing, captureShareImage);
  }, [book?.id, bookId, shareableListing, shareActions, captureShareImage]);

  const primaryActionNode =
    book && !state.loading ? (
      book.status === "reserved" || book.status === "delivered" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={statusA11yLabel}
          onPress={handleStatusPress}
          style={withPress([
            styles.statusButton,
            book.status === "reserved" ? styles.statusButtonReserved : styles.statusButtonDelivered,
            book.status === "reserved" && heroColors
              ? {
                  backgroundColor: heroColors.container,
                  borderColor: heroColors.border,
                  borderWidth: 1.5,
                }
              : null,
          ])}
        >
          <Text
            style={[
              styles.statusButtonText,
              book.status === "reserved" ? styles.statusTextReserved : styles.statusTextDelivered,
              book.status === "reserved" && heroColors
                ? { color: heroColors.onContainer }
                : null,
            ]}
          >
            {book.status === "delivered" ? "Entregue" : "Reservado"}
          </Text>
        </Pressable>
      ) : !sessionUserId ? (
        onNavigateToSignIn ? (
          <FilledButton
            label={primaryActionLabel}
            disabled={!isOnline}
            onPress={guardedNavigateToSignIn}
            backgroundColor={heroColors?.background}
            textColor={heroColors?.text}
          />
        ) : null
      ) : book.ownerId !== sessionUserId ? (
        isRequested ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={statusA11yLabel}
            onPress={navigateToActiveNegotiation}
            style={withPress([
              styles.statusButton,
              isAccepted ? styles.statusButtonAccepted : styles.statusButtonRequested,
              isAccepted && heroColors
                ? { backgroundColor: heroColors.background }
                : heroColors
                  ? {
                      backgroundColor: heroColors.container,
                      borderColor: heroColors.border,
                      borderWidth: 1.5,
                    }
                  : null,
            ])}
          >
            <Text
              style={[
                styles.statusButtonText,
                isAccepted ? styles.statusTextAccepted : styles.statusTextRequested,
                isAccepted && heroColors
                  ? { color: heroColors.text }
                  : heroColors
                    ? { color: heroColors.onContainer }
                    : null,
              ]}
            >
              {isAccepted ? "Combinar encontro" : "Negociação solicitada"}
            </Text>
          </Pressable>
        ) : (
          <FilledButton
            label={primaryActionLabel}
            disabled={!isOnline}
            loading={negotiation.pendingListingId === book.id}
            loadingLabel="Solicitando negociação"
            onPress={handlePrimaryAction}
            backgroundColor={heroColors?.background}
            textColor={heroColors?.text}
          />
        )
      ) : isOwner && onNavigateToManageListing ? (
        <FilledButton
          label="Gerenciar anúncio"
          onPress={() => guardedNavigateToManageListing(book.id)}
          backgroundColor={heroColors?.background}
          textColor={heroColors?.text}
        />
      ) : null
    ) : null;

  const actionBar = primaryActionNode ? (
    <View style={[styles.bottomBar, wideWeb && styles.bottomBarWide]}>
      <View style={styles.primarySlot}>{primaryActionNode}</View>
    </View>
  ) : null;

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.page}>
      {isIos && !wideWeb && scrolledPastHero && insets.top > 0 ? (
        reduceTransparency ? (
          <View pointerEvents="none" style={[styles.iosStatusBarShield, styles.iosStatusBarShieldOpaque, { height: insets.top }]} />
        ) : (
          <View pointerEvents="none" style={[styles.iosStatusBarShield, { height: insets.top }]}>
            <IosGlassBackdrop />
          </View>
        )
      ) : null}
      <ScrollView
        {...standardVerticalScrollProps} bounces={false} contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={isIos && !wideWeb ? 16 : undefined}
        onScroll={
          isIos && !wideWeb
            ? (e) => {
                const passed = e.nativeEvent.contentOffset.y > 180;
                if (passed !== scrolledPastHero) setScrolledPastHero(passed);
              }
            : undefined
        }
        contentContainerStyle={[
          wideWeb ? styles.scrollContentWide : styles.scrollContent,
          {
            paddingBottom:
              !wideWeb && actionBar
                ? tokens.spacing[24]
                : scrollBottomPadding.withoutBottomBar + insets.bottom,
          },
        ]}
      >
        {wideWeb ? (
          <Breadcrumb
            items={[
              { label: "Explorar", onPress: guardedBack, accessibilityLabel: "Voltar para Explorar" },
              ...(book?.category
                ? [
                    {
                      label: book.category,
                      onPress: onNavigateToCategorySearch ? () => onNavigateToCategorySearch(book.category as string) : undefined,
                      accessibilityLabel: `Ver livros de ${book.category}`,
                    },
                  ]
                : []),
              ...(book ? [{ label: book.title, isCurrent: true }] : []),
            ]}
          />
        ) : null}
        {/* 1. Capa em destaque na cor da modalidade (Figma `03.01`–`03.03`), indo até a barra de status. */}
        <BookDetailHeroSection
          book={book}
          photos={photos}
          wideWeb={wideWeb}
          topInset={insets.top}
          heroBackgroundColor={heroColors?.background}
          sharing={share.sharing}
          isFavorite={state.isFavorite}
          favoriteLoading={state.favoriteLoading}
          favoriteDisabled={!isOnline}
          onBack={guardedBack}
          onShareLink={handleShareLink}
          shareButtonRef={shareButtonRef}
          onToggleFavorite={() => void actions.toggleFavorite(sessionUserId)}
          onOpenGallery={() => setGalleryVisible(true)}
        />

        {state.loading ? (
          <View style={styles.status}>
            <LoadingState label="Carregando anúncio" variant="detail" />
          </View>
        ) : state.error ? (
          <View style={styles.status}>
            {isOnline ? (
              <ErrorState message={state.error} onRetry={() => void actions.reload()} />
            ) : (
              <OfflineState autoRetry={false} onRetry={actions.reload} />
            )}
          </View>
        ) : book ? (
          <View style={[styles.content, wideWeb && styles.contentWide]}>
            <CachedBookNotice cachedAt={state.cachedAt} variant="detail" />
            {/* 2. Título, autor, valor e etiqueta da modalidade */}
            <View style={styles.titleSection}>
              <Text accessibilityRole="header" style={styles.title}>{book.title}</Text>
              <Text style={styles.author}>{book.author}</Text>
            </View>
            <View style={styles.priceRow}>
              <View style={styles.priceRowMain}>
                <Text style={styles.priceValue}>{formattedPrice}</Text>
                <View style={[styles.tag, { backgroundColor: modalityTag[book.modality].background }]}>
                  <Text style={[styles.tagText, { color: modalityTag[book.modality].text }]}>
                    {modalityTag[book.modality].label}
                  </Text>
                </View>
                {book.isBox ? (
                  <View
                    style={[
                      styles.tag,
                      { backgroundColor: colors.m3.secondaryContainer },
                    ]}
                  >
                    <Text style={[styles.tagText, { color: colors.m3.onSecondaryContainer }]}>
                      {book.boxVolumesCount ? `Box (${book.boxVolumesCount} volumes)` : "Box / Coleção"}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  ownerProfileState.profile?.name?.trim()
                    ? `Anunciado por ${ownerProfileState.profile.name.trim()}`
                    : "Anunciado por outro membro da comunidade"
                }
                hitSlop={4}
                onPress={() => guardedNavigateToUserProfile(book.ownerId)}
                style={withPress([styles.inlineSellerPill, iosGlass && styles.iosGlassPill])}
              >
                {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassPillShape} /> : null}
                <Avatar
                  name={ownerProfileState.profile?.name?.trim() || "Comunidade"}
                  photoUrl={ownerProfileState.profile?.photoUrl}
                  size={28}
                />
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.inlineSellerName}>
                  {ownerProfileState.profile?.name?.trim() || "Anunciante"}
                </Text>
                <AppIcon name="chevronRight" size={16} color={colors.m3.onSurfaceVariant} />
              </Pressable>
            </View>

            {wideWeb ? actionBar : null}

            {/* 3. Cartão da modalidade (troca e doação) */}
            {book.modality !== "sale" ? (
              <View
                style={[
                  styles.modalityCard,
                  { backgroundColor: modalityTag[book.modality].background },
                  iosGlass && styles.iosGlassCard,
                ]}
              >
                {iosGlass ? (
                  <IosGlassBackdrop
                    tintColor={modalityTag[book.modality].background}
                    style={styles.iosGlassCardShape}
                  />
                ) : null}
                <AppIcon
                  name={book.modality === "trade" ? "swap" : "info"}
                  size={20}
                  color={modalityTag[book.modality].text}
                />
                <View style={styles.modalityCardText}>
                  <Text style={[styles.modalityCardTitle, { color: modalityTag[book.modality].text }]}>
                    {book.modality === "trade" ? "Aceita em troca" : "Doação para quem vai ler"}
                  </Text>
                  <Text style={[styles.modalityCardBody, { color: modalityTag[book.modality].text }]}>
                    {book.modality === "trade"
                      ? "Combine pelo chat qual livro oferecer. Levem os dois exemplares e confiram antes de trocar."
                      : "Sem cobrança pelo exemplar. Retirada em local público, combinada pelo chat."}
                  </Text>
                </View>
              </View>
            ) : null}

            {book.synopsis ? (
              <View style={styles.synopsisSection}>
                <Text accessibilityRole="header" style={styles.synopsisTitle}>Sinopse</Text>
                <Text style={styles.synopsisText}>{book.synopsis}</Text>
              </View>
            ) : null}

            {/* 4. Detalhes: conservação, categoria e retirada */}
            <View style={[styles.detailList, iosGlass && styles.iosGlassCard]}>
              {iosGlass ? <IosGlassBackdrop style={styles.iosGlassCardShape} /> : null}
              {book.isBox ? (
                <DetailRow
                  icon="conservation"
                  label="Formato"
                  value={book.boxVolumesCount ? `Box / Coleção (${book.boxVolumesCount} volumes)` : "Box / Coleção"}
                  containerColor={heroColors?.container}
                  iconColor={heroColors?.onContainer}
                />
              ) : null}
              <DetailRow icon="conservation" label="Conservação" value={conditionLabel} containerColor={heroColors?.container} iconColor={heroColors?.onContainer} />
              <DetailRow icon="category" label="Categoria" value={categoryLabel} containerColor={heroColors?.container} iconColor={heroColors?.onContainer} />
              {/* Dados da edição, preenchidos pelo ISBN (Spec 097). */}
              {book.publisher ? <DetailRow icon="info" label="Editora" value={book.publisher} containerColor={heroColors?.container} iconColor={heroColors?.onContainer} /> : null}
              {book.pageCount ? <DetailRow icon="conservation" label="Páginas" value={String(book.pageCount)} containerColor={heroColors?.container} iconColor={heroColors?.onContainer} /> : null}
              {book.publicationYear ? <DetailRow icon="info" label="Ano" value={String(book.publicationYear)} containerColor={heroColors?.container} iconColor={heroColors?.onContainer} /> : null}
              <DetailRow icon="place" label="Retirada" value={neighborhoodLabel} last containerColor={heroColors?.container} iconColor={heroColors?.onContainer} />
            </View>

            {book.description ? (
              <Text style={styles.descriptionText}>{book.description}</Text>
            ) : null}

            {/* Banner de negociação em andamento quando o usuário já solicitou o livro */}
            {isRequested && !isOwner ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isAccepted ? "Pedido aceito! Toque para combinar o encontro" : "Negociação em andamento. Toque para ver detalhes"}
                onPress={navigateToActiveNegotiation}
                style={withPress([
                  styles.activeNegotiationBanner,
                  heroColors && {
                    backgroundColor: heroColors.container,
                    borderColor: heroColors.border,
                  },
                  iosGlass && styles.iosGlassCard,
                ])}
              >
                {iosGlass ? (
                  <IosGlassBackdrop
                    tintColor={heroColors?.container}
                    isInteractive
                    style={styles.iosGlassCardShape}
                  />
                ) : null}
                <View style={[styles.activeNegotiationIconBox, heroColors && { backgroundColor: heroColors.background }]}>
                  <AppIcon name="chat" size={24} color={heroColors?.text ?? colors.nature.foliage} />
                </View>
                <View style={styles.activeNegotiationContent}>
                  <Text style={[styles.activeNegotiationTitle, heroColors && { color: heroColors.onContainer }]}>
                    {isAccepted ? "Pedido aceito!" : "Você já solicitou este exemplar"}
                  </Text>
                  <Text style={[styles.activeNegotiationBody, heroColors && { color: heroColors.onContainer }]}>
                    {isAccepted ? "Toque aqui para combinar o encontro em Piripiri." : "Toque aqui para ver a negociação e combinar os detalhes."}
                  </Text>
                </View>
                <AppIcon name="chevronRight" size={20} color={heroColors?.onContainer ?? colors.m3.onSurfaceVariant} />
              </Pressable>
            ) : null}

            {wideWeb ? (
              <View style={styles.safeMeetingCard}>
                <AppIcon name="place" size={20} color={colors.m3.onSecondaryContainer} />
                <View style={styles.safeMeetingText}>
                  <Text style={styles.safeMeetingTitle}>Encontro recomendado</Text>
                  <Text style={styles.safeMeetingBody}>Prefira locais públicos. Pague só depois de conferir o exemplar.</Text>
                </View>
              </View>
            ) : null}

            {isOnline && state.favoriteError ? (
              <Text accessibilityRole="alert" style={styles.requestError}>{state.favoriteError}</Text>
            ) : null}
            {negotiation.errorListingId === book.id && !isRequested ? (
              negotiation.error?.includes("pedido pendente") ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Você já tem uma proposta para este anúncio. Toque para ver a negociação"
                  onPress={navigateToActiveNegotiation}
                  style={withPress([styles.activeNegotiationBanner, iosGlass && styles.iosGlassCard])}
                >
                  {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassCardShape} /> : null}
                  <View style={styles.activeNegotiationIconBox}>
                    <AppIcon name="chat" size={24} color={colors.nature.foliage} />
                  </View>
                  <View style={styles.activeNegotiationContent}>
                    <Text style={styles.activeNegotiationTitle}>Proposta já enviada</Text>
                    <Text style={styles.activeNegotiationBody}>Toque aqui para acompanhar a conversa e combinar o encontro.</Text>
                  </View>
                  <AppIcon name="chevronRight" size={20} color={colors.m3.onSurfaceVariant} />
                </Pressable>
              ) : (
                <Text accessibilityRole="alert" style={styles.requestError}>{negotiation.error}</Text>
              )
            ) : null}

            {onNavigateToReport && (!sessionUserId || book.ownerId !== sessionUserId) ? (
              <BookDetailReportSection onPress={() => guardedNavigateToReport(book.id)} />
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Cartão da imagem de compartilhamento: fora da tela e invisível ao leitor de tela, só para a captura. */}
      {book ? (
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={styles.offscreen}
        >
          <ListingShareCard
            ref={shareCardRef}
            book={book}
            url={`${SHARE_BASE_URL}/livro/${book.id}`}
            onCoverSettled={onCoverSettled}
          />
        </View>
      ) : null}

      {/* 6. Barra fixa inferior: ação principal por modalidade */}
      {actionBar && !wideWeb ? (
        <SafeAreaView
          edges={["bottom"]}
          style={[
            styles.bottomBarContainer,
            isIos && !reduceTransparency && styles.iosBottomBarGlass,
          ]}
        >
          {isIos && !reduceTransparency ? (
            <IosGlassBackdrop />
          ) : null}
          {actionBar}
        </SafeAreaView>
      ) : null}

      {photos.length > 0 ? (
        <PhotoGallery
          photos={photos}
          visible={galleryVisible}
          onClose={() => setGalleryVisible(false)}
        />
      ) : null}

      <ShareListingFeedback
        state={share}
        onDismissCopied={shareActions.dismissLinkCopied}
        onDismissError={shareActions.dismissError}
        shareButtonRef={shareButtonRef}
      />

      {book ? (
        <ReservedListingSheet
          visible={reservedSheetVisible}
          onClose={() => setReservedSheetVisible(false)}
          status={book.status === "delivered" ? "delivered" : "reserved"}
          category={book.category}
          isFavorite={state.isFavorite}
          favoriteLoading={state.favoriteLoading}
          favoriteDisabled={!isOnline}
          onToggleFavorite={() => {
            if (!sessionUserId) {
              setReservedSheetVisible(false);
              onNavigateToSignIn?.();
              return;
            }
            void actions.toggleFavorite(sessionUserId);
          }}
          onSearchCategory={(cat) => {
            setReservedSheetVisible(false);
            onNavigateToCategorySearch?.(cat);
          }}
          onViewOwnerProfile={() => {
            setReservedSheetVisible(false);
            onNavigateToUserProfile?.(book.ownerId);
          }}
          ownerName={ownerProfileState.profile?.name}
        />
      ) : null}

      {book ? (
        <ProposalSheet
          visible={proposalSheetVisible}
          onClose={() => setProposalSheetVisible(false)}
          targetBook={book}
          userBooks={myListingsState.books}
          loadingBooks={myListingsState.loading}
          submitting={proposalSubmitting}
          submitDisabled={!isOnline}
          error={isOnline ? proposalError : "Conecte-se à internet para enviar a proposta."}
          onSubmit={handleProposalSubmit}
        />
      ) : null}
    </SafeAreaView>
  );
}

const PRIMARY_ACTION_LABEL: Record<BookModality, string> = {
  sale: "Tenho interesse",
  trade: "Propor troca",
  donation: "Quero receber",
};

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    offscreen: { position: "absolute", left: 0, top: 0, opacity: 0, zIndex: -1 },
    page: { flex: 1, backgroundColor: colors.background },
    iosStatusBarShield: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 10,
      backgroundColor: "transparent",
      overflow: "hidden",
    },
    iosStatusBarShieldOpaque: {
      backgroundColor: colors.background,
    },
    scrollContent: { paddingBottom: tokens.spacing[32] },
    // Web larga (Figma `03.01`): capa à esquerda e cartão de ações à direita, centralizado em WEB_MAX_WIDTH.
    scrollContentWide: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
      columnGap: tokens.spacing[32],
      rowGap: tokens.spacing[16],
      width: "100%",
      maxWidth: WEB_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: WEB_GUTTER,
      paddingTop: tokens.spacing[20],
      paddingBottom: tokens.spacing[32],
    },
    safeMeetingCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
      padding: tokens.spacing[16],
      borderRadius: tokens.radius.card,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      marginTop: "auto",
    },
    safeMeetingText: { flex: 1, gap: tokens.spacing[2] },
    safeMeetingTitle: { ...tokens.typography.labelLarge, color: colors.m3.onSurface },
    safeMeetingBody: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
    contentWide: {
      flex: 1,
      minWidth: 420,
      maxWidth: 680,
      padding: tokens.spacing[28],
      gap: tokens.spacing[16],
      borderRadius: tokens.radius.xxl,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      backgroundColor: colors.m3.surfaceContainerLow,
    },
    bottomBarWide: { paddingHorizontal: 0, paddingVertical: 0 },
    status: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: tokens.spacing[16], paddingTop: tokens.spacing[20], alignItems: "center", },
    errorText: { ...tokens.typography.bodyLarge, color: colors.error, textAlign: "center", },
    content: { paddingHorizontal: tokens.spacing[16], paddingTop: tokens.spacing[20], gap: tokens.spacing[16], },
    titleSection: { gap: tokens.spacing[4] },
    title: { ...tokens.typography.brandSection, color: colors.brandBrown, },
    author: { ...tokens.typography.bodyLarge, color: colors.m3.onSurfaceVariant },
    priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.spacing[8] },
    priceRowMain: { flexDirection: "row", alignItems: "center", flexShrink: 0, gap: tokens.spacing[8] },
    inlineSellerPill: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[8], flexShrink: 1, minHeight: 40, paddingLeft: tokens.spacing[6], paddingRight: tokens.spacing[10], paddingVertical: tokens.spacing[4], borderRadius: tokens.radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.book.paperEdge },
    inlineSellerName: { flexShrink: 1, ...tokens.typography.labelLarge, fontFamily: fontFamily.medium, color: colors.m3.onSurface },
    priceValue: { ...tokens.typography.titleBar, fontWeight: tokens.fontWeight.bold, color: colors.m3.onSurface },
    tag: { borderRadius: tokens.radius.full, paddingHorizontal: tokens.spacing[10], paddingVertical: tokens.spacing[3] },
    tagText: { ...tokens.typography.labelMedium },
    modalityCard: { flexDirection: "row", gap: tokens.spacing[12], borderRadius: tokens.radius.card, padding: tokens.spacing[16], },
    modalityCardText: { flex: 1, gap: tokens.spacing[2] },
    modalityCardTitle: { ...tokens.typography.bodyLarge, fontWeight: tokens.fontWeight.semiBold },
    modalityCardBody: { ...tokens.typography.bodyMedium },
    detailList: { backgroundColor: colors.surface, borderRadius: tokens.radius.card, borderWidth: 1, borderColor: colors.book.paperEdge, paddingHorizontal: tokens.spacing[16], paddingVertical: tokens.spacing[4], ...iosNeutralCardStyle(colors) },
    synopsisSection: { gap: tokens.spacing[10], paddingVertical: tokens.spacing[4] },
    synopsisTitle: { ...tokens.typography.titleMedium, fontFamily: fontFamily.semiBold, color: colors.m3.onSurface },
    synopsisText: { ...tokens.typography.subheadline, lineHeight: 25, letterSpacing: 0.15, color: colors.m3.onSurfaceVariant },
    descriptionText: { ...tokens.typography.bodyLarge, color: colors.m3.onSurface },
    bottomBarContainer: { backgroundColor: colors.m3.surfaceContainer, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.book.paperEdge, overflow: "hidden" },
    iosBottomBarGlass: { backgroundColor: "transparent", borderTopColor: "transparent" },
    iosGlassPill: { borderCurve: "continuous", backgroundColor: "transparent", borderColor: "transparent", overflow: "hidden" },
    iosGlassPillShape: { ...StyleSheet.absoluteFill, borderRadius: tokens.radius.full, overflow: "hidden" },
    iosGlassCard: { borderRadius: tokens.radius.xl, borderCurve: "continuous", backgroundColor: "transparent", borderColor: "transparent", overflow: "hidden" },
    iosGlassCardShape: { ...StyleSheet.absoluteFill, borderRadius: tokens.radius.xl, overflow: "hidden" },
    bottomBar: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12], paddingHorizontal: tokens.spacing[16], paddingVertical: tokens.spacing[12], },
    primarySlot: { flex: 1 },
    statusButton: { flex: 1, minHeight: 52, borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", paddingHorizontal: tokens.spacing[16], },
    statusButtonReserved: { backgroundColor: colors.m3.tertiaryContainer, },
    statusButtonDelivered: { backgroundColor: colors.m3.surfaceContainerHighest, },
    statusButtonRequested: { backgroundColor: colors.m3.surfaceContainerHighest, },
    statusButtonAccepted: { backgroundColor: colors.nature.foliage, },
    statusButtonText: { ...tokens.typography.bodyLarge, fontWeight: tokens.fontWeight.semiBold, },
    statusTextReserved: { color: colors.m3.onTertiaryContainer, },
    statusTextDelivered: { color: colors.m3.onSurfaceVariant, },
    statusTextRequested: { ...tokens.typography.bodyMedium, fontWeight: tokens.fontWeight.semiBold, color: colors.m3.onSurfaceVariant, },
    statusTextAccepted: { ...tokens.typography.bodyLarge, fontWeight: tokens.fontWeight.semiBold, color: colors.m3.onPrimary, },
    activeNegotiationBanner: { flexDirection: "row", alignItems: "center", backgroundColor: colors.nature.sprout, borderRadius: tokens.radius.card, padding: tokens.spacing[16], gap: tokens.spacing[12], borderWidth: 1, borderColor: colors.nature.foliage },
    activeNegotiationIconBox: { width: tokens.spacing[40], height: tokens.spacing[40], borderRadius: tokens.radius.full, backgroundColor: colors.nature.onFoliage, alignItems: "center", justifyContent: "center", },
    activeNegotiationContent: { flex: 1, gap: tokens.spacing[2], },
    activeNegotiationTitle: { ...tokens.typography.bodyLarge, fontWeight: tokens.fontWeight.bold, color: colors.nature.foliageDeep, },
    activeNegotiationBody: { ...tokens.typography.bodyMedium, color: colors.nature.foliageDeep, },
    reserved: { ...tokens.typography.labelLarge, color: colors.m3.onTertiaryContainer, backgroundColor: colors.m3.tertiaryContainer, paddingHorizontal: tokens.spacing[16], paddingVertical: tokens.spacing[8], borderRadius: tokens.radius.full, overflow: "hidden" },
    requested: { ...tokens.typography.bodyMedium, color: colors.action, fontWeight: tokens.fontWeight.semiBold },
    requestError: { ...tokens.typography.bodyMedium, color: colors.error },
  });
}
