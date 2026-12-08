import { useCallback, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Switch, Text, View, type ScrollViewInstance } from "react-native";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { triggerHaptic } from "@/view/haptics";
import { supportMailtoUrl, SUPPORT_EMAIL } from "@/view/supportContact";
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from "@/view/instagram";
import { InstagramIcon } from "@/view/components/InstagramIcon";
import { ScrollEdgeScrollView, ScrollEdgeScreen } from "@/view/components/ScrollEdgeScreen";
import { TopAppBar } from "@/view/components/TopAppBar";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { AppIcon, type AppIconName } from "@/view/components/AppIcon";
import { Avatar } from "@/view/components/Avatar";
import { Dialog } from "@/view/components/Dialog";
import { NeighborhoodSelectorModal } from "@/view/components/NeighborhoodSelectorModal";
import { TextButton } from "@/view/components/TextButton";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { makeAuthViewModel, makeIsModerator, makeNetworkStatus, makeNotificationPreferencesViewModel, makePublicProfileViewModel, makeSettingsViewModel } from "@/di/container";
import { ALL_PIRIPIRI_LOCATIONS_LABEL, DEFAULT_PIRIPIRI_LOCATION } from "@/model/entities/location";
import { NOTIFICATION_PREFERENCE_CATEGORIES, type NotificationPreferenceKey } from "@/viewmodel/useNotificationPreferencesViewModel";
import { useActiveNeighborhood } from "@/viewmodel/useActiveNeighborhood";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import type { ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { createSettingsStyles } from "@/view/profile/settingsStyles";
import { standardVerticalScrollProps, scrollBottomPadding } from "@/view/scrollProps";
import { useGuardedPress } from "@/view/useGuardedPress";
import { withPress } from "@/view/pressFeedback";

export type SettingsProps = {
  onBack: () => void;
  onNavigateToTerms?: () => void;
  onNavigateToHelp?: () => void;
  onNavigateToPrivacy?: () => void;
  onNavigateToBlockedUsers?: () => void;
  /** Fila da moderação; o atalho só aparece para moderadores (Spec 102). */
  onNavigateToModeration?: () => void;
  /** Abre a página que apresenta o IpêBook. */
  onNavigateToAbout?: () => void;
  onNavigateToEditProfile?: () => void;
  onNavigateToSecurity?: () => void;
  onNavigateToNotifications?: () => void;
  /** Depois de sair da conta (Spec 091). */
  onSignedOut?: () => void;
};

type LinkItem = {
  key: string;
  icon: "document" | "info" | "lock" | "block" | "visibility" | "person" | "bell" | "place" | "mail" | "instagram" | "flag";
  label: string;
  description?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
};

type SettingsSectionKey = "account" | "preferences" | "notifications" | "device" | "about";

const ALL_LOCATION_VALUES = [
  "all",
  DEFAULT_PIRIPIRI_LOCATION,
  ALL_PIRIPIRI_LOCATIONS_LABEL,
  "Piripiri (Todos)",
  "Todos os bairros (Piripiri)",
];

/**
 * Tela de configurações do aplicativo (Spec 073, ADR 0058 e ADR 0060).
 * Hub de preferências: aparência, dados do dispositivo, gestão da conta e informações do
 * aplicativo. Entra aqui o que não é atividade de leitura do perfil, para manter Meu perfil curto.
 * Aparência, dados salvos e informações ficam disponíveis sem sessão; gestão de conta não.
 */
export function Settings({
  onBack,
  onNavigateToTerms,
  onNavigateToHelp,
  onNavigateToPrivacy,
  onNavigateToBlockedUsers,
  onNavigateToModeration,
  onNavigateToAbout,
  onNavigateToEditProfile,
  onNavigateToSecurity,
  onNavigateToNotifications,
  onSignedOut,
}: SettingsProps) {
  const fallbackBack = useCallback(() => {}, []);
  const guardedBack = useGuardedPress(onBack ?? fallbackBack);
  const guardedTermsPress = useGuardedPress(onNavigateToTerms);
  const guardedTerms = onNavigateToTerms ? guardedTermsPress : undefined;
  const guardedHelpPress = useGuardedPress(onNavigateToHelp);
  const guardedHelp = onNavigateToHelp ? guardedHelpPress : undefined;
  const guardedPrivacyPress = useGuardedPress(onNavigateToPrivacy);
  const guardedPrivacy = onNavigateToPrivacy ? guardedPrivacyPress : undefined;
  const guardedBlockedUsersPress = useGuardedPress(onNavigateToBlockedUsers);
  const guardedBlockedUsers = onNavigateToBlockedUsers ? guardedBlockedUsersPress : undefined;
  const guardedModerationPress = useGuardedPress(onNavigateToModeration);
  const guardedModeration = onNavigateToModeration ? guardedModerationPress : undefined;
  const guardedAboutPress = useGuardedPress(onNavigateToAbout);
  const guardedAbout = onNavigateToAbout ? guardedAboutPress : undefined;
  const guardedEditProfilePress = useGuardedPress(onNavigateToEditProfile);
  const guardedEditProfile = onNavigateToEditProfile ? guardedEditProfilePress : undefined;
  const guardedSecurityPress = useGuardedPress(onNavigateToSecurity);
  const guardedSecurity = onNavigateToSecurity ? guardedSecurityPress : undefined;
  const guardedNotificationsPress = useGuardedPress(onNavigateToNotifications);
  const guardedNotifications = onNavigateToNotifications ? guardedNotificationsPress : undefined;
  const guardedSignedOutPress = useGuardedPress(onSignedOut);
  const guardedSignedOut = onSignedOut ? guardedSignedOutPress : undefined;
  const { colors } = useTheme();
  // Web larga: barra lateral com a conta e o índice das seções, e as seções empilhadas ao lado.
  const wide = useIsWideWeb();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const mainY = useRef(0);
  const sectionY = useRef<Record<string, number>>({});
  const styles = useMemo(() => createSettingsStyles(colors), [colors]);
  const [authState, authActions] = makeAuthViewModel();
  const { isOnline } = makeNetworkStatus();
  const hasAccount = !!authState.user?.id;
  const sessionUserId = authState.user?.id ?? null;
  const [profileState] = makePublicProfileViewModel(sessionUserId ?? "");
  const neighborhood = useActiveNeighborhood("all");
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [confirmingCleanup, setConfirmingCleanup] = useState<"catalog" | "history" | null>(null);
  const [expandedSection, setExpandedSection] = useState<SettingsSectionKey | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const defaultLocationLabel =
    ALL_LOCATION_VALUES.includes(neighborhood.activeNeighborhood)
      ? "Todos os locais de Piripiri"
      : neighborhood.activeNeighborhood;

  async function handleSignOut() {
    if (!isOnline) {
      setSignOutError("Conecte-se à internet para sair da conta.");
      return;
    }
    setSigningOut(true);
    setSignOutError(null);
    try {
      const ok = await authActions.signOut();
      if (!ok) {
        setSignOutError("Não foi possível sair da conta. Tente novamente.");
        return;
      }
      setConfirmingSignOut(false);
      guardedSignedOut?.();
    } finally {
      setSigningOut(false);
    }
  }
  const [state, actions] = makeSettingsViewModel();
  const [notifPrefs, notifActions] = makeNotificationPreferencesViewModel(sessionUserId);
  const version = Constants.expoConfig?.version ?? null;
  const isModerator = makeIsModerator(sessionUserId);

  async function handleConfirmCleanup() {
    if (confirmingCleanup === "catalog") {
      await actions.clearBooksCache();
    } else if (confirmingCleanup === "history") {
      await actions.clearSearchHistory(sessionUserId);
    }
    setConfirmingCleanup(null);
  }

  const cleanupDialogOptions = {
    catalog: {
      title: "Remover a cópia do catálogo?",
      message: "Esta ação remove a cópia do catálogo salva neste aparelho. Você poderá baixá-la de novo depois. Seus anúncios, conversas e conta não serão apagados.",
      confirmLabel: "Remover cópia",
      loading: state.clearingCache,
    },
    history: {
      title: "Apagar histórico de buscas?",
      message: "Esta ação apaga as buscas recentes guardadas neste aparelho. As demais informações do IpêBook continuam iguais.",
      confirmLabel: "Apagar histórico",
      loading: state.clearingHistory,
    },
  } as const;
  const cleanupDialog = confirmingCleanup ? cleanupDialogOptions[confirmingCleanup] : null;

  // Gestão da conta veio de Meu perfil (ADR 0060) e só aparece com sessão
  const accountLinks: LinkItem[] = hasAccount
    ? [
        {
          key: "security",
          icon: "lock" as const,
          label: "Segurança e verificação",
          description: "Senha, e-mail e confirmação da conta",
          onPress: onNavigateToSecurity ? guardedSecurity : undefined,
        },
        {
          key: "notifications",
          icon: "bell" as const,
          label: "Central de notificações",
          description: "Propostas, mensagens e avisos de novos livros",
          onPress: onNavigateToNotifications ? guardedNotifications : undefined,
        },
        {
          key: "privacy",
          icon: "visibility" as const,
          label: "Privacidade e dados",
          description: "Baixe seus dados ou exclua sua conta",
          onPress: onNavigateToPrivacy ? guardedPrivacy : undefined,
        },
        {
          key: "blocked",
          icon: "block" as const,
          label: "Pessoas bloqueadas",
          description: "Gerencie quem não pode interagir com você",
          onPress: onNavigateToBlockedUsers ? guardedBlockedUsers : undefined,
        },
        ...(isModerator
          ? [
              {
                key: "moderation",
                icon: "flag" as const,
                label: "Moderação",
                description: "Analise as denúncias da comunidade",
                onPress: onNavigateToModeration ? guardedModeration : undefined,
              },
            ]
          : []),
      ].filter((link) => link.onPress)
    : [];

  const aboutLinks: LinkItem[] = [
    { key: "about", icon: "info" as const, label: "Conhecer o IpêBook", description: "Como funciona, segurança e a comunidade de Piripiri", onPress: onNavigateToAbout ? guardedAbout : undefined },
    { key: "help", icon: "info" as const, label: "Ajuda e suporte", onPress: onNavigateToHelp ? guardedHelp : undefined },
    {
      key: "instagram",
      icon: "instagram" as const,
      label: "Siga o IpêBook no Instagram",
      description: `@${INSTAGRAM_HANDLE}`,
      onPress: () => void Linking.openURL(INSTAGRAM_URL),
    },
    {
      key: "contact",
      icon: "mail" as const,
      label: "Falar com a equipe",
      description: SUPPORT_EMAIL,
      onPress: () => void Linking.openURL(supportMailtoUrl(version)),
    },
    { key: "terms", icon: "document" as const, label: "Termos e privacidade", onPress: onNavigateToTerms ? guardedTerms : undefined },
  ].filter((link) => link.onPress);

  // Índice da barra lateral (web larga): leva até cada seção da coluna principal.
  const navItems: { key: string; label: string; icon: Exclude<LinkItem["icon"], "instagram"> }[] = [
    ...(accountLinks.length > 0 ? [{ key: "account", label: "Conta e dados", icon: "person" as const }] : []),
    { key: "preferences", label: "Preferências", icon: "place" as const },
    ...(hasAccount ? [{ key: "notifications", label: "Notificações", icon: "bell" as const }] : []),
    { key: "device", label: "Armazenamento e histórico", icon: "document" as const },
    { key: "about", label: "Sobre o IpêBook", icon: "info" as const },
  ];

  function renderLink(link: LinkItem, index: number) {
    return (
      <Pressable
        key={link.key}
        accessibilityRole="button"
        accessibilityLabel={link.accessibilityLabel ?? link.label}
        onPress={link.onPress}
        android_ripple={Platform.OS === "android" ? { color: colors.m3.surfaceContainerHigh } : undefined}
        style={({ pressed }) => [styles.linkRow, index > 0 && styles.linkDivider, pressed && styles.linkPressed]}
      >
        <View style={[styles.iconCircle, getIconToneStyle(link.icon, colors)]}>
          {link.icon === "instagram" ? (
            <InstagramIcon size={20} color={colors.m3.onSecondaryContainer} />
          ) : (
            <AppIcon name={link.icon} size={20} color={getIconColor(link.icon, colors)} />
          )}
        </View>
        <View style={styles.linkText}>
          <Text style={styles.linkLabel}>{link.label}</Text>
          {link.description ? <Text style={styles.linkDescription}>{link.description}</Text> : null}
        </View>
        <AppIcon name="chevronRight" size={18} color={colors.m3.onSurfaceVariant} />
      </Pressable>
    );
  }

  function renderSectionHeader(
    sectionKey: SettingsSectionKey,
    label: string,
    subtitle: string,
    icon: AppIconName,
  ) {
    const expanded = expandedSection === sectionKey;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded }}
        onPress={() => {
          if (Platform.OS === "ios") triggerHaptic("selection");
          setExpandedSection((previous) => (previous === sectionKey ? null : sectionKey));
        }}
        android_ripple={Platform.OS === "android" ? { color: colors.m3.surfaceContainerHigh } : undefined}
        style={withPress([styles.disclosureHeader, expanded && styles.disclosureHeaderExpanded])}
      >
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderIcon}>
            <AppIcon name={icon} size={20} color={colors.m3.onSecondaryContainer} />
          </View>
          <View style={styles.sectionHeaderTextCol}>
            <Text accessibilityRole="header" style={styles.sectionHeader}>
              {label}
            </Text>
            <Text numberOfLines={2} style={styles.sectionSubtitle}>
              {subtitle}
            </Text>
          </View>
        </View>
        <View style={[styles.chevronBadge, expanded && styles.chevronBadgeExpanded]}>
          <AppIcon name={expanded ? "chevronUp" : "chevronDown"} size={18} color={colors.m3.onSurfaceVariant} />
        </View>
      </Pressable>
    );
  }

  const accountDisplayName = profileState.profile?.name || "Minha conta";
  const accountEmail = authState.user?.email ?? null;

  // Cartão da conta (Spec 091): quem está logada e atalho para editar o perfil.
  const accountCard = hasAccount ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Editar perfil de ${accountDisplayName}`}
      accessibilityHint={accountEmail ? `E-mail ${accountEmail}. Abre os dados para edição.` : "Abre os dados do seu perfil para edição."}
      onPress={guardedEditProfile}
      style={withPress([styles.accountCard, wide && styles.accountCardWide])}
    >
      <View style={[styles.accountIdentity, wide && styles.accountIdentityWide]}>
        <Avatar
          name={profileState.profile?.name || accountEmail || "Você"}
          photoUrl={profileState.profile?.photoUrl ?? undefined}
          size={64}
        />
        <View style={styles.accountInfo}>
          <Text style={styles.accountEyebrow}>Conta conectada</Text>
          <Text numberOfLines={1} style={styles.accountName}>
            {accountDisplayName}
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.linkDescription}>
            {accountEmail ?? "E-mail não informado"}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.accountAction,
          wide && styles.accountActionWide,
          isIos && (iosGlass
            ? { backgroundColor: "transparent", borderColor: "transparent", overflow: "hidden" }
            : { backgroundColor: colors.m3.surfaceContainerHigh }),
        ]}
      >
        {iosGlass ? <IosGlassBackdrop isInteractive style={{ borderRadius: 999 }} /> : null}
        <AppIcon name="edit" size={16} color={colors.m3.onSecondaryContainer} />
        <Text style={styles.accountActionText}>Editar</Text>
      </View>
    </Pressable>
  ) : null;

  return (
    <ScrollEdgeScreen style={styles.page} header={wide ? (
        <View style={styles.wideTopHeader}>
          <View style={styles.wideTopHeaderLeft}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={guardedBack}
              style={withPress(styles.wideBackButton)}
            >
              <AppIcon name="back" size={20} color={colors.m3.onSurface} />
            </Pressable>
            <View>
              <Text accessibilityRole="header" style={styles.wideTitle}>
                Configurações
              </Text>
              <Text style={styles.wideSubtitle}>
                Preferências de uso, notificações, privacidade e conta
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <TopAppBar title="Configurações" onBack={guardedBack} contentMaxWidth={undefined} />
      )}>
      <ScrollEdgeScrollView ref={scrollRef} {...standardVerticalScrollProps} contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottomPadding.withoutBottomBar }]}>
        <View style={[styles.content, wide && styles.contentWide]}>
          {wide ? (
            <View style={styles.sidebar}>
              {accountCard}
              <View style={styles.sideNavCard}>
                <View accessibilityRole="menu" accessibilityLabel="Seções das configurações" style={styles.sideNav}>
                  {navItems.map((item) => {
                    const isActive = expandedSection === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="link"
                        accessibilityLabel={`Ir para ${item.label}`}
                        onPress={() => {
                          setExpandedSection(item.key as SettingsSectionKey);
                          scrollRef.current?.scrollTo({ y: mainY.current + (sectionY.current[item.key] ?? 0) - 16, animated: true });
                        }}
                        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                          styles.sideNavItem,
                          (isActive || hovered || pressed) && styles.sideNavItemActive,
                        ]}
                      >
                        <AppIcon name={item.icon} size={20} color={isActive ? colors.brandBrown : colors.m3.onSurfaceVariant} />
                        <Text style={[styles.sideNavLabel, isActive && styles.sideNavLabelActive]}>{item.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {hasAccount ? (
                  <View style={styles.sideSignOut}>
                    <TextButton label="Sair da conta" tone="danger" onPress={() => { setSignOutError(null); setConfirmingSignOut(true); }} />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
          <View
            style={wide ? styles.main : styles.mainStacked}
            onLayout={(event) => { mainY.current = wide ? event.nativeEvent.layout.y : 0; }}
          >
          {wide ? null : accountCard}

          {/* Conta e dados (ADR 0060): só com sessão, e primeiro por ser o que mais importa */}
          {accountLinks.length > 0 ? (
            <View style={styles.sectionCard} onLayout={(event) => { sectionY.current.account = event.nativeEvent.layout.y; }}>
              {renderSectionHeader("account", "Conta e dados", "Segurança, notificações, privacidade e bloqueios", "person")}
              {expandedSection === "account" ? <View style={styles.sectionBodyList}>{accountLinks.map(renderLink)}</View> : null}
            </View>
          ) : null}

          {/* Preferências de uso (Spec 091): filtro de local ao abrir Início e Explorar */}
          <View style={styles.sectionCard} onLayout={(event) => { sectionY.current.preferences = event.nativeEvent.layout.y; }}>
            {renderSectionHeader("preferences", "Preferências", "Filtro de localização do catálogo", "place")}
            {expandedSection === "preferences" ? (
              <View style={styles.sectionBodyList}>
                {renderLink({
                  key: "neighborhood",
                  icon: "place",
                  label: "Local padrão",
                  description: defaultLocationLabel,
                  accessibilityLabel: `Local padrão: ${defaultLocationLabel}`,
                  onPress: neighborhood.openSelector,
                }, 0)}
              </View>
            ) : null}
          </View>

          {/* Notificações (Spec 099 / ADR 0075): a pessoa escolhe quais avisos chegam por push */}
          {hasAccount ? (
            <View style={styles.sectionCard} onLayout={(event) => { sectionY.current.notifications = event.nativeEvent.layout.y; }}>
              {renderSectionHeader("notifications", "Notificações", "Propostas, lembretes de encontro e alertas", "bell")}
              {expandedSection === "notifications" ? (
                <View style={styles.sectionBodyList}>
                  {(Object.keys(NOTIFICATION_PREFERENCE_CATEGORIES) as NotificationPreferenceKey[]).map(
                    (key, index) => {
                      const category = NOTIFICATION_PREFERENCE_CATEGORIES[key];
                      return (
                        <Pressable
                          key={key}
                          accessibilityRole="switch"
                          accessibilityLabel={category.label}
                          accessibilityState={{ checked: notifPrefs.enabled[key] }}
                          onPress={() => {
                            if (Platform.OS === "ios") triggerHaptic("selection");
                            void notifActions.setEnabled(key, !notifPrefs.enabled[key]);
                          }}
                          style={({ pressed }) => [
                            styles.toggleRow,
                            index > 0 && styles.linkDivider,
                            pressed && styles.linkPressed,
                          ]}
                        >
                          <View style={styles.linkText}>
                            <Text style={styles.linkLabel}>{category.label}</Text>
                            <Text style={styles.linkDescription}>{category.description}</Text>
                          </View>
                          <Switch
                            value={notifPrefs.enabled[key]}
                            onValueChange={(value) => {
                              if (Platform.OS === "ios") triggerHaptic("selection");
                              void notifActions.setEnabled(key, value);
                            }}
                            accessibilityRole="switch"
                            accessibilityLabel={`${category.label}: ${notifPrefs.enabled[key] ? "ativada" : "desativada"}`}
                            trackColor={{
                              false: colors.m3.surfaceContainerHighest,
                              true: colors.action,
                            }}
                            ios_backgroundColor={colors.m3.surfaceContainerHighest}
                            thumbColor={
                              Platform.OS === "ios"
                                ? undefined
                                : notifPrefs.enabled[key]
                                  ? colors.m3.onPrimary
                                  : colors.m3.outline
                            }
                          />
                        </Pressable>
                      );
                    },
                  )}
                  {notifPrefs.error ? (
                    <Text accessibilityLiveRegion="polite" style={[styles.feedbackError, styles.inlineFeedback]}>
                      {notifPrefs.error}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Armazenamento e histórico: cópia offline do catálogo e buscas recentes */}
          <View style={styles.sectionCard} onLayout={(event) => { sectionY.current.device = event.nativeEvent.layout.y; }}>
            {renderSectionHeader("device", "Armazenamento e histórico", "Catálogo offline e histórico de buscas", "document")}
            {expandedSection === "device" ? (
              <View style={styles.sectionBodyCard}>
                <Text style={styles.sectionDescription}>
                  O catálogo, a Estante e detalhes de livros visitados podem ficar salvos neste aparelho para leitura sem internet. Você pode remover essas cópias e carregar os dados novamente ao conectar. O histórico de buscas também fica salvo aqui e pode ser apagado separadamente.
                </Text>
                <OutlinedButton
                  label="Remover cópia do catálogo"
                  accessibilityLabel="Remover cópia do catálogo deste aparelho"
                  loading={state.clearingCache}
                  loadingLabel="Removendo cópia do catálogo"
                  onPress={() => setConfirmingCleanup("catalog")}
                />
                <OutlinedButton
                  label="Apagar histórico de buscas"
                  accessibilityLabel="Apagar histórico de buscas deste aparelho"
                  loading={state.clearingHistory}
                  loadingLabel="Apagando histórico de buscas"
                  onPress={() => setConfirmingCleanup("history")}
                />
                {state.historyCleared ? (
                  <Text accessibilityLiveRegion="polite" style={styles.feedbackSuccess}>
                    Histórico de buscas apagado.
                  </Text>
                ) : null}
                {state.historyError ? (
                  <Text accessibilityLiveRegion="polite" style={styles.feedbackError}>
                    {state.historyError}
                  </Text>
                ) : null}
                {state.cacheCleared ? (
                  <Text accessibilityLiveRegion="polite" style={styles.feedbackSuccess}>
                    Cópia do catálogo removida deste aparelho.
                  </Text>
                ) : null}
                {state.cacheError ? (
                  <Text accessibilityLiveRegion="polite" style={styles.feedbackError}>
                    {state.cacheError}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Sobre e atalhos (Spec 073) */}
          <View style={styles.sectionCard} onLayout={(event) => { sectionY.current.about = event.nativeEvent.layout.y; }}>
            {renderSectionHeader("about", "Sobre o IpêBook", "Ajuda, suporte, redes sociais e termos", "info")}
            {expandedSection === "about" ? (
              <View style={styles.sectionBodyList}>
                {aboutLinks.map(renderLink)}
                <View style={[styles.versionRow, aboutLinks.length > 0 && styles.linkDivider]}>
                  <Text style={styles.versionLabel}>Versão</Text>
                  <Text
                    accessibilityLabel={`Versão do aplicativo ${version ?? "desconhecida"}`}
                    style={styles.versionValue}
                  >
                    {version ?? "—"}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {hasAccount && !wide ? (
            <View style={styles.signOutRow}>
              <TextButton label="Sair da conta" tone="danger" onPress={() => { setSignOutError(null); setConfirmingSignOut(true); }} />
            </View>
          ) : null}

          <Text style={styles.footer}>
            Consulte os livros salvos e as configurações locais sem internet. Para publicar, favoritar ou negociar, conecte-se à internet.
          </Text>
          </View>
        </View>
      </ScrollEdgeScrollView>

      <NeighborhoodSelectorModal
        visible={neighborhood.isSelectorOpen}
        currentNeighborhood={neighborhood.activeNeighborhood}
        onSelect={(name) => void neighborhood.selectNeighborhood(name)}
        onClose={neighborhood.closeSelector}
      />
      {cleanupDialog ? (
        <Dialog
          visible
          title={cleanupDialog.title}
          message={cleanupDialog.message}
          confirmLabel={cleanupDialog.confirmLabel}
          cancelLabel="Cancelar"
          destructive
          loading={cleanupDialog.loading}
          onConfirm={() => void handleConfirmCleanup()}
          onCancel={() => setConfirmingCleanup(null)}
        />
      ) : null}
      <Dialog
        visible={confirmingSignOut}
        title="Sair da conta?"
        message={
          signOutError ??
          (!isOnline
            ? "Conecte-se à internet para sair da conta."
            : "Você volta a ver só o catálogo. Seus anúncios e conversas continuam salvos.")
        }
        confirmLabel="Sair"
        cancelLabel="Ficar"
        destructive
        loading={signingOut}
        onConfirm={() => void handleSignOut()}
        onCancel={() => {
          setConfirmingSignOut(false);
          setSignOutError(null);
        }}
      />
    </ScrollEdgeScreen>
  );
}

export default Settings;

function getIconToneStyle(icon: LinkItem["icon"], colors: ColorPalette) {
  switch (icon) {
    case "lock":
    case "bell":
    case "place":
    case "mail":
      return { backgroundColor: colors.m3.surfaceContainerHigh };
    case "block":
      return { backgroundColor: colors.errorContainer };
    case "flag":
      return { backgroundColor: colors.m3.tertiaryContainer };
    case "instagram":
      return { backgroundColor: colors.m3.secondaryContainer };
    default:
      return { backgroundColor: colors.m3.secondaryContainer };
  }
}

function getIconColor(icon: LinkItem["icon"], colors: ColorPalette) {
  switch (icon) {
    case "lock":
    case "bell":
    case "place":
    case "mail":
      return colors.action;
    case "block":
      return colors.error;
    case "flag":
      return colors.m3.onTertiaryContainer;
    default:
      return colors.m3.onSecondaryContainer;
  }
}
