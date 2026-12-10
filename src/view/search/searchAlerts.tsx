import { useId, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ScrollEdgeFlatList } from "@/view/components/ScrollEdgeScreen";
import { ScreenContainer } from "@/view/components/ScreenContainer";
import { triggerHaptic } from "@/view/haptics";
import { AppIcon } from "@/view/components/AppIcon";
import { ErrorState } from "@/view/components/ErrorState";
import { FilledButton } from "@/view/components/FilledButton";
import { IconBadge } from "@/view/components/IconBadge";
import { LoadingState } from "@/view/components/LoadingState";
import { OfflineState } from "@/view/components/OfflineState";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { Tag } from "@/view/components/Tag";
import { ALERT_CITY, ALERT_MODALITY_SUMMARY } from "@/view/search/alertLabels";
import { TopAppBar } from "@/view/components/TopAppBar";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { makeNetworkStatus, makeSearchAlertsViewModel } from "@/di/container";
import { WEB_GUTTER, WEB_MAX_WIDTH, useWebColumns } from "@/view/webLayout";
import { withPress } from "@/view/pressFeedback";
import { useGuardedPress } from "@/view/useGuardedPress";
import { standardVerticalScrollProps, scrollBottomPadding } from "@/view/scrollProps";
export type SearchAlertsProps = {
  userId: string | null;
  sessionLoading?: boolean;
  initialQuery?: string;
  onBack: () => void;
  onLogin: () => void;
  /** Abre a busca do catálogo, como o botão "Procurar outro livro" do Figma `02.07`. */
  onSearchBooks?: () => void;
  onManageAlert?: (alertId: string) => void;
};

/**
 * Figma `02.07 · Meus alertas` (`145:2921` / Web `370:17381`),
 * `02.08 · Avisaremos você` (`19:420` / Web `148:968`),
 * `02.09`–`02.13` (`254:4285`–`254:4728` / Web `370:15901`–`370:16061`).
 */
