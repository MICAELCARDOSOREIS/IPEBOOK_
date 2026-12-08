import * as Linking from "expo-linking";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, type ScrollViewInstance, Text, View } from "react-native";
import {
  makeAuthViewModel,
  makeChatWithUser,
  makeProfileSafetyViewModel,
  makePublicProfileViewModel,
  makeShareListingViewModel,
} from "@/di/container";
import { formatRegionalCityState, resolveRegionalCityLabel } from "@/model/entities/location";
import { buildSeboOpenGraph } from "@/model/formatters/openGraphFormatter";
import { normalizeInstagramHandle } from "@/model/validators/instagramValidator";
import { isVerifiedSeboProfile } from "@/model/validators/storeSlugValidator";
import { AppIcon } from "@/view/components/AppIcon";
import { Avatar } from "@/view/components/Avatar";
import { Breadcrumb } from "@/view/components/Breadcrumb";
import { FilledButton } from "@/view/components/FilledButton";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { LoadingState } from "@/view/components/LoadingState";
import { ScrollEdgeScreen, ScrollEdgeScrollView } from "@/view/components/ScrollEdgeScreen";
import { TopAppBar } from "@/view/components/TopAppBar";
import { triggerHaptic } from "@/view/haptics";
import { OwnerListings } from "@/view/listings/ownerListings";
import { ProfileSafetySheet } from "@/view/listings/profileSafetySheet";
import { createPublicProfileStyles } from "@/view/listings/publicProfileStyles";
import { SeboPartnerBadge, SeboStorefrontActions, SeboStorefrontInfo } from "@/view/listings/SeboStorefrontSection";
import { UserRatingsPanel } from "@/view/listings/userRatingsPanel";
import { withPress } from "@/view/pressFeedback";
import { scrollBottomPadding, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { tokens } from "@/view/tokens";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { WEB_MAX_WIDTH } from "@/view/webLayout";
import { updateWebSocialMeta } from "@/view/webMeta";

function formatJoinedAt(joinedAt: string): string {
  const date = new Date(joinedAt);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date);
}

export type PublicProfileProps = {
  userId?: string;
  slug?: string;
  onBack?: () => void;
  /** Encaminha visitante sem sessão para entrar antes de iniciar conversa ou denúncia (Spec 146). */
  onRequireSignIn?: () => void;
  /** Abre o chat de uma negociação aceita com esta pessoa (Spec 091). */
  onOpenChat?: (requestId: string) => void;
  /** Abre a denúncia de um anúncio desta pessoa (Spec 091). */
  onReportListing?: (listingId: string) => void;
  /** Abre a denúncia da própria pessoa (Spec 091). */
  onReportUser?: (userId: string, name: string) => void;
  /** Abre um anúncio da pessoa na grade da web larga. */
  onOpenBook?: (bookId: string) => void;
  /** Abre o perfil completo com reputação, avaliações e segurança (/perfil/[userId]). */
  onOpenProfile?: (userId: string) => void;
  /** Abre a vitrine pública do sebo parceiro (/sebo/[slug]). */
  onOpenSebo?: (storeSlug: string) => void;
  /** Abre o diretório de sebos parceiros (/sebos). */
  onOpenSebos?: () => void;
  /** Atalho para o titular anunciar um novo livro (vitrine de sebo). */
  onCreateListing?: () => void;
  /** Atalho para o titular editar os dados da loja/perfil. */
  onEditProfile?: () => void;
};

/**
 * Perfil público do membro da comunidade ou vitrine pública de Sebo Parceiro (Spec 018 / Spec 146).
 */
