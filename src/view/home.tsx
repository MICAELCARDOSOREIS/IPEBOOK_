import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  makeAuthViewModel,
  makeHomeViewModel,
  makeNavigationBadgesViewModel,
  makeNetworkStatus,
  makeNotificationsViewModel,
  makeProfileViewModel,
  makeVerifiedSeboIds,
} from "@/di/container";
import type { Book, BookModality } from "@/model/entities/book";
import { AppIcon } from "@/view/components/AppIcon";
import { CachedBookNotice } from "@/view/components/CachedBookNotice";
import { Chip } from "@/view/components/Chip";
import { ErrorState } from "@/view/components/ErrorState";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { IpeCelebrationOverlay } from "@/view/components/IpeCelebrationOverlay";
import { IpeMark } from "@/view/components/IpeMark";
import {
  resetAppLaunchCelebrationForTesting,
  triggerIpePetals,
} from "@/view/components/ipeCelebrationController";
import { LoadingState } from "@/view/components/LoadingState";
import { NeighborhoodSelectorModal } from "@/view/components/NeighborhoodSelectorModal";
import { OfflineState } from "@/view/components/OfflineState";
import { ScreenContainer } from "@/view/components/ScreenContainer";
import {
  CAROUSEL_MAX_ITEMS,
  CatalogCarousel,
  carouselOffsetFor,
  HomeEmptyCatalogSection,
  HomeShortcutsSection,
} from "@/view/home/CatalogCarousel";
import { HomeFloatingAddButton } from "@/view/home/HomeFloatingChatButton";
import { expressivePressedStyle, withPress } from "@/view/pressFeedback";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useHydratedWindowWidth, useIsWideWeb } from "@/view/useIsWideWeb";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";
import { useActiveNeighborhood } from "@/viewmodel/useActiveNeighborhood";
import { useReloadOnReconnect } from "@/viewmodel/useReloadOnReconnect";

export { carouselOffsetFor };

export type HomeProps = {
  currentNeighborhood?: string;
  onSelectNeighborhood?: () => void;
  onNavigateToSignIn?: () => void;
  onNavigateToBookDetail?: (bookId: string) => void;
  onNavigateToNotifications?: () => void;
  onNavigateToConversations?: () => void;
  onNavigateToCreateListing?: () => void;
  onNavigateToProfile?: () => void;
  /** Contador manual de conversas/mensagens não lidas (útil para testes determinísticos). */
  conversationsBadgeCount?: number;
  onNavigateToTerms?: () => void;
  onNavigateToHelp?: () => void;
  /** "Ver mais" das seções destacadas; `modality` e `neighborhood` pré-aplicam filtros na Pesquisa. */
  onNavigateToSearch?: (filter?: { modality?: BookModality; neighborhood?: string }) => void;
  /** Mudar este valor força o catálogo a recarregar (ex.: ao voltar de cadastrar um anúncio). */
  focusKey?: unknown;
  /** Incrementado ao tocar na aba Início já ativa para rolar suave ao topo (Spec 144). */
  scrollToTopTick?: number;
};
export { resetAppLaunchCelebrationForTesting };

function getBookRecency(book: Book): number {
  if (book.createdAt) {
    const time = new Date(book.createdAt).getTime();
    if (!Number.isNaN(time)) return time;
  }
  const match = book.id.match(/^book-(\d+)/);
  if (match) {
    const time = Number(match[1]);
    if (!Number.isNaN(time)) return time;
  }
  return 0;
}