export default function SearchAlerts({ userId, sessionLoading = false, initialQuery = "", onBack, onLogin, onSearchBooks, onManageAlert }: SearchAlertsProps) {
  const guardedBack = useGuardedPress(onBack);
  const guardedLogin = useGuardedPress(onLogin);
  const guardedSearchBooks = useGuardedPress(onSearchBooks);
  const guardedManageAlert = useGuardedPress(onManageAlert);
  const [state, actions] = makeSearchAlertsViewModel(userId, initialQuery);
  const { isOnline } = makeNetworkStatus();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // Web larga: coluna mais ampla e dois alertas por linha.
  const wide = useIsWideWeb();
  const listColumns = useWebColumns(2, 3);
  const [queryFocused, setQueryFocused] = useState(false);
  const errorId = useId();
  const loadError = state.loadError ?? null;
  const formError = loadError ? null : state.error;
  const hasError = Boolean(formError);
  /**
   * Sem alertas, `02.08` dispensa a manchete da lista cheia. O formulário permanece porque o alerta
   * também nasce aqui (Spec 016), além de `02.06`.
   */
  const showListChrome = state.loading || state.alerts.length > 0;

  const hasScrollableAlerts = !sessionLoading && Boolean(userId) && !state.loading && !loadError;
  const scrollForm = Platform.OS === "ios" && hasScrollableAlerts;
  const form = (
    <>
      {showListChrome ? (
        <View style={[styles.heroHeader, wide && styles.wideFullWidth]}>
          <Text style={styles.heroTitle}>O próximo livro pode chegar.</Text>
          <Text style={styles.body}>
            Avisamos quando houver um anúncio que combine com sua busca.
          </Text>
        </View>
      ) : null}
      <View style={[styles.formCard, wide && styles.wideFullWidth]}>
        <Text style={styles.formTitle}>
          Avisaremos você
        </Text>
        <Text style={styles.body}>
          Avisaremos na central de notificações quando surgir um livro com este título ou autor.
        </Text>
        <TextInput
          accessibilityLabel="Termo do alerta"
          value={state.query}
          onChangeText={actions.setQuery}
          accessibilityHint={hasError ? formError ?? undefined : undefined}
          aria-describedby={hasError ? errorId : undefined}
          placeholder="Título ou autor"
          placeholderTextColor={colors.secondaryText}
          onFocus={() => setQueryFocused(true)}
          onBlur={() => setQueryFocused(false)}
          style={[styles.input, queryFocused && !hasError && styles.inputFocused, hasError && styles.inputError]}
          maxLength={100}
        />
        {hasError ? (
          <Text nativeID={errorId} accessibilityRole="alert" style={styles.error}>
            {formError}
          </Text>
        ) : null}
        {state.message ? (
          <Text accessibilityRole="alert" style={styles.successMessage}>
            {state.message}
          </Text>
        ) : null}
        <FilledButton
          label="Criar alerta"
          onPress={() => {
            if (Platform.OS === "ios") triggerHaptic("selection");
            void actions.create();
          }}
        />
      </View>

    </>
  );

  return (
    <ScreenContainer
      maxWidth={wide ? WIDE_CONTENT_MAX_WIDTH : 720}
      scroll={false}
      hasScrollableList={hasScrollableAlerts}
      paddingHorizontal={0}
      paddingTop={0}
      paddingBottom={0}
      header={
        wide ? (
          <View style={styles.wideHeader}>
            <View style={styles.wideHeaderLeft}>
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
                  Meus alertas
                </Text>
                <Text style={styles.wideSubtitle}>
                  Avisamos você quando novos livros chegarem em Piripiri ou Batalha
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <TopAppBar
            title="Meus alertas"
            onBack={guardedBack}
            contentMaxWidth={undefined}
          />
        )
      }
    >
      {sessionLoading ? (
        <View style={[styles.content, wide && styles.contentWide]}>
          <LoadingState label="Carregando alertas" />
        </View>
      ) : !userId ? (
        <View style={[styles.centered, wide && styles.centeredWide]}>
          <IconBadge icon="bell" tone="action" size="large" />
          <Text accessibilityRole="header" style={styles.emptyTitle}>
            Entre para criar alertas
          </Text>
          <Text style={styles.bodyCenter}>
            Receba um aviso quando alguém anunciar o livro que você procura em Piripiri ou Batalha.
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Entrar" onPress={guardedLogin} style={withPress(styles.loginButton)}>
            <Text style={styles.link}>Entrar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.content, wide && styles.contentWide]}>
          {scrollForm ? null : form}

          {state.loading ? (
            <LoadingState label="Carregando alertas" />
          ) : loadError ? (
            isOnline ? (
              <ErrorState message={loadError} onRetry={() => void actions.reload()} />
            ) : (
              <OfflineState onRetry={() => void actions.reload()} />
            )
          ) : (
            <ScrollEdgeFlatList
              key={wide ? `colunas-${listColumns}` : "uma-coluna"}
              numColumns={wide ? listColumns : 1}
              columnWrapperStyle={wide ? { gap: tokens.spacing[12] } : undefined}
              style={styles.flexOne}
              data={state.alerts}
              ListHeaderComponent={scrollForm ? form : undefined}
              keyExtractor={(item) => item.id}
              contentContainerStyle={[
                styles.listContent,
                { paddingBottom: scrollBottomPadding.withoutBottomBar },
              ]}
              {...standardVerticalScrollProps}
              ListEmptyComponent={
                <View testID="search-alerts-empty-state" style={[styles.emptyBox, wide && styles.emptyBoxWide]}>
                  <Text accessibilityRole="header" style={styles.emptyHeadline}>
                    Nenhum alerta criado
                  </Text>
                  <Text style={[styles.body, wide && { textAlign: "center" }]}>
                    Busque um título ou tema e ative um alerta para receber novidades.
                  </Text>
                  {/* `02.13`: a ação vem logo depois do texto, não presa ao rodapé (Spec 043, RN-11). */}
                  {onSearchBooks ? <FilledButton label="Procurar um livro" onPress={guardedSearchBooks} /> : null}
                </View>
              }
              renderItem={({ item }) => (
                <View style={[styles.alertItem, wide && { flex: 1, minWidth: 0 }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Gerenciar alerta ${item.query}`}
                    onPress={() => {
                      if (Platform.OS === "ios") triggerHaptic("light");
                      guardedManageAlert(item.id);
                    }}
                    style={withPress(styles.row)}
                  >
                    <AppIcon name="bell" size={24} color={colors.text} />
                    <View style={styles.rowText}>
                      <Text style={styles.title}>{item.query}</Text>
                      <Text style={styles.metaText}>{`${ALERT_MODALITY_SUMMARY(item.modalities)} · ${ALERT_CITY}`}</Text>
                      {item.active ? null : <Tag variant="paused" label="Pausado" />}
                    </View>
                  </Pressable>
                  {item.active ? (
                    <View testID={`active-alert-card-${item.id}`} style={styles.activeAlertCard}>
                      <Text style={styles.activeAlertTitle}>Alerta ativo</Text>
                      <Text style={styles.activeAlertBody}>
                        {`Você recebe uma notificação quando um novo livro corresponde à busca por ${item.query}.`}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            />
          )}
          {onSearchBooks && showListChrome ? (
            <View style={styles.searchAction}>
              <OutlinedButton label="Procurar outro livro" onPress={guardedSearchBooks} />
            </View>
          ) : null}
        </View>
      )}
    </ScreenContainer>
  );
}

const WIDE_CONTENT_MAX_WIDTH = WEB_MAX_WIDTH;

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, minHeight: 0 },
  flexOne: { flex: 1, minHeight: 0 },
  wideHeader: {
    width: "100%",
    maxWidth: WIDE_CONTENT_MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: WEB_GUTTER,
    paddingTop: tokens.spacing[24],
    paddingBottom: tokens.spacing[12],
  },
  wideHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[16],
  },
  wideBackButton: {
    width: tokens.spacing[40],
    height: tokens.spacing[40],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.m3.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
  },
  wideTitle: {
    ...tokens.typography.brandLargeTitle,
    color: colors.brandBrown,
  },
  wideSubtitle: {
    ...tokens.typography.bodyMedium,
    color: colors.m3.onSurfaceVariant,
    marginTop: tokens.spacing[2],
  },
  content: {
    flex: 1,
    minHeight: 0,
    width: "100%",
    padding: tokens.spacing[24],
    gap: tokens.spacing[16],
  },
  contentWide: {
    maxWidth: WEB_MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: WEB_GUTTER,
    minHeight: 0,
  },
  centered: {
    flex: 1,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    padding: tokens.spacing[24],
    gap: tokens.spacing[12],
  },
  centeredWide: {
    backgroundColor: colors.m3.surfaceContainerLow,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    padding: tokens.spacing[40],
    marginTop: tokens.spacing[40],
  },
  wideFullWidth: {
    maxWidth: "100%",
  },
  heroHeader: {
    gap: tokens.spacing[4],
    maxWidth: 640,
  },
  heroTitle: {
    ...tokens.typography.displayLarge,
    color: colors.text,
  },
  formCard: {
    backgroundColor: colors.m3.surfaceContainerLow,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    padding: tokens.spacing[20],
    gap: tokens.spacing[12],
    maxWidth: 640,
    width: "100%",
  },
  formTitle: {
    ...tokens.typography.titleMedium,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.text,
  },
  title: {
    ...tokens.typography.titleMedium,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.text,
  },
  emptyHeadline: {
    ...tokens.typography.titleLarge,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.text,
  },
  emptyTitle: {
    ...tokens.typography.titleMedium,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.text,
    textAlign: "center",
  },
  metaText: {
    ...tokens.typography.labelMedium,
    color: colors.secondaryText,
  },
  body: {
    ...tokens.typography.bodyMedium,
    color: colors.secondaryText,
  },
  bodyCenter: {
    ...tokens.typography.bodyMedium,
    color: colors.secondaryText,
    textAlign: "center",
  },
  error: {
    ...tokens.typography.bodyMedium,
    color: colors.error,
  },
  successMessage: {
    ...tokens.typography.bodyMedium,
    color: colors.success,
    fontWeight: tokens.fontWeight.semiBold,
  },
  searchAction: {
    paddingHorizontal: tokens.spacing[16],
    paddingTop: tokens.spacing[8],
  },
  link: {
    ...tokens.typography.bodyMedium,
    color: colors.action,
    fontWeight: tokens.fontWeight.semiBold,
  },
  loginButton: {
    minHeight: tokens.accessibility.touchTarget,
    justifyContent: "center",
    paddingHorizontal: tokens.spacing[16],
  },
  input: {
    minHeight: tokens.accessibility.touchTarget,
    borderWidth: 1,
    borderColor: Platform.OS === "ios" ? tokens.ios.separator : colors.m3.outline,
    backgroundColor: Platform.OS === "ios" ? tokens.ios.cell : colors.surface,
    borderRadius: tokens.radius.small,
    ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
    paddingHorizontal: tokens.spacing[12],
    ...tokens.typography.bodyLarge,
    color: colors.text,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as never) : {}),
  },
  inputFocused: {
    borderColor: Platform.OS === "ios" ? colors.m3.focusRing : colors.action,
    borderWidth: 2,
  },
  inputError: {
    borderColor: colors.error,
  },
  listContent: {
    gap: tokens.spacing[12],
    paddingBottom: tokens.spacing[24],
  },
  emptyBox: {
    paddingHorizontal: tokens.spacing[16],
    paddingVertical: tokens.spacing[8],
    gap: tokens.spacing[8],
  },
  emptyBoxWide: {
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
    backgroundColor: colors.m3.surfaceContainerLow,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    padding: tokens.spacing[32],
    marginTop: tokens.spacing[16],
    alignItems: "center",
  },
  alertItem: {
    backgroundColor: colors.m3.surfaceContainerLow,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    padding: tokens.spacing[16],
    gap: tokens.spacing[12],
  },
  row: {
    minHeight: tokens.accessibility.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: tokens.spacing[8],
    gap: tokens.spacing[12],
  },
  activeAlertCard: {
    backgroundColor: colors.m3.primaryContainer,
    borderRadius: tokens.radius.medium,
    padding: tokens.spacing[16],
    gap: tokens.spacing[4],
  },
  activeAlertTitle: {
    ...tokens.typography.titleMedium,
    color: colors.m3.onPrimaryContainer,
  },
  activeAlertBody: {
    ...tokens.typography.bodyMedium,
    color: colors.m3.onPrimaryContainer,
  },
  rowText: {
    flex: 1,
    gap: tokens.spacing[6],
  },
  });
}