export function PublicProfile({
  userId,
  slug,
  onBack,
  onRequireSignIn,
  onOpenChat,
  onReportListing,
  onReportUser,
  onOpenBook,
  onOpenProfile,
  onOpenSebo,
  onOpenSebos,
  onCreateListing,
  onEditProfile,
}: PublicProfileProps) {
  const guardedBack = useGuardedPress(onBack);
  const guardedOpenSebos = useGuardedPress(onOpenSebos);
  const guardedRequireSignIn = useGuardedPress(onRequireSignIn);
  const guardedOpenChat = useGuardedPress(onOpenChat);
  const guardedReportListing = useGuardedPress(onReportListing);
  const guardedReportUser = useGuardedPress(onReportUser);
  const guardedOpenBook = useGuardedPress(onOpenBook);
  const guardedOpenProfile = useGuardedPress(onOpenProfile);
  const guardedOpenSebo = useGuardedPress(onOpenSebo);
  const guardedCreateListing = useGuardedPress(onCreateListing);
  const guardedEditProfile = useGuardedPress(onEditProfile);
  const wideWeb = useIsWideWeb();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const lookupTarget = useMemo(() => {
    if (slug?.trim()) return { slug: slug.trim() };
    return userId ?? "";
  }, [slug, userId]);
  const [state, actions] = makePublicProfileViewModel(lookupTarget);
  const [auth] = makeAuthViewModel();
  const [shareState, shareActions] = makeShareListingViewModel();
  const profile = state.profile;
  const resolvedUserId = profile?.userId ?? userId ?? "";
  // No próprio perfil não faz sentido conversar consigo nem se denunciar
  const isOwnProfile = Boolean(auth.user?.id) && Boolean(resolvedUserId) && auth.user?.id === resolvedUserId;
  const isSebo = isVerifiedSeboProfile(profile);
  // Rota /sebo/[slug] mostra só a vitrine e o acervo do sebo; métricas sociais e segurança vivem em /perfil/[userId].
  const isSeboShowcase = Boolean(slug?.trim()) && isSebo;
  // Quando o sebo já tem vitrine própria acessível por /sebo/[slug], o perfil foca em reputação, avaliações e segurança.
  const showOwnerListingsInProfile = !isSebo || !profile?.storeSlug || !onOpenSebo;
  const { colors } = useTheme();
  const styles = useMemo(() => createPublicProfileStyles(colors, wideWeb), [colors, wideWeb]);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [safety, safetyActions] = makeProfileSafetyViewModel(auth.user?.id ?? null, resolvedUserId);
  const chat = makeChatWithUser(auth.user?.id ?? null, resolvedUserId, (requestId) => guardedOpenChat(requestId));
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const ratingsPosY = useRef<number>(0);
  const scrollToRatings = useCallback(() => {
    if (ratingsPosY.current > 0) {
      scrollViewRef.current?.scrollTo({ y: Math.max(0, ratingsPosY.current - 24), animated: true });
    }
  }, []);
  // Só exibe o link quando o valor gravado respeita o padrão do Instagram (regra do domínio).
  const instagramHandle = normalizeInstagramHandle(profile?.socialHandle)?.slice(1) ?? null;
  const profileCityState = formatRegionalCityState(profile?.storeAddress || profile?.storeBio);
  const profileCityName = resolveRegionalCityLabel(profile?.storeAddress);

  useEffect(() => {
    if (!profile || (!slug && !isSebo)) return;
    updateWebSocialMeta(
      buildSeboOpenGraph({
        slug: profile.storeSlug ?? slug,
        userId: profile.userId,
        name: profile.name,
        storeBio: profile.storeBio,
        storeAddress: profile.storeAddress,
        photoUrl: profile.photoUrl,
        socialHandle: profile.socialHandle,
      }),
    );
  }, [profile, slug, isSebo]);

  const chatButtonLabel = useMemo(() => {
    if (!profile?.name) return "Conversar";
    const trimmed = profile.name.trim();
    if (trimmed.length > 22) {
      const first = trimmed.split(" ")[0];
      if (first && first.length <= 15) {
        return `Conversar com ${first}`;
      }
      return "Conversar";
    }
    return `Conversar com ${trimmed}`;
  }, [profile?.name]);

  const startChatFlow = useCallback(() => {
    if (Platform.OS === "ios") triggerHaptic("light");
    if (!auth.user?.id && onRequireSignIn) {
      guardedRequireSignIn();
      return;
    }
    void chat.start();
  }, [auth.user?.id, chat, guardedRequireSignIn, onRequireSignIn]);

  const breadcrumbBlock =
    wideWeb && profile ? (
      <Breadcrumb
        items={[
          { label: "Início", onPress: guardedBack, accessibilityLabel: "Voltar para o início" },
          isSeboShowcase && onOpenSebos
            ? { label: "Sebos parceiros", onPress: guardedOpenSebos, accessibilityLabel: "Ver sebos parceiros" }
            : { label: isSeboShowcase ? "Sebo parceiro" : "Comunidade" },
          { label: profile.name, isCurrent: true },
        ]}
        style={styles.breadcrumb}
      />
    ) : null;

  const seboHeroCard =
    isSeboShowcase && profile ? (
      <View style={styles.storeHeroCard} testID="sebo-showcase-header">
        <View style={styles.storeIdentityRow}>
          <View style={[styles.storeAvatarWrapper, isIos && styles.iosAvatarShadow]}>
            <Avatar name={profile.name} photoUrl={profile.photoUrl} size={wideWeb ? 80 : 64} />
          </View>
          <View style={styles.storeIdentityMeta}>
            <Text accessibilityRole="header" aria-level={1} style={styles.storeName}>
              {profile.name}
            </Text>
            <View style={styles.storeBadgesRow}>
              <SeboPartnerBadge />
              {!profile.storeAddress?.trim() ? (
                <View style={styles.storeCityInline}>
                  <AppIcon name="place" size={13} color={colors.nature.foliageDeep} />
                  <Text style={styles.storeCityText}>{profileCityState}</Text>
                </View>
              ) : null}
              {instagramHandle ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Abrir Instagram @${instagramHandle}`}
                  accessibilityHint="Abre o Instagram deste sebo no aplicativo ou navegador"
                  hitSlop={8}
                  onPress={() => {
                    if (isIos) triggerHaptic("light");
                    void Linking.openURL(`https://instagram.com/${instagramHandle}`).catch(() => {});
                  }}
                  style={withPress(styles.socialBadge)}
                >
                  <View style={styles.socialBadgePill}>
                    <Text style={styles.socialHandle}>{`@${instagramHandle}`}</Text>
                    <AppIcon name="chevronRight" size={14} color={colors.action} />
                  </View>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        <SeboStorefrontInfo profile={profile} wideWeb={wideWeb} />

        <View style={styles.storeActionsRow} testID="sebo-showcase-actions">
          {!isOwnProfile ? (
            <View style={styles.storePrimaryAction}>
              <FilledButton
                label={wideWeb ? chatButtonLabel : "Conversar"}
                accessibilityLabel={`Conversar com ${profile.name}`}
                accessibilityHint="Abre a conversa após a aceitação de um pedido de livro"
                backgroundColor={colors.cover.wine}
                textColor={colors.cover.text}
                loading={chat.busy}
                onPress={startChatFlow}
              />
            </View>
          ) : null}
          <SeboStorefrontActions
            profile={profile}
            resolvedUserId={resolvedUserId}
            wideWeb={wideWeb}
            isOwnProfile={isOwnProfile}
            linkCopied={shareState.linkCopied}
            shareError={shareState.error}
            manualShareLink={shareState.manualShareLink}
            onShareWhatsApp={
              shareActions.shareSeboToWhatsApp
                ? () =>
                    void shareActions.shareSeboToWhatsApp?.({
                      userId: resolvedUserId,
                      slug: profile.storeSlug,
                      name: profile.name,
                      storeAddress: profile.storeAddress,
                    })
                : undefined
            }
            onCopyLink={
              shareActions.copySeboLink
                ? () =>
                    void shareActions.copySeboLink?.({
                      userId: resolvedUserId,
                      slug: profile.storeSlug,
                    })
                : undefined
            }
            onOpenProfile={onOpenProfile ? () => guardedOpenProfile(resolvedUserId) : undefined}
            onCreateListing={onCreateListing ? guardedCreateListing : undefined}
            onEditProfile={onEditProfile ? guardedEditProfile : undefined}
          />
        </View>

        {!isOwnProfile ? (
          <Text style={styles.feedbackText}>Para conversar, peça um livro disponível do sebo. O chat abre quando o pedido for aceito.</Text>
        ) : null}

        {chat.notice ? (
          <Text accessibilityRole="alert" style={styles.feedbackText}>
            {chat.notice}
          </Text>
        ) : null}
      </View>
    ) : null;

  const seboShowcaseListings =
    isSeboShowcase && profile ? (
      <OwnerListings
        ownerId={resolvedUserId}
        ownerName={profile.name}
        onOpenBook={guardedOpenBook}
        wideWeb={wideWeb}
        isSebo
        isOwnProfile={isOwnProfile}
        onCreateListing={onCreateListing ? guardedCreateListing : undefined}
        onConsultStock={!isOwnProfile ? startChatFlow : undefined}
      />
    ) : null;

  return (
    <ScrollEdgeScreen
      edges={["top", "bottom", "left", "right"]}
      style={styles.page}
      header={
        <TopAppBar
          contentMaxWidth={wideWeb ? WEB_MAX_WIDTH : undefined}
          title={slug?.trim() ? "Sebo parceiro" : "Perfil"}
          onBack={guardedBack}
        />
      }
    >
      {/* 1. Barra Superior M3 Oficial com botão voltar e título padronizado */}

      {wideWeb && isSeboShowcase && !state.loading && !state.error && profile ? (
        <View style={styles.seboWidePage} testID="sebo-wide-split">
          {breadcrumbBlock}
          <View style={styles.seboWideColumns}>
            <ScrollEdgeScrollView
              style={styles.seboWideLeft}
              contentContainerStyle={styles.seboWideLeftContent}
              {...standardVerticalScrollProps}
              showsVerticalScrollIndicator={false}
            >
              {seboHeroCard}
              <UserRatingsPanel userId={resolvedUserId} wideWeb={wideWeb} />
            </ScrollEdgeScrollView>
            <ScrollEdgeScrollView
              ref={scrollViewRef}
              style={styles.seboWideRightScroll}
              contentContainerStyle={[styles.seboWideRightContent, { paddingBottom: scrollBottomPadding.withoutBottomBar }]}
              {...standardVerticalScrollProps}
            >
              {seboShowcaseListings}
            </ScrollEdgeScrollView>
          </View>
        </View>
      ) : (
      <ScrollEdgeScrollView
        ref={scrollViewRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding.withoutBottomBar }]}
        {...standardVerticalScrollProps}
      >
        {state.loading ? (
          <LoadingState label="Carregando perfil" variant="publicProfile" />
        ) : state.error ? (
          <View style={styles.status}>
            <Text accessibilityRole="alert" style={styles.errorText}>{state.error}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Tentar novamente" onPress={() => void actions.reload()} style={withPress(styles.retryButton)}>
              <Text style={styles.retryText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : profile ? (
          <View style={styles.container}>
            {breadcrumbBlock}
            {isSeboShowcase ? (
              <>
                {seboHeroCard}
                {seboShowcaseListings}
                <UserRatingsPanel userId={resolvedUserId} wideWeb={wideWeb} />
              </>
            ) : (
              (() => {
                const identityHeaderBlock = (
                  <View style={styles.identitySection}>
                    <View style={[styles.avatarWrapper, isSebo && styles.avatarWrapperSebo, isIos && styles.iosAvatarShadow]}>
                      <Avatar name={profile.name} photoUrl={profile.photoUrl} size={wideWeb ? 104 : 96} />
                    </View>
                    <Text accessibilityRole="header" aria-level={1} style={styles.name}>{profile.name}</Text>
                    {isOwnProfile ? (
                      <View style={styles.ownProfileNote}>
                        <AppIcon name="info" size={13} color={colors.nature.foliageDeep} />
                        <Text style={styles.ownProfileNoteText}>{`Seu perfil público · visível em ${profileCityName}`}</Text>
                      </View>
                    ) : null}
                    <View style={styles.identityBadgesRow}>
                      {isSebo ? <SeboPartnerBadge /> : null}
                      <View style={styles.locationInline}>
                        <AppIcon name="place" size={14} color={colors.nature.foliageDeep} />
                        <Text style={styles.locationInlineText}>{profileCityState}</Text>
                      </View>
                      {instagramHandle ? (
                        <Pressable
                          accessibilityRole="link"
                          accessibilityLabel={`Abrir Instagram @${instagramHandle}`}
                          accessibilityHint="Abre o Instagram desta pessoa no aplicativo ou navegador"
                          hitSlop={8}
                          onPress={() => void Linking.openURL(`https://instagram.com/${instagramHandle}`).catch(() => {})}
                          style={withPress(styles.socialBadge)}
                        >
                          <View style={styles.socialBadgePill}>
                            <Text style={styles.socialHandle}>{`@${instagramHandle}`}</Text>
                            <AppIcon name="chevronRight" size={14} color={colors.action} />
                          </View>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );

                const seboShortcutBlock = isSebo && profile.storeSlug && onOpenSebo ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir vitrine do sebo ${profile.name}`}
                    accessibilityHint="Abre o catálogo completo desta livraria parceira"
                    onPress={() => {
                      if (isIos) triggerHaptic("light");
                      guardedOpenSebo(profile.storeSlug ?? "");
                    }}
                    style={withPress(styles.seboShortcutCard)}
                  >
                    <View style={styles.seboShortcutIconBox}>
                      <AppIcon name="shelf" size={18} color={colors.cover.text} />
                    </View>
                    <View style={styles.seboShortcutTextCol}>
                      <Text style={styles.seboShortcutTitle}>Ver vitrine do sebo</Text>
                      <Text numberOfLines={1} style={styles.seboShortcutSubtitle}>
                        Confira todo o acervo disponível
                      </Text>
                    </View>
                    <AppIcon name="chevronRight" size={18} color={colors.m3.onSurfaceVariant} />
                  </Pressable>
                ) : null;

                const statsBlock = (
                  <View style={styles.statsRow}>
                    <View style={styles.metricsPair}>
                      {profile.ratingCount > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Avaliação média ${profile.averageRating?.toFixed(1)}. Ver avaliações da comunidade`}
                          accessibilityHint="Rola a tela até as avaliações recebidas por esta pessoa"
                          onPress={scrollToRatings}
                          style={withPress(styles.metricCard)}
                        >
                          <View style={styles.metricTopRow}>
                            <View style={[styles.cardLeadingBox, styles.cardLeadingBoxRating]}>
                              <View style={styles.ratingNumberRow}>
                                <Text style={[styles.statLargeValue, styles.statValueRating]}>
                                  {profile.averageRating?.toFixed(1)}
                                </Text>
                                <AppIcon name="star" size={12} color={colors.highlight} />
                              </View>
                            </View>
                            <AppIcon name="chevronDown" size={16} color={colors.m3.onSurfaceVariant} />
                          </View>
                          <Text style={styles.metricTitle}>
                            {`Avaliação média (${profile.ratingCount} ${profile.ratingCount > 1 ? "avaliações" : "avaliação"})`}
                          </Text>
                        </Pressable>
                      ) : (
                        <View style={styles.metricCard}>
                          <View style={[styles.cardLeadingBox, styles.cardLeadingBoxRating]}>
                            <AppIcon name="star" size={20} color={colors.ipe.bloomDeep} />
                          </View>
                          <Text style={styles.metricTitle}>Sem avaliações ainda</Text>
                        </View>
                      )}

                      <View style={styles.metricCard}>
                        <View style={[styles.cardLeadingBox, styles.cardLeadingBoxTrades]}>
                          <Text style={[styles.statLargeValue, styles.statValueTrades]}>
                            {profile.completedNegotiations}
                          </Text>
                        </View>
                        <Text style={styles.metricTitle}>
                          {profile.completedNegotiations === 1 ? "Negociação concluída" : "Negociações concluídas"}
                        </Text>
                      </View>
                    </View>

                    {wideWeb ? (
                      <View style={[styles.metricCard, styles.joinedCardWide]}>
                        <View style={[styles.cardLeadingBox, styles.cardLeadingBoxCalendar]}>
                          <AppIcon name="calendar" size={18} color={colors.book.leather} />
                        </View>
                        <Text style={styles.metricTitle}>
                          {`Na comunidade desde ${formatJoinedAt(profile.joinedAt)}`}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.joinedStrip}>
                        <AppIcon name="calendar" size={16} color={colors.book.leather} />
                        <Text style={styles.joinedStripText}>
                          {`Na comunidade desde ${formatJoinedAt(profile.joinedAt)}`}
                        </Text>
                      </View>
                    )}
                  </View>
                );

                const profileActionsBlock = !isOwnProfile ? (
                  <View style={styles.actionsWrapper}>
                    <View style={styles.actionsSection}>
                      <FilledButton
                        label={chatButtonLabel}
                        accessibilityLabel={`Conversar com ${profile.name}`}
                        accessibilityHint="Abre a conversa após a aceitação de um pedido de livro"
                        backgroundColor={isSebo ? colors.cover.wine : undefined}
                        textColor={isSebo ? colors.cover.text : undefined}
                        loading={chat.busy}
                        onPress={startChatFlow}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Denunciar ou bloquear"
                        accessibilityHint="Abre as opções de denúncia ou bloqueio deste perfil"
                        onPress={() => {
                          if (isIos) triggerHaptic("light");
                          if (!auth.user?.id && onRequireSignIn) {
                            guardedRequireSignIn();
                            return;
                          }
                          setSafetyOpen(true);
                        }}
                        style={withPress([
                          styles.safetyButton,
                          isIos && (iosGlass ? styles.iosSafetyGlass : styles.iosSafetyOpaque),
                        ])}
                      >
                        {iosGlass ? <IosGlassBackdrop isInteractive style={{ borderRadius: tokens.radius.full }} /> : null}
                        <AppIcon name="flag" size={18} color={colors.error} />
                        <Text style={styles.safetyButtonText}>Denunciar ou bloquear</Text>
                      </Pressable>
                    </View>

                    {chat.notice ? (
                      <Text accessibilityRole="alert" style={styles.feedbackText}>
                        {chat.notice}
                      </Text>
                    ) : null}
                  </View>
                ) : null;

                if (wideWeb) {
                  return (
                    <View style={styles.profileWideColumns} testID="profile-wide-columns">
                      <View style={styles.profileWideLeft} testID="profile-wide-left">
                        <View style={styles.heroCard}>
                          {identityHeaderBlock}
                          {seboShortcutBlock}
                          {profileActionsBlock}
                        </View>
                      </View>
                      <View style={styles.profileWideRight} testID="profile-wide-right">
                        {statsBlock}
                        {showOwnerListingsInProfile ? (
                          <OwnerListings
                            ownerId={resolvedUserId}
                            ownerName={profile.name}
                            onOpenBook={guardedOpenBook}
                            wideWeb={wideWeb}
                            isSebo={isSebo}
                            isOwnProfile={isOwnProfile}
                            onCreateListing={onCreateListing ? guardedCreateListing : undefined}
                          />
                        ) : null}
                        <View onLayout={(e) => { ratingsPosY.current = e.nativeEvent.layout.y; }}>
                          <UserRatingsPanel userId={resolvedUserId} wideWeb={wideWeb} />
                        </View>
                      </View>
                    </View>
                  );
                }

                return (
                  <>
                    <View style={styles.heroCard}>
                      {identityHeaderBlock}
                      {seboShortcutBlock}
                      {statsBlock}
                      {profileActionsBlock}
                    </View>

                    <View style={styles.mobileBelow}>
                      {showOwnerListingsInProfile ? (
                        <OwnerListings
                          ownerId={resolvedUserId}
                          ownerName={profile.name}
                          onOpenBook={guardedOpenBook}
                          wideWeb={wideWeb}
                          isSebo={isSebo}
                          isOwnProfile={isOwnProfile}
                          onCreateListing={onCreateListing ? guardedCreateListing : undefined}
                        />
                      ) : null}
                      <View onLayout={(e) => { ratingsPosY.current = e.nativeEvent.layout.y; }}>
                        <UserRatingsPanel userId={resolvedUserId} wideWeb={wideWeb} />
                      </View>
                    </View>
                  </>
                );
              })()
            )}
          </View>
        ) : null}
      </ScrollEdgeScrollView>
      )}
      {profile ? (
        <ProfileSafetySheet
          visible={safetyOpen}
          personName={profile.name}
          listings={safety.listings}
          loadingListings={safety.loadingListings}
          blocking={safety.blocking}
          error={safety.error}
          onLoadListings={() => void safetyActions.loadListings()}
          onReportListing={(listingId) => guardedReportListing(listingId)}
          onReportUser={() => guardedReportUser(resolvedUserId, profile.name)}
          onConfirmBlock={() => {
            void safetyActions.block().then((ok) => {
              if (ok) {
                setSafetyOpen(false);
                guardedBack();
              }
            });
          }}
          onClose={() => {
            setSafetyOpen(false);
            safetyActions.clearError();
          }}
        />
      ) : null}
    </ScrollEdgeScreen>
  );
}

export default PublicProfile;