export default function Home({
  currentNeighborhood,
  onSelectNeighborhood,
  onNavigateToSignIn,
  onNavigateToBookDetail,
  onNavigateToNotifications,
  onNavigateToConversations,
  onNavigateToCreateListing,
  onNavigateToProfile,
  conversationsBadgeCount: explicitConversationsBadgeCount,
  onNavigateToTerms: _onNavigateToTerms,
  onNavigateToHelp,
  onNavigateToSearch,
  focusKey,
  scrollToTopTick = 0,
}: HomeProps = {}) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollToTopTick > 0) {
      scrollRef.current?.scrollTo?.({ y: 0, animated: true });
    }
  }, [scrollToTopTick]);
  const neighborhoodHook = useActiveNeighborhood("all");
  const effectiveNeighborhood = currentNeighborhood ?? neighborhoodHook.activeNeighborhood;
  const handleSelectNeighborhood = onSelectNeighborhood ?? neighborhoodHook.openSelector;

  const [state, actions] = makeHomeViewModel();
  const verifiedSeboIds = makeVerifiedSeboIds();
  const [authState] = makeAuthViewModel();
  const [profileState] = makeProfileViewModel(authState.user?.id ?? null);
  // Mantém refresh em segundo plano para manter estado atualizado ao puxar para atualizar
  const [, notificationsActions] = makeNotificationsViewModel(authState.user?.id ?? null);
  const navBadges = makeNavigationBadgesViewModel(authState.user?.id ?? null, String(focusKey ?? "home"));
  const conversationsBadgeCount = explicitConversationsBadgeCount ?? navBadges.conversations;
  const { isOnline } = makeNetworkStatus();
  useReloadOnReconnect(isOnline, actions.reload);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const wideWeb = useIsWideWeb();
  // Os dois blocos do hero pedem 320 px cada; com o padding do cartão, só cabem lado a lado daqui para cima.
  const stackHero = useHydratedWindowWidth() < 1100;
  const isWeb = Platform.OS === "web";
  const isIos = Platform.OS === "ios";
  const reduceTransparency = useOpaqueIosSurfaces();
  const iosGlass = isIos && !reduceTransparency;
  const [selectedModality, setSelectedModality] = useState<BookModality | "all">("all");
  const [refreshing, setRefreshing] = useState(false);
  const treeRotate = useRef(new Animated.Value(0)).current;

  const guardedNavigateToSignIn = useGuardedPress(onNavigateToSignIn);
  const guardedNavigateToBookDetail = useGuardedPress(onNavigateToBookDetail);
  const handleProfilePress = useCallback(() => {
    if (onNavigateToProfile) {
      onNavigateToProfile();
    } else if (!authState.user && onNavigateToSignIn) {
      onNavigateToSignIn();
    }
  }, [onNavigateToProfile, authState.user, onNavigateToSignIn]);
  const guardedNavigateToProfile = useGuardedPress(handleProfilePress);
  const handleConversationsPress = useCallback(() => {
    if (onNavigateToConversations) {
      onNavigateToConversations();
    } else if (!authState.user && onNavigateToSignIn) {
      onNavigateToSignIn();
    }
  }, [onNavigateToConversations, authState.user, onNavigateToSignIn]);
  const guardedNavigateToConversations = useGuardedPress(handleConversationsPress);
  const handleCreateListingPress = useCallback(() => {
    if (onNavigateToCreateListing) {
      onNavigateToCreateListing();
    } else if (!authState.user && onNavigateToSignIn) {
      onNavigateToSignIn();
    }
  }, [onNavigateToCreateListing, authState.user, onNavigateToSignIn]);
  const guardedNavigateToCreateListing = useGuardedPress(handleCreateListingPress);
  const guardedNavigateToHelp = useGuardedPress(onNavigateToHelp);
  const guardedNavigateToSearch = useGuardedPress(onNavigateToSearch);

  /**
   * Faz o Ipê balançar graciosamente com a brisa e soltar sua florada de pétalas
   * douradas pelo aplicativo ao clicar na árvore.
   */
  const triggerPetals = useCallback(() => {
    Animated.sequence([
      Animated.timing(treeRotate, { toValue: 1, duration: 130, useNativeDriver: !isWeb }),
      Animated.timing(treeRotate, { toValue: -1, duration: 130, useNativeDriver: !isWeb }),
      Animated.timing(treeRotate, { toValue: 0.5, duration: 110, useNativeDriver: !isWeb }),
      Animated.timing(treeRotate, { toValue: 0, duration: 100, useNativeDriver: !isWeb }),
    ]).start();

    triggerIpePetals();
  }, [isWeb, treeRotate]);

  /** Ao puxar para atualizar (pull-to-refresh), recarrega o catálogo sem soltar pétalas */
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([actions.reload(), notificationsActions.refresh()]);
    } finally {
      setRefreshing(false);
    }
  };

  const isFirstFocus = useRef(true);
  useEffect(() => {
    if (isFirstFocus.current) {
      isFirstFocus.current = false;
      return;
    }
    void actions.reload();
    void notificationsActions.refresh();
  }, [focusKey]);

  // O tempo real pode não chegar com o app em segundo plano: ao voltar, confere os avisos de novo.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") void notificationsActions.refresh();
    });
    return () => subscription.remove();
  }, [notificationsActions]);

  const isAllCities =
    !effectiveNeighborhood ||
    effectiveNeighborhood === "all" ||
    effectiveNeighborhood === "Todas as cidades" ||
    effectiveNeighborhood === "Todos os bairros";

  const isSpecificNeighborhood =
    Boolean(effectiveNeighborhood) &&
    !isAllCities &&
    effectiveNeighborhood !== "Todos os bairros (Piripiri)" &&
    effectiveNeighborhood !== "Piripiri (Todos os locais)" &&
    effectiveNeighborhood !== "Piripiri (Todos)";

  const isCustomNeighborhood = isSpecificNeighborhood;

  const filteredBooks = useMemo(() => {
    if (selectedModality === "all") return state.books;
    return state.books.filter((b) => b.modality === selectedModality);
  }, [state.books, selectedModality]);

  const neighborhoodBooks = useMemo(() => {
    if (!isSpecificNeighborhood) {
      if (effectiveNeighborhood.toLowerCase().includes("piripiri")) {
        return filteredBooks.filter((b) => !(b.city ?? "Piripiri").toLowerCase().includes("batalha"));
      }
      return filteredBooks;
    }
    const lowerEffective = effectiveNeighborhood.toLowerCase();
    return filteredBooks.filter((b) => {
      const lowerCity = (b.city || "").toLowerCase();
      const lowerBook = (b.neighborhood || "").toLowerCase();
      if (lowerEffective === "piripiri") {
        return !lowerCity.includes("batalha") && !lowerBook.includes("batalha");
      }
      if (lowerEffective.includes("batalha")) {
        return lowerCity.includes("batalha") || lowerBook.includes("batalha");
      }
      if (!lowerBook) return false;
      return lowerBook.includes(lowerEffective) || lowerEffective.includes(lowerBook);
    });
  }, [filteredBooks, isSpecificNeighborhood, effectiveNeighborhood]);

  const sortedNeighborhoodBooks = useMemo(() => {
    return [...neighborhoodBooks].sort((a, b) => {
      const recencyA = getBookRecency(a);
      const recencyB = getBookRecency(b);
      if (recencyA !== recencyB) return recencyB - recencyA;
      return 0;
    });
  }, [neighborhoodBooks]);

  const maxRecent = CAROUSEL_MAX_ITEMS;
  const recentBooks = sortedNeighborhoodBooks.slice(0, maxRecent);
  const donationCount = state.books.filter((book) => {
    if (book.modality !== "donation") return false;
    const city = (book.city ?? "Piripiri").toLowerCase();
    if (isAllCities) return true;
    return effectiveNeighborhood.toLowerCase().includes("batalha")
      ? city.includes("batalha")
      : !city.includes("batalha");
  }).length;
  const totalBooksCount = state.books.length;
  const registeredReadersCount = useMemo(() => {
    if (typeof state.registeredReadersCount === "number" && state.registeredReadersCount > 0) {
      return state.registeredReadersCount;
    }
    const set = new Set(state.books.map((b) => b.ownerId).filter(Boolean));
    return Math.max(1, set.size);
  }, [state.books, state.registeredReadersCount]);
  const donationCitySuffix = isAllCities
    ? "em Piripiri e Batalha"
    : effectiveNeighborhood.toLowerCase().includes("batalha") ? "em Batalha" : "em Piripiri";
  const donationSummary =
    donationCount === 0
      ? `Veja as doações ${donationCitySuffix}`
      : `${donationCount} ${donationCount === 1 ? "livro gratuito" : "livros gratuitos"} ${donationCitySuffix}`;

  const displayNeighborhood = isAllCities
    ? "Todas as cidades"
    : !isSpecificNeighborhood
      ? "Piripiri"
      : effectiveNeighborhood;

  const carouselDisplayTitle = isCustomNeighborhood
    ? `Em ${effectiveNeighborhood}`
    : "Perto de você";

  const mobileTopBar = wideWeb ? null : (
    <View style={[styles.topBar, styles.topBarFixed, isIos && { backgroundColor: "transparent" }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Selecionar local: ${displayNeighborhood}`}
        hitSlop={{ top: tokens.spacing[4], bottom: tokens.spacing[4] }}
        onPress={handleSelectNeighborhood}
        style={({ pressed }) => [
          styles.neighborhoodPill,
          isIos && (iosGlass ? styles.iosNeighborhoodPillGlass : styles.iosNeighborhoodPillOpaque),
          pressed && styles.profileButtonPressed,
        ]}
      >
        {iosGlass ? <IosGlassBackdrop style={styles.iosTopGlassShape} /> : null}
        <AppIcon name="place" size={20} color={colors.m3.primary} />
        <Text numberOfLines={1} style={styles.neighborhoodText}>{displayNeighborhood}</Text>
        <AppIcon name="chevronDown" size={20} color={colors.m3.onSurfaceVariant} />
      </Pressable>

      <View style={styles.topRightActions}>
        {authState.loading ? null : authState.user ? (
          <>
            <Pressable
              testID="home-top-conversations-button"
              accessibilityRole="button"
              accessibilityLabel={
                conversationsBadgeCount > 0
                  ? `Abrir conversas, ${conversationsBadgeCount} ${conversationsBadgeCount === 1 ? "nova" : "novas"}`
                  : "Abrir conversas"
              }
              hitSlop={{ top: tokens.spacing[4], bottom: tokens.spacing[4], left: tokens.spacing[4], right: tokens.spacing[4] }}
              onPress={() => guardedNavigateToConversations()}
              style={({ pressed }) => [
                styles.topIconButton,
                isIos && (iosGlass ? styles.iosTopIconGlass : styles.iosTopIconOpaque),
                pressed && styles.profileButtonPressed,
              ]}
            >
              {iosGlass ? (
                <IosGlassBackdrop style={styles.iosTopGlassShape} />
              ) : null}
              <AppIcon name="chat" size={20} color={isIos ? colors.m3.primary : colors.m3.onSurfaceVariant} />
              {conversationsBadgeCount > 0 ? (
                <View style={styles.topIconBadge} testID="home-top-conversations-badge">
                  <Text style={styles.topIconBadgeText}>
                    {conversationsBadgeCount > 9 ? "9+" : conversationsBadgeCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              testID="home-top-profile-button"
              accessibilityRole="button"
              accessibilityLabel={
                authState.user.name ? `Meu perfil, ${authState.user.name}` : "Meu perfil"
              }
              hitSlop={{ top: tokens.spacing[4], bottom: tokens.spacing[4], left: tokens.spacing[4], right: tokens.spacing[4] }}
              onPress={() => guardedNavigateToProfile()}
              style={({ pressed }) => [
                styles.profileButton,
                isIos && (iosGlass ? styles.iosTopIconGlass : styles.iosTopIconOpaque),
                pressed && styles.profileButtonPressed,
              ]}
            >
              {iosGlass && !profileState.profile?.photoUrl ? (
                <IosGlassBackdrop style={styles.iosTopGlassShape} />
              ) : null}
              {profileState.profile?.photoUrl ? (
                <Image
                  source={{ uri: profileState.profile.photoUrl }}
                  accessibilityLabel={authState.user.name ?? "Meu perfil"}
                  style={styles.profileAvatarImage}
                  resizeMode="cover"
                />
              ) : (
                <AppIcon name="person" size={22} color={isIos ? colors.m3.primary : colors.m3.onSurfaceVariant} />
              )}
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Entrar no aplicativo"
            hitSlop={{ top: tokens.spacing[6], bottom: tokens.spacing[6] }}
            onPress={() => guardedNavigateToSignIn()}
            style={withPress(styles.sessionPill)}
          >
            <Text style={styles.sessionPillText}>Entrar</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const listHeader = (
    <View style={[styles.headerContainer, wideWeb && styles.headerContainerWide]}>

      {/* 2. Manchete Editorial com o Ipê de Piripiri (Figma 02.01 / Spec 078) */}
      <View style={[styles.heroSection, wideWeb && styles.heroSectionWide]}>
        <View style={[styles.heroRow, wideWeb && styles.heroRowWide, wideWeb && stackHero && styles.heroRowStacked]}>
          <View style={[styles.heroTextContainer, wideWeb && styles.heroTextContainerWide, wideWeb && stackHero && styles.heroColStacked]}>
            {wideWeb ? (
              <View style={styles.heroLocationRowWide}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Selecionar local: ${displayNeighborhood}`}
                  onPress={handleSelectNeighborhood}
                  style={withPress(styles.neighborhoodPill)}
                >
                  <AppIcon name="place" size={18} color={colors.m3.primary} />
                  <Text numberOfLines={1} style={styles.neighborhoodText}>{displayNeighborhood}</Text>
                  <AppIcon name="chevronDown" size={18} color={colors.m3.onSurfaceVariant} />
                </Pressable>
              </View>
            ) : null}

            <Text accessibilityRole="header" style={[styles.heroTitle, wideWeb && styles.heroTitleWide]}>
              Encontre sua próxima história.
            </Text>
            <Text style={[styles.heroSubtitle, wideWeb && styles.heroSubtitleWide]}>
              Compre, troque ou receba livros sob a florada do Ipê de Piripiri.
            </Text>

            {wideWeb && totalBooksCount > 0 ? (
              <View style={styles.statsBannerWide} testID="home-community-stats">
                <View style={styles.statItemWide}>
                  <Text style={styles.statNumberWide}>{totalBooksCount}</Text>
                  <Text style={styles.statLabelWide}>
                    {totalBooksCount === 1 ? "livro anunciado" : "livros anunciados"}
                  </Text>
                </View>
                <View style={styles.statDividerWide} />
                <View style={styles.statItemWide}>
                  <Text style={styles.statNumberWide}>{registeredReadersCount}</Text>
                  <Text style={styles.statLabelWide}>
                    {registeredReadersCount === 1 ? "leitor no IpêBook" : "leitores no IpêBook"}
                  </Text>
                </View>
                <View style={styles.statDividerWide} />
                <View style={styles.statItemWide}>
                  <Text style={styles.statNumberWide}>{donationCount}</Text>
                  <Text style={styles.statLabelWide}>
                    {donationCount === 1 ? "doação disponível" : "doações disponíveis"}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {wideWeb ? (
            <View style={[styles.heroAsideWide, stackHero && styles.heroColStacked]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Celebrar florada do Ipê"
                onPress={triggerPetals}
                style={({ pressed }) => [
                  styles.heroCelebrationCardWide,
                  isWeb && ({ cursor: "pointer", userSelect: "none" } as any),
                  pressed && expressivePressedStyle,
                ]}
              >
                <View style={styles.heroCelebrationRowWide}>
                  <Animated.View
                    style={{
                      transform: [
                        {
                          rotate: treeRotate.interpolate({
                            inputRange: [-1, 0, 1],
                            outputRange: ["-7deg", "0deg", "7deg"],
                          }),
                        },
                      ],
                    }}
                  >
                    <IpeMark size={88} />
                  </Animated.View>
                  <View style={styles.heroCelebrationTextsWide}>
                    <Text style={styles.heroCelebrationTitleWide}>Florada do Ipê</Text>
                    <Text style={styles.heroCelebrationBodyWide}>
                      Toque na árvore para celebrar a leitura e espalhar pétalas douradas por Piripiri.
                    </Text>
                  </View>
                </View>
              </Pressable>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Celebrar florada do Ipê"
              onPress={triggerPetals}
              style={({ pressed }) => [
                styles.heroMarkContainer,
                isWeb && ({ cursor: "pointer", userSelect: "none" } as any),
                pressed && expressivePressedStyle,
              ]}
            >
              <Animated.View
                style={{
                  transform: [
                    {
                      rotate: treeRotate.interpolate({
                        inputRange: [-1, 0, 1],
                        outputRange: ["-7deg", "0deg", "7deg"],
                      }),
                    },
                  ],
                }}
              >
                <IpeMark size={76} />
              </Animated.View>
            </Pressable>
          )}
        </View>
      </View>

      {/* 3. Chips de Filtro Rápido (Todos, Venda, Troca, Doação) */}
      <View style={wideWeb ? styles.chipsContainerWide : styles.chipsRow} testID="home-quick-filter-chips">
        {(["all", "sale", "trade", "donation"] as const).map((mod) => {
          const isSelected = selectedModality === mod;
          const label = mod === "all" ? "Todos" : mod === "sale" ? "Venda" : mod === "trade" ? "Troca" : "Doação";
          const tone =
            mod === "all"
              ? isIos
                ? { background: colors.m3.primaryContainer, text: colors.action }
                : { background: colors.nature.foliage, text: colors.nature.onFoliage }
              : colors.badge[mod];
          return (
            <Chip
              key={mod}
              size="compact"
              label={label}
              accessibilityLabel={`Filtrar por ${label}`}
              selected={isSelected}
              tone={tone}
              onPress={() => setSelectedModality(mod)}
            />
          );
        })}
      </View>

      <CachedBookNotice cachedAt={state.cachedAt} variant="catalog" />

      {/* 5. "Perto de você" (Figma 02.01): carrossel ou estado de carregamento, erro ou vazio */}
      {state.loading ? (
        <LoadingState label="Carregando livros" variant="homeCarousel" />
      ) : state.error ? (
        isOnline ? (
          <ErrorState message={state.error} onRetry={() => void actions.reload()} />
        ) : (
          <OfflineState autoRetry={false} onRetry={() => void actions.reload()} />
        )
      ) : recentBooks.length > 0 ? (
        <CatalogCarousel
          title="Recém-adicionados"
          displayTitle={carouselDisplayTitle}
          badgeText={wideWeb ? `${neighborhoodBooks.length} ${neighborhoodBooks.length === 1 ? "livro" : "livros"}` : undefined}
          books={recentBooks}
          verifiedSeboIds={verifiedSeboIds}
          onNavigateToBookDetail={guardedNavigateToBookDetail}
          onViewMore={() => {
            const filter: { modality?: BookModality; neighborhood?: string } = {};
            if (selectedModality !== "all") filter.modality = selectedModality;
            if (isCustomNeighborhood) filter.neighborhood = effectiveNeighborhood;
            if (Object.keys(filter).length > 0) {
              guardedNavigateToSearch(filter);
            } else {
              guardedNavigateToSearch();
            }
          }}
          viewMoreLabel="Ver mais livros recém-adicionados"
          viewMoreButtonText="Ver mais"
        />
      ) : (
        <HomeEmptyCatalogSection
          carouselDisplayTitle={carouselDisplayTitle}
          hasAnyBooks={state.books.length > 0}
          isOnline={isOnline}
          isSpecificNeighborhood={isSpecificNeighborhood}
          effectiveNeighborhood={effectiveNeighborhood}
          selectedModality={selectedModality}
          onRetry={() => void actions.reload()}
          onExploreAllPiripiri={() => {
            neighborhoodHook.selectNeighborhood("Piripiri (Todos os locais)");
            guardedNavigateToSearch(
              selectedModality === "all"
                ? { neighborhood: "all" }
                : { modality: selectedModality, neighborhood: "all" },
            );
          }}
          onChangeNeighborhood={handleSelectNeighborhood}
        />
      )}

      <HomeShortcutsSection
        wideWeb={wideWeb}
        donationSummary={donationSummary}
        onNavigateToSearch={(filter) => guardedNavigateToSearch(filter)}
        onNavigateToHelp={onNavigateToHelp ? () => guardedNavigateToHelp() : undefined}
      />

    </View>
  );

  return (
    <ScreenContainer
      testID="home-screen"
      edges={["top", "left", "right"]}
      header={mobileTopBar}
      scroll={false}
      maxWidth={null}
      paddingHorizontal={0}
      paddingTop={0}
      paddingBottom={0}
      overlay={
        <>
          <IpeCelebrationOverlay />
          <NeighborhoodSelectorModal
            visible={neighborhoodHook.isSelectorOpen}
            currentNeighborhood={effectiveNeighborhood}
            onSelect={neighborhoodHook.selectNeighborhood}
            onClose={neighborhoodHook.closeSelector}
          />
          {!isIos && !wideWeb && (onNavigateToCreateListing || onNavigateToSignIn) ? (
            <HomeFloatingAddButton onPress={() => guardedNavigateToCreateListing()} />
          ) : null}
        </>
      }
    >
      <ScrollView
        ref={scrollRef}
        {...standardVerticalScrollProps}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        style={styles.homeScroll}
        contentContainerStyle={[
          styles.homeScrollContent,
          {
            maxWidth: wideWeb ? WEB_MAX_WIDTH : 720,
            paddingHorizontal: wideWeb ? WEB_GUTTER : tokens.spacing[16],
            paddingBottom: wideWeb
              ? tokens.spacing[32]
              : isIos
                ? scrollBottomPadding.nativeTabWithFab
                : scrollBottomPadding.withBottomBarAndFab + tokens.spacing[24],
          },
          wideWeb && styles.wideHomeContent,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            colors={[colors.action, colors.ipe.bloom]}
            tintColor={colors.ipe.bloom}
          />
        }
      >
        {listHeader}
      </ScrollView>
    </ScreenContainer>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    homeScroll: { flex: 1, width: "100%" },
    homeScrollContent: { flexGrow: 1, width: "100%", alignSelf: "center" },
    wideHomeContent: { width: "100%", },
    headerContainer: { marginBottom: tokens.spacing[16], },
    headerContainerWide: { marginBottom: tokens.spacing[24], width: "100%", },

    // 1. Top bar
    nativeSafeHeader: { flex: 0 },
    topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.spacing[8], marginBottom: tokens.spacing[12], },
    topBarFixed: {
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: tokens.spacing[16],
      paddingTop: tokens.spacing[4],
      paddingBottom: tokens.spacing[4],
      marginBottom: 0,
      backgroundColor: colors.background,
    },
    topBarWide: { marginBottom: tokens.spacing[16], },
    neighborhoodPill: {
      flexShrink: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      paddingHorizontal: tokens.spacing[14],
      height: tokens.spacing[40],
      borderRadius: tokens.radius.full,
    },
    neighborhoodText: { flexShrink: 1, ...tokens.typography.labelLarge, color: colors.m3.onSurface, },
    topRightActions: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: tokens.spacing[8], },
    topIconButton: {
      width: tokens.spacing[40],
      height: tokens.spacing[40],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerHigh,
      alignItems: "center",
      justifyContent: "center",
    },
    topIconBadge: {
      position: "absolute",
      top: -2,
      right: -2,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.action,
      alignItems: "center",
      justifyContent: "center",
    },
    topIconBadgeText: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onPrimary,
      fontSize: 10,
      lineHeight: 12,
    },
    profileButton: {
      width: tokens.spacing[40],
      height: tokens.spacing[40],
      borderRadius: tokens.radius.full,
      backgroundColor: colors.m3.surfaceContainerHigh,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    profileButtonPressed: { transform: [{ scale: 0.94 }], backgroundColor: colors.m3.surfaceContainerHighest, },
    iosTopIconGlass: {
      width: 42,
      height: 42,
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: "transparent",
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
    },
    iosTopIconOpaque: {
      width: 42,
      height: 42,
      backgroundColor: colors.m3.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    iosTopGlassShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.full,
      overflow: "hidden",
    },
    iosNeighborhoodPillGlass: {
      height: 42,
      backgroundColor: "transparent",
      borderColor: "transparent",
      borderCurve: "continuous",
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
    },
    iosNeighborhoodPillOpaque: {
      height: 42,
      backgroundColor: colors.m3.surfaceContainer,
      borderColor: colors.m3.outlineVariant,
      borderCurve: "continuous",
    },
    profileAvatarImage: { width: tokens.spacing[40], height: tokens.spacing[40], borderRadius: tokens.radius.full, },
    sessionPill: { paddingHorizontal: tokens.spacing[12], paddingVertical: tokens.spacing[6], borderRadius: tokens.radius.full, backgroundColor: colors.m3.surfaceContainerHigh, minHeight: 36, justifyContent: "center", },
    sessionPillText: { ...tokens.typography.labelMedium, fontWeight: tokens.fontWeight.semiBold, color: colors.action, },

    // 2. Hero editorial
    heroSection: { marginBottom: tokens.spacing[12], },
    heroSectionWide: {
      marginBottom: tokens.spacing[24],
      marginTop: tokens.spacing[8],
      paddingHorizontal: tokens.spacing[32],
      paddingVertical: tokens.spacing[28],
      borderRadius: tokens.radius.xxl,
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      width: "100%",
    },
    heroTitle: { ...tokens.typography.brandLargeTitle, color: colors.brandBrown, },
    heroTitleWide: { ...tokens.typography.brandDisplayMd, },
    heroSubtitle: { ...tokens.typography.bodyLarge, color: colors.m3.onSurfaceVariant, marginTop: tokens.spacing[6], },
    heroSubtitleWide: { ...tokens.typography.webLead, },
    heroRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.spacing[16], },
    heroRowWide: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[32], },
    heroRowStacked: { flexDirection: "column", alignItems: "stretch" },
    heroLocationRowWide: { flexDirection: "row", alignItems: "center", marginBottom: tokens.spacing[4], },
    heroTextContainer: { flex: 1, },
    heroTextContainerWide: { flexGrow: 1, flexShrink: 1, minWidth: 280, maxWidth: 760, gap: tokens.spacing[10], justifyContent: "center", },
    heroAsideWide: { width: 380, maxWidth: "38%", flexShrink: 0, justifyContent: "center" },
    heroColStacked: { minWidth: 0, maxWidth: "100%", width: "100%" },
    heroCelebrationCardWide: {
      backgroundColor: colors.ipe.container,
      borderWidth: 1.5,
      borderColor: colors.ipe.bloom,
      borderRadius: tokens.radius.xl,
      padding: tokens.spacing[20],
      gap: tokens.spacing[10],
    },
    heroCelebrationRowWide: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12], },
    heroCelebrationTextsWide: { flex: 1, gap: tokens.spacing[2], },
    heroCelebrationTitleWide: { fontFamily: tokens.fontFamily.brand, fontSize: 20, lineHeight: 26, color: colors.ipe.onContainer, fontWeight: tokens.fontWeight.bold, },
    heroCelebrationBodyWide: { ...tokens.typography.footnote, fontSize: 14, color: colors.ipe.onContainer, lineHeight: 20, },
    chipsContainerWide: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: tokens.spacing[8], marginBottom: tokens.spacing[20], },
    heroMarkContainer: { alignItems: "center", justifyContent: "center", padding: tokens.spacing[4], },
    heroMarkContainerWide: {
      alignItems: "center",
      justifyContent: "center",
      padding: tokens.spacing[16],
      backgroundColor: colors.m3.surfaceContainerLow,
      borderRadius: tokens.radius.xxl,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
      gap: tokens.spacing[8],
    },
    heroPetalsHint: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      backgroundColor: colors.ipe.container,
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[4],
      borderRadius: tokens.radius.full,
    },
    heroPetalsHintText: { ...tokens.typography.labelSmall, color: colors.ipe.bloomDeep, fontWeight: tokens.fontWeight.semiBold, },
    statsBannerWide: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: tokens.spacing[28],
      rowGap: tokens.spacing[12],
      marginTop: tokens.spacing[8],
      paddingVertical: tokens.spacing[12],
      paddingHorizontal: tokens.spacing[20],
      borderRadius: tokens.radius.card,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      alignSelf: "flex-start",
    },
    statItemWide: { alignItems: "flex-start", },
    statNumberWide: { ...tokens.typography.brandTitle, color: colors.brandBrown, },
    statLabelWide: { ...tokens.typography.footnote, color: colors.m3.onSurfaceVariant, marginTop: tokens.spacing[4], },
    statDividerWide: { width: 1, height: 32, backgroundColor: colors.book.paperEdge, },

    // 3. Chips de Filtro
    chipsContainer: { flexDirection: "row", flexWrap: "wrap", gap: tokens.spacing[8], marginBottom: tokens.spacing[20], },
    chipsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.spacing[4], marginBottom: tokens.spacing[20] },
  });
}
