import { useCallback, useEffect, useMemo, useState } from "react";
import type { Meeting } from "@/model/entities/meeting";
import { DomainError } from "@/model/errors";
import { Platform, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { IosBlurBottomBar } from "@/view/components/IosBlurBottomBar";
import { useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { triggerHaptic } from "@/view/haptics";
import { LoadingState } from "@/view/components/LoadingState";
import { makeAuthViewModel, makeDeliveryStatus, makeNegotiationRatingViewModel, makeRequestDetailViewModel } from "@/di/container";
import { fontFamily, tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { formatPrice } from "@/view/formatPrice";
import { COMMUNITY_MEMBER } from "@/view/requests/receivedRequests";
import { MeetingCard } from "@/view/requests/meetingCard";
import { BookCover } from "@/view/components/BookCover";
import { IconBadge } from "@/view/components/IconBadge";
import { Tag } from "@/view/components/Tag";
import { ScrollEdgeScrollView, ScrollEdgeScreen } from "@/view/components/ScrollEdgeScreen";
import { TopAppBar } from "@/view/components/TopAppBar";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { Avatar } from "@/view/components/Avatar";
import { AppIcon } from "@/view/components/AppIcon";
import { NegotiationRatingModal } from "@/view/requests/NegotiationRatingModal";
import { FilledButton } from "@/view/components/FilledButton";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { Dialog } from "@/view/components/Dialog";
import { WEB_MAX_WIDTH, WEB_GUTTER } from "@/view/webLayout";
import { useGuardedPress } from "@/view/useGuardedPress";
import { useOnRefocus } from "@/view/useRefocusKey";
import { standardVerticalScrollProps, scrollBottomPadding } from "@/view/scrollProps";

import { withPress } from "@/view/pressFeedback";
const WIDE_CONTENT_MAX_WIDTH = WEB_MAX_WIDTH;

export type RequestDetailProps = {
  requestId: string;
  sessionUserId: string;
  onBack?: () => void;
  onCancelSuccess?: (isOwner: boolean, bookId: string) => void;
  onNavigateToBookDetail?: (bookId: string) => void;
  /** Abre `06.04`/`06.13` para combinar ou reagendar (Spec 052). */
  onScheduleMeeting?: () => void;
  /** Abre a conversa em tela cheia (`/conversa/[id]`, Spec 082). */
  onOpenChat?: (requestId: string) => void;
  /** Abre "Entrega do livro": o anunciante mostra o QR e o leitor o lê (Spec 095). */
  onOpenDelivery?: () => void;
  focusKey?: number;
};

/**
 * Figma `06.05 · Encontro combinado` (`27:921` / Web `163:2131`) e
 * `06.06 · Acompanhar encontro` (`149:3467` / Web `370:16621`).
 */
export function RequestDetail({
  requestId,
  sessionUserId,
  onBack,
  onCancelSuccess,
  onNavigateToBookDetail,
  onScheduleMeeting,
  onOpenChat,
  onOpenDelivery,
  focusKey,
}: RequestDetailProps) {
  const [state, actions] = makeRequestDetailViewModel(requestId, sessionUserId);
  useOnRefocus(focusKey, () => {
    void (actions.refresh ?? actions.reload)();
  });
  const { colors } = useTheme();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const detail = state.detail;
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const handleMeetingChange = useCallback((value: Meeting | null) => setMeeting(value), []);
  const [refreshCount, setRefreshCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshCount((count) => count + 1);
    try {
      await actions.reload();
    } finally {
      setRefreshing(false);
    }
  }

  const counterpartId = detail?.counterpartId ?? "";
  const [ratingState, ratingActions] = makeNegotiationRatingViewModel(
    requestId,
    sessionUserId,
    counterpartId,
  );

  const delivery = makeDeliveryStatus(requestId, sessionUserId, (focusKey ?? 0) + refreshCount);
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [cancellingRequest, setCancellingRequest] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  // Web larga: coluna mais larga; livro e encontro de um lado, entrega e pessoa do outro.
  const wide = useIsWideWeb();
  // Só a confirmação de entrega conclui a negociação; uma avaliação anterior não substitui o QR.
  const completed = Boolean(delivery.completed);
  const meetingConfirmed = meeting?.status === "confirmed";

  const guardedBack = useGuardedPress(onBack);
  const guardedNavigateToBookDetail = useGuardedPress((bookId: string) => onNavigateToBookDetail?.(bookId));
  const guardedScheduleMeeting = useGuardedPress(onScheduleMeeting);
  const guardedOpenChat = useGuardedPress((id: string) => onOpenChat?.(id));
  const guardedOpenDelivery = useGuardedPress(onOpenDelivery);
  const awaitingMyConfirmation =
    meeting?.status === "proposed" && meeting.proposedBy !== sessionUserId;
  // Pedido ainda sem resposta ou encerrado: não há encontro a combinar.
  const requestStatus = detail?.request.status;
  const awaitingAnswer = requestStatus === "pending";
  const closed = requestStatus === "rejected" || requestStatus === "cancelled";
  const progress = [
    { label: awaitingAnswer ? "Aguardando resposta" : "Aceita", done: !awaitingAnswer },
    { label: meetingConfirmed ? "Encontro combinado" : "Combinar encontro", done: meetingConfirmed || completed },
    { label: "Concluída", done: completed },
  ];
  const currentStep = progress.findIndex((item) => !item.done);
  const deliveryCard =
    meetingConfirmed || delivery.completed ? (
      <View
        style={[styles.card, meetingConfirmed && !delivery.completed && styles.cardHighlighted]}
        testID="delivery-card"
      >
        <View style={styles.cardHeaderRow}>
          <IconBadge icon="check" tone={delivery.completed || meetingConfirmed ? "action" : "neutral"} />
          <Text accessibilityRole="header" style={styles.sectionHeader}>
            {delivery.completed ? "Entrega concluída" : "Entrega do livro"}
          </Text>
        </View>
        {delivery.completed ? (
          ratingState.userRating ? (
            <Text style={styles.bodyText}>
              Você avaliou esta negociação com {ratingState.userRating.score} estrelas.
            </Text>
          ) : (
            <>
              <Text style={styles.bodyText}>As duas pessoas confirmaram a entrega. Conte como foi.</Text>
              <FilledButton label="Avaliar negociação" onPress={() => setRatingModalVisible(true)} />
            </>
          )
        ) : (
          <>
            <Text style={styles.bodyText}>
              {delivery.role === "giver"
                ? "No encontro, mostre o QR para quem recebe o livro. A leitura conclui a negociação."
                : "No encontro, leia o QR que a outra pessoa mostra para concluir a negociação."}
            </Text>
            <FilledButton
              label={delivery.role === "giver" ? "Mostrar QR da entrega" : "Ler QR da entrega"}
              disabled={delivery.loading || !delivery.role}
              onPress={guardedOpenDelivery}
            />
            {delivery.error ? (
              <View style={{ gap: tokens.spacing[8] }}>
                <InlineErrorCard message={delivery.error} />
                <OutlinedButton label="Tentar novamente" onPress={() => setRefreshCount((count) => count + 1)} />
              </View>
            ) : null}
          </>
        )}
      </View>
    ) : null;

  const personChatRow = detail ? (
    <View style={[styles.personRow, !wide && styles.personRowFixed]}>
      <Avatar
        name={detail.counterpartName ?? COMMUNITY_MEMBER}
        photoUrl={detail.counterpartPhotoUrl ?? undefined}
        size={44}
      />
      <View style={styles.personText}>
        <Text style={styles.personName} numberOfLines={1} ellipsizeMode="tail">
          {detail.counterpartName ?? COMMUNITY_MEMBER}
        </Text>
        <Text style={styles.personRole} numberOfLines={1}>
          {detail.isOwner ? "Quer o livro" : "Anunciou o livro"}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Conversar com ${detail.counterpartName ?? COMMUNITY_MEMBER}`}
        onPress={() => {
          if (isIos) triggerHaptic("light");
          guardedOpenChat(requestId);
        }}
        style={withPress([
          styles.chatButton,
          isIos && (iosGlass ? styles.iosChatButtonGlass : styles.iosChatButtonOpaque),
        ])}
      >
        <AppIcon name="chat" size={20} color={colors.m3.onPrimary} />
        <Text style={styles.chatButtonText}>Conversar</Text>
      </Pressable>
    </View>
  ) : null;

  const fixedBottomChatBar =
    !wide && personChatRow ? (
      <IosBlurBottomBar innerStyle={styles.bottomChatBarInner} testID="request-detail-bottom-chat-bar">
        {personChatRow}
      </IosBlurBottomBar>
    ) : null;

  const canCancelNegotiation = Boolean(detail && !closed && !completed && actions.cancelRequest);
  const cancelHeaderButton = canCancelNegotiation ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail?.isOwner ? "Cancelar negociação" : "Desistir deste pedido"}
      hitSlop={8}
      onPress={() => {
        setCancelError(null);
        setConfirmCancelOpen(true);
      }}
      style={withPress(styles.headerCancelButton)}
    >
      <AppIcon name="close" size={22} color={colors.m3.onSurfaceVariant} />
    </Pressable>
  ) : undefined;

  return (
    <ScrollEdgeScreen
      style={styles.page}
      edges={fixedBottomChatBar ? ["top", "left", "right"] : undefined}
      header={
        <TopAppBar
          title="Acompanhar encontro"
          onBack={guardedBack}
          rightAction={cancelHeaderButton}
          contentMaxWidth={wide ? WIDE_CONTENT_MAX_WIDTH : undefined}
        />
      }
      overlay={fixedBottomChatBar}
    >
      <ScrollEdgeScrollView
        testID="request-detail-scroll"
        {...standardVerticalScrollProps}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: !wide && detail ? scrollBottomPadding.withBottomBar + tokens.spacing[16] : scrollBottomPadding.withoutBottomBar },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            colors={[colors.action]}
            tintColor={colors.action}
          />
        }
      >
        <View style={[styles.content, wide && styles.contentWide]}>
          {state.loading && !detail ? (
            <LoadingState
              label="Carregando detalhes da negociação"
              srText="Carregando detalhes…"
              variant="detail"
            />
          ) : state.error ? (
            <View style={styles.status}>
              <Text accessibilityRole="alert" style={styles.errorText}>
                {state.error}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tentar novamente"
                onPress={() => void actions.reload()}
                style={withPress(styles.retryButton)}
              >
                <Text style={styles.retryText}>Tentar novamente</Text>
              </Pressable>
            </View>
          ) : detail ? (
            <View style={styles.container}>
              <Text style={styles.heroHeadline}>
                {completed ? "Livro entregue. Boa leitura!" : "Seu próximo capítulo está perto."}
              </Text>
              {/* Aceita: a etapa "Aceita" já informa (Spec 083); o aviso fica só para a conclusão. */}
              {completed ? (
                <View style={styles.successBanner}>
                  <IconBadge icon="check" tone="action" />
                  <View style={styles.bannerTextContainer}>
                    <Text style={styles.successTitle}>Negociação concluída</Text>
                    <Text style={styles.successSubtitle}>
                      {ratingState.userRating
                        ? "Obrigado por avaliar. Isso ajuda a comunidade a confiar."
                        : "As duas pessoas confirmaram a entrega. Avaliar ajuda a comunidade a confiar."}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Onde a negociação está: aceita → encontro combinado → concluída. */}
              {closed ? null : (
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`Andamento: ${progress.filter((item) => item.done).length} de ${progress.length} etapas. ${progress.find((item) => !item.done)?.label ?? "Tudo concluído"}`}
                style={styles.progressRow}
              >
                {progress.map((item, index) => {
                  const current = index === currentStep;
                  const nextDone = progress[index + 1]?.done;
                  return (
                  <View
                    key={item.label}
                    accessibilityLabel={current ? `Etapa atual: ${item.label}` : undefined}
                    style={styles.progressItem}
                  >
                    <View style={styles.progressDotRow}>
                      <View
                        style={[
                          styles.progressLine,
                          index > 0 && item.done && styles.progressLineDone,
                          index === 0 && styles.progressLineHidden,
                        ]}
                      />
                      <View style={[styles.progressDot, item.done && styles.progressDotDone, current && styles.progressDotCurrent]}>
                        {item.done ? (
                          <AppIcon name="check" size={14} color={colors.surface} />
                        ) : (
                          <Text style={[styles.progressNumber, current && styles.progressNumberCurrent]}>{index + 1}</Text>
                        )}
                      </View>
                      <View
                        style={[
                          styles.progressLine,
                          index < progress.length - 1 && item.done && (nextDone || index + 1 === currentStep) && styles.progressLineDone,
                          index === progress.length - 1 && styles.progressLineHidden,
                        ]}
                      />
                    </View>
                    <Text style={[styles.progressLabel, item.done && styles.progressLabelDone, current && styles.progressLabelCurrent]}>
                      {item.label}
                    </Text>
                  </View>
                  );
                })}
              </View>
              )}
              {awaitingMyConfirmation && !completed ? (
                <View accessibilityRole="alert" style={styles.yourTurn}>
                  <AppIcon name="info" size={18} color={colors.actionDeep} />
                  <Text style={styles.yourTurnText}>
                    Sua vez: {detail.counterpartName ?? COMMUNITY_MEMBER} sugeriu um encontro. Confirme ou sugira outro horário.
                  </Text>
                </View>
              ) : null}

              <View style={[styles.columns, wide && styles.columnsWide]}>
              <View style={[styles.column, wide && styles.columnHalf]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ver anúncio de ${detail.book.title}`}
                onPress={() => guardedNavigateToBookDetail(detail.book.id)}
                style={withPress(styles.bookCard)}
              >
                <BookCover
                  id={detail.book.id}
                  title={detail.book.title}
                  photoUrl={detail.book.photoUrl}
                  variant="list"
                />
                <View style={styles.bookInfo}>
                  <Text style={styles.bookTitle}>{detail.book.title}</Text>
                  {/* "Autor desconhecido" é o texto de preenchimento do cadastro; sem autor real, não ocupa linha. */}
                  {detail.book.author !== "Autor desconhecido" ? <Text style={styles.bookAuthor}>{detail.book.author}</Text> : null}
                  <View style={styles.tagRow}>
                    <Tag variant={detail.book.modality} />
                    {detail.book.modality === "sale" && detail.book.price ? (
                      <Text style={styles.price}>{formatPrice(detail.book.price)}</Text>
                    ) : null}
                  </View>
                </View>
              </Pressable>

              {/* No mobile, quando o encontro já está confirmado e falta a entrega, prioriza o card da etapa ativa */}
              {!wide && meetingConfirmed && !delivery.completed ? deliveryCard : null}

              {awaitingAnswer || closed ? (
                <View style={styles.card} testID="request-status-card">
                  <View style={styles.cardHeaderRow}>
                    <IconBadge icon="calendar" tone="neutral" />
                    <Text accessibilityRole="header" style={styles.sectionHeader}>
                      {awaitingAnswer ? "Aguardando resposta" : requestStatus === "rejected" ? "Pedido recusado" : "Pedido cancelado"}
                    </Text>
                  </View>
                  <Text style={styles.bodyText}>
                    {awaitingAnswer
                      ? detail.isOwner
                        ? "Aceite ou recuse este pedido em Pedidos recebidos. O encontro é combinado depois do aceite."
                        : "Quem anunciou ainda não respondeu. O encontro é combinado depois do aceite."
                      : "Esta negociação foi encerrada e não terá encontro."}
                  </Text>
                </View>
              ) : (
                <MeetingCard
                  requestId={requestId}
                  sessionUserId={sessionUserId}
                  counterpartName={detail.counterpartName ?? COMMUNITY_MEMBER}
                  focusKey={(focusKey ?? 0) + refreshCount}
                  onScheduleMeeting={guardedScheduleMeeting}
                  onMeetingChange={handleMeetingChange}
                  concluded={Boolean(delivery.completed)}
                />
              )}
              </View>
              <View style={[styles.column, wide && styles.columnHalf]}>

              {wide || delivery.completed ? deliveryCard : null}

              {/* Pessoa da negociação em uma linha (Spec 083); no mobile fica fixa no rodapé */}
              {wide ? personChatRow : null}

              {/* Informações de apoio e próximos passos durante a espera de resposta */}
              {awaitingAnswer ? (
                <>
                  <View style={styles.infoCard}>
                    <View style={styles.cardHeaderRow}>
                      <IconBadge icon="info" tone="neutral" />
                      <Text accessibilityRole="header" style={styles.sectionHeader}>
                        Como funciona o processo
                      </Text>
                    </View>
                    <View style={styles.stepsList}>
                      <View style={styles.stepItem}>
                        <View style={styles.stepBullet}>
                          <Text style={styles.stepNumber}>1</Text>
                        </View>
                        <View style={styles.stepContent}>
                          <Text style={styles.stepTitle}>Notificação enviada</Text>
                          <Text style={styles.stepDesc}>
                            Quem anunciou recebeu sua proposta e responderá em breve.
                          </Text>
                        </View>
                      </View>
                      <View style={styles.stepItem}>
                        <View style={styles.stepBullet}>
                          <Text style={styles.stepNumber}>2</Text>
                        </View>
                        <View style={styles.stepContent}>
                          <Text style={styles.stepTitle}>Combinar encontro</Text>
                          <Text style={styles.stepDesc}>
                            Com a proposta aceita, vocês escolhem juntos um local e horário aqui no app.
                          </Text>
                        </View>
                      </View>
                      <View style={styles.stepItem}>
                        <View style={styles.stepBullet}>
                          <Text style={styles.stepNumber}>3</Text>
                        </View>
                        <View style={styles.stepContent}>
                          <Text style={styles.stepTitle}>Entrega presencial</Text>
                          <Text style={styles.stepDesc}>
                            No encontro público em Piripiri, a entrega é confirmada via leitura de QR Code.
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  {detail.safeMeetingPoints && detail.safeMeetingPoints.length > 0 ? (
                    <View style={styles.infoCard}>
                      <View style={styles.cardHeaderRow}>
                        <IconBadge icon="place" tone="neutral" />
                        <Text accessibilityRole="header" style={styles.sectionHeader}>
                          Locais sugeridos para entrega
                        </Text>
                      </View>
                      <Text style={styles.bodyText}>
                        Ao combinarem o encontro, recomendamos priorizar locais públicos e movimentados:
                      </Text>
                      <View style={styles.pointsList}>
                        {detail.safeMeetingPoints.map((point) => (
                          <View key={point.name} style={styles.pointRow}>
                            <AppIcon name="place" size={16} color={colors.action} />
                            <View style={styles.pointTextContainer}>
                              <Text style={styles.pointName}>{point.name}</Text>
                              <Text style={styles.pointAddress}>{point.address}</Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null}
              </View>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollEdgeScrollView>

      <Dialog
        visible={confirmCancelOpen}
        title={detail?.isOwner ? "Cancelar negociação?" : "Desistir da negociação?"}
        message={
          cancelError ??
          (detail?.isOwner
            ? "Se cancelar agora, quem pediu será informado e o livro volta a ficar disponível no catálogo."
            : "Se desistir agora, a negociação será cancelada e o livro volta a ficar disponível para outras pessoas.")
        }
        confirmLabel={detail?.isOwner ? "Sim, cancelar" : "Sim, desistir"}
        cancelLabel="Voltar"
        destructive
        loading={cancellingRequest}
        onConfirm={async () => {
          if (!actions.cancelRequest) return;
          setCancellingRequest(true);
          setCancelError(null);
          try {
            await actions.cancelRequest();
            setConfirmCancelOpen(false);
            if (isIos) triggerHaptic("success");
            if (onCancelSuccess && detail) {
              onCancelSuccess(detail.isOwner, detail.book.id);
            } else {
              onBack?.();
            }
          } catch (error) {
            setCancelError(
              error instanceof DomainError
                ? error.message
                : "Não foi possível cancelar agora. Tente novamente.",
            );
          } finally {
            setCancellingRequest(false);
          }
        }}
        onCancel={() => {
          setCancelError(null);
          setConfirmCancelOpen(false);
        }}
      />

      {detail ? (
        <NegotiationRatingModal
          visible={ratingModalVisible}
          counterpartName={detail.counterpartName ?? COMMUNITY_MEMBER}
          selectedScore={ratingState.selectedScore}
          onSelectScore={ratingActions.setSelectedScore}
          comment={ratingState.comment}
          onChangeComment={ratingActions.setComment}
          onSubmit={async () => ratingActions.submitRating()}
          onClose={() => {
            setRatingModalVisible(false);
            ratingActions.resetFeedback();
          }}
          isSubmitting={ratingState.isSubmitting}
          submitError={ratingState.submitError}
          isSuccess={ratingState.isSuccess}
        />
      ) : null}
    </ScrollEdgeScreen>
  );
}

export type RequestDetailScreenProps = {
  requestId: string;
  onBack?: () => void;
  onCancelSuccess?: (isOwner: boolean, bookId: string) => void;
  onRequireSignIn?: () => void;
  onNavigateToBookDetail?: (bookId: string) => void;
  onScheduleMeeting?: () => void;
  onOpenChat?: (requestId: string) => void;
  /** Abre "Entrega do livro": o anunciante mostra o QR e o leitor o lê (Spec 095). */
  onOpenDelivery?: () => void;
  focusKey?: number;
};

export default function RequestDetailScreen({
  requestId,
  onBack,
  onCancelSuccess,
  onRequireSignIn,
  onNavigateToBookDetail,
  onScheduleMeeting,
  onOpenChat,
  onOpenDelivery,
  focusKey,
}: RequestDetailScreenProps) {
  const [authState] = makeAuthViewModel();

  useEffect(() => {
    if (!authState.loading && !authState.user) {
      onRequireSignIn?.();
    }
  }, [authState.loading, authState.user, onRequireSignIn]);

  if (authState.loading || !authState.user) return null;

  return (
    <RequestDetail
      requestId={requestId}
      sessionUserId={authState.user.id}
      onBack={onBack}
      onCancelSuccess={onCancelSuccess}
      onNavigateToBookDetail={onNavigateToBookDetail}
      onScheduleMeeting={onScheduleMeeting}
      onOpenChat={onOpenChat}
      onOpenDelivery={onOpenDelivery}
      focusKey={focusKey}
    />
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    progressRow: { flexDirection: "row", justifyContent: "space-between" },
    progressItem: { flex: 1, alignItems: "center", gap: tokens.spacing[4] },
    progressDotRow: { flexDirection: "row", alignItems: "center", width: "100%" },
    progressLine: { flex: 1, height: 2, backgroundColor: colors.m3.outlineVariant },
    progressLineDone: { backgroundColor: colors.action },
    progressLineHidden: { backgroundColor: "transparent" },
    progressDot: {
      width: 24,
      height: 24,
      borderRadius: tokens.radius.cardSmall,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.m3.outline,
    },
    progressDotDone: { backgroundColor: colors.action, borderColor: colors.action },
    progressNumber: { ...tokens.typography.labelMedium, color: colors.m3.onSurfaceVariant },
    progressLabel: { ...tokens.typography.labelMedium, color: colors.m3.onSurfaceVariant, textAlign: "center" },
    progressLabelDone: { color: colors.text },
    // Etapa em andamento (Spec 083): contorno e número verdes, rótulo em negrito.
    progressDotCurrent: { borderColor: colors.action, borderWidth: 2 },
    progressNumberCurrent: { color: colors.action, fontWeight: tokens.fontWeight.bold },
    progressLabelCurrent: { color: colors.action, fontWeight: tokens.fontWeight.bold },
    yourTurn: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.medium,
      backgroundColor: colors.m3.surfaceContainerHigh,
    },
    yourTurnText: { flex: 1, ...tokens.typography.bodyMedium, color: colors.actionDeep },
  page: { flex: 1, minHeight: 0, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingBottom: tokens.spacing[48] },
  content: {
    flex: 1,
    width: "100%",
    padding: tokens.spacing[16],
  },
  status: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: tokens.spacing[16],
    paddingTop: tokens.spacing[48],
  },
  body: {
    ...tokens.typography.bodyMedium,
    color: colors.secondaryText,
    textAlign: "center",
  },
  errorText: {
    ...tokens.typography.bodyMedium,
    color: colors.error,
    textAlign: "center",
  },
  retryButton: {
    paddingVertical: tokens.spacing[8],
    paddingHorizontal: tokens.spacing[24],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.m3.outline,
    minHeight: tokens.accessibility.touchTarget,
    justifyContent: "center",
  },
  retryText: {
    ...tokens.typography.bodyMedium,
    color: colors.action,
    fontWeight: tokens.fontWeight.semiBold,
  },
  container: { gap: tokens.spacing[16] },
  contentWide: { maxWidth: WIDE_CONTENT_MAX_WIDTH, alignSelf: "center", paddingHorizontal: WEB_GUTTER },
  columns: { gap: tokens.spacing[16] },
  columnsWide: { flexDirection: "row", alignItems: "flex-start", gap: tokens.spacing[32] },
  column: { gap: tokens.spacing[16] },
  columnHalf: { flex: 1 },
  // Manchete menor (Spec 083) para a ação do momento caber acima da dobra.
  heroHeadline: {
    ...tokens.typography.brandTitle,
    color: colors.text,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.m3.primaryContainer,
    borderWidth: 1,
    borderColor: `${colors.action}30`,
    padding: tokens.spacing[16],
    borderRadius: tokens.radius.medium,
    gap: tokens.spacing[12],
  },
  bannerTextContainer: {
    flex: 1,
    gap: tokens.spacing[4],
  },
  successTitle: {
    ...tokens.typography.titleMedium,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.m3.onPrimaryContainer,
  },
  successSubtitle: {
    ...tokens.typography.bodyMedium,
    color: colors.m3.onPrimaryContainer,
  },
  bookCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: tokens.radius.medium,
    padding: tokens.spacing[12],
    gap: tokens.spacing[12],
    borderWidth: 1,
    borderColor: colors.book.paperEdge,
    ...iosNeutralCardStyle(colors),
  },
  bookInfo: { flex: 1, gap: tokens.spacing[4] },
  bookTitle: {
    ...tokens.typography.titleMedium,
    fontFamily: tokens.typography.displayLarge.fontFamily,
    color: colors.text,
  },
  bookAuthor: {
    ...tokens.typography.bodyMedium,
    color: colors.secondaryText,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[8],
    marginTop: tokens.spacing[4],
  },
  price: {
    ...tokens.typography.bodyMedium,
    fontWeight: tokens.fontWeight.semiBold,
    color: colors.action,
  },
  card: {
    backgroundColor: colors.surface,
    padding: tokens.spacing[16],
    borderRadius: tokens.radius.medium,
    borderWidth: 1,
    borderColor: colors.m3.outlineVariant,
    ...iosNeutralCardStyle(colors),
    gap: tokens.spacing[8],
  },
  cardHighlighted: {
    borderColor: `${colors.action}50`,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[12],
  },
  sectionHeader: {
    flex: 1,
    ...tokens.typography.titleMedium,
    fontFamily: fontFamily.semiBold,
    color: colors.m3.onSurface,
  },
  bodyText: {
    ...tokens.typography.bodyMedium,
    color: colors.text,
  },
  highlightText: {
    fontWeight: tokens.fontWeight.bold,
    color: colors.action,
  },
  // Linha da pessoa (Spec 083): avatar, nome, papel e botão tonal "Conversar".
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing[12],
    padding: tokens.spacing[12],
    borderRadius: tokens.radius.card,
    backgroundColor: colors.m3.surfaceContainerLow,
    ...iosNeutralCardStyle(colors),
  },
  personRowFixed: {
    backgroundColor: "transparent",
    borderWidth: 0,
    padding: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  bottomChatBarInner: {
    maxWidth: 520,
    paddingHorizontal: tokens.spacing[16],
    paddingTop: tokens.spacing[12],
    paddingBottom: Platform.OS === "web" ? tokens.spacing[12] : tokens.spacing[8],
  },
  personText: { flex: 1, minWidth: 0, gap: tokens.spacing[2] },
  personName: { ...tokens.typography.bodyLarge, fontWeight: tokens.fontWeight.semiBold, color: colors.m3.onSurface },
  personRole: { ...tokens.typography.bodyMedium, color: colors.m3.onSurfaceVariant },
  chatButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacing[8],
    minHeight: tokens.accessibility.touchTarget,
    paddingHorizontal: tokens.spacing[20],
    borderRadius: tokens.radius.full,
    backgroundColor: colors.action,
  },
  iosChatButtonGlass: {
    borderCurve: "continuous",
    backgroundColor: colors.action,
    shadowColor: "#2e2b21",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  iosChatButtonOpaque: {
    borderCurve: "continuous",
    backgroundColor: colors.action,
  },
  chatButtonText: {
    ...tokens.typography.labelLarge,
    fontWeight: tokens.fontWeight.semiBold,
    color: colors.m3.onPrimary,
  },
  infoCard: {
    backgroundColor: colors.surface,
    padding: tokens.spacing[16],
    borderRadius: tokens.radius.medium,
    borderWidth: 1,
    borderColor: colors.m3.outlineVariant,
    ...iosNeutralCardStyle(colors),
    gap: tokens.spacing[12],
  },
  stepsList: {
    gap: tokens.spacing[12],
    marginTop: tokens.spacing[4],
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: tokens.spacing[12],
  },
  stepBullet: {
    width: 24,
    height: 24,
    borderRadius: tokens.radius.full,
    backgroundColor: colors.m3.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  stepNumber: {
    ...tokens.typography.labelSmall,
    fontWeight: tokens.fontWeight.bold,
    color: colors.action,
  },
  stepContent: {
    flex: 1,
    gap: tokens.spacing[2],
  },
  stepTitle: {
    ...tokens.typography.bodyMedium,
    fontWeight: tokens.fontWeight.semiBold,
    color: colors.text,
  },
  stepDesc: {
    ...tokens.typography.footnote,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  pointsList: { gap: tokens.spacing[10], marginTop: tokens.spacing[6] },
  pointRow: { flexDirection: "row", alignItems: "flex-start", gap: tokens.spacing[8], paddingVertical: tokens.spacing[4] },
  pointTextContainer: { flex: 1, gap: tokens.spacing[2] },
  pointName: { ...tokens.typography.bodyMedium, fontWeight: tokens.fontWeight.semiBold, color: colors.text },
  pointAddress: { ...tokens.typography.footnote, color: colors.secondaryText },
  headerCancelButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radius.full,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as never) : {}),
  },
  });
}
