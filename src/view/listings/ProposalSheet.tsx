import { type ComponentRef, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import type { Book } from "@/model/entities/book";
import { AppIcon, type AppIconName } from "@/view/components/AppIcon";
import { BookCover } from "@/view/components/BookCover";
import { FilledButton } from "@/view/components/FilledButton";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { IosGlassBackdrop, useOpaqueIosSurfaces } from "@/view/components/IosGlassBackdrop";
import { ModalGlassSurface } from "@/view/components/ModalGlassSurface";
import { Tag } from "@/view/components/Tag";
import { TextButton } from "@/view/components/TextButton";
import { formatPrice } from "@/view/formatPrice";
import { triggerHaptic } from "@/view/haptics";
import { withPress } from "@/view/pressFeedback";
import { standardHorizontalScrollProps, standardVerticalScrollProps } from "@/view/scrollProps";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, tokens } from "@/view/tokens";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { useAnimatedKeyboardInset } from "@/view/useKeyboardInset";
import { useKeyboardVisible } from "@/view/useKeyboardVisible";

export type ProposalSheetProps = {
  visible: boolean;
  onClose: () => void;
  targetBook: Book;
  userBooks?: readonly Book[];
  loadingBooks?: boolean;
  submitting?: boolean;
  submitDisabled?: boolean;
  error?: string | null;
  onSubmit: (options: { initialMessage?: string; offeredBookId?: string }) => Promise<void>;
};

const proposalSheetStylesCache = new WeakMap<ColorPalette, ReturnType<typeof createStyles>>();
function getProposalSheetStyles(colors: ColorPalette) {
  let cached = proposalSheetStylesCache.get(colors);
  if (!cached) {
    cached = createStyles(colors);
    proposalSheetStylesCache.set(colors, cached);
  }
  return cached;
}

export function ProposalSheet(props: ProposalSheetProps) {
  if (!props.visible) return null;
  return (
    <Modal
      statusBarTranslucent
      navigationBarTranslucent
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      accessibilityViewIsModal
      aria-modal
    >
      <SafeAreaProvider initialMetrics={initialWindowMetrics ?? undefined}>
        <ProposalSheetContent {...props} />
      </SafeAreaProvider>
    </Modal>
  );
}

const QUICK_SUGGESTIONS: Readonly<Record<Book["modality"], readonly string[]>> = {
  sale: [
    "Ainda está disponível?",
    "Podemos combinar na Praça da Bandeira?",
    "Consigo retirar no IFPI.",
  ],
  trade: [
    "Tenho interesse na troca!",
    "Veja se algum livro meu te interessa.",
    "Podemos combinar na Praça da Bandeira?",
  ],
  donation: [
    "Tenho interesse neste livro!",
    "Ainda está disponível?",
    "Posso retirar na Praça da Bandeira.",
  ],
};

function ProposalSheetContent({
  onClose,
  targetBook,
  userBooks = [],
  loadingBooks = false,
  submitting = false,
  submitDisabled = false,
  error = null,
  onSubmit,
}: Omit<ProposalSheetProps, "visible">) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wideWeb = useIsWideWeb();
  const isIos = Platform.OS === "ios";
  const opaqueIos = useOpaqueIosSurfaces();
  const iosGlass = isIos && !opaqueIos;
  const keyboardInset = useAnimatedKeyboardInset();
  const isKeyboardVisible = useKeyboardVisible();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const styles = getProposalSheetStyles(colors);

  const [message, setMessage] = useState("");
  const [messageFocused, setMessageFocused] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  const isTrade = targetBook.modality === "trade";
  const headerIcon: AppIconName =
    targetBook.modality === "trade"
      ? "swap"
      : targetBook.modality === "donation"
        ? "heart"
        : "category";
  const salePriceLabel =
    targetBook.modality === "sale" && targetBook.price != null ? formatPrice(targetBook.price) : null;
  const availableUserBooks = useMemo(
    () => userBooks.filter((b) => b.status === "available" && b.id !== targetBook.id),
    [userBooks, targetBook.id],
  );

  const handleSubmit = async () => {
    if (submitDisabled) return;
    await onSubmit({
      initialMessage: message.trim() || undefined,
      offeredBookId: isTrade && selectedBookId ? selectedBookId : undefined,
    });
  };

  const sheetTitle = isTrade ? "Proposta de Troca" : "Solicitar Negociação";
  const quickSuggestionChips = QUICK_SUGGESTIONS[targetBook.modality].map((suggestion) => {
    const selected = message === suggestion;
    return (
      <Pressable
        key={suggestion}
        accessibilityRole="button"
        accessibilityLabel={`Sugestão rápida: ${suggestion}`}
        accessibilityHint="Preenche o campo de mensagem"
        accessibilityState={{ selected }}
        hitSlop={4}
        onPress={() => {
          if (isIos) triggerHaptic("selection");
          setMessage((curr) => (curr === suggestion ? "" : suggestion));
        }}
        style={withPress([
          styles.quickChip,
          isIos && (iosGlass ? styles.iosQuickChipGlass : styles.iosQuickChipOpaque),
          selected && styles.quickChipSelected,
          iosGlass && selected && styles.iosQuickChipSelected,
          isIos && !iosGlass && selected && styles.iosQuickChipOpaqueSelected,
        ])}
      >
        {iosGlass ? (
          <IosGlassBackdrop
            isInteractive
            tintColor={selected ? colors.m3.primaryContainer : undefined}
            style={styles.iosGlassFull}
            testID="proposal-sheet-chip-glass"
          />
        ) : null}
        <Text
          style={[
            styles.quickChipText,
            selected && styles.quickChipTextSelected,
            isIos && selected && styles.iosQuickChipTextSelected,
          ]}
        >
          {suggestion}
        </Text>
      </Pressable>
    );
  });

  return (
    <>
      <Animated.View
        testID="proposal-sheet-scrim"
        style={[
          styles.scrim,
          wideWeb && styles.scrimWide,
          !wideWeb && { paddingTop: insets.top + tokens.spacing[12], paddingBottom: keyboardInset },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar formulário de proposta"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <ModalGlassSurface
          sheet
          radius={tokens.radius.xxl}
          style={[
            styles.sheet,
            isIos && styles.iosSheetOverflow,
            wideWeb && styles.sheetWide,
            {
              paddingBottom:
                !wideWeb && isKeyboardVisible
                  ? tokens.spacing[12]
                  : Math.max(insets.bottom, tokens.spacing[16]),
            },
          ]}
        >
          {wideWeb ? null : <View style={styles.dragHandle} />}

          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconBox, iosGlass && styles.iosGlassCircle]}>
                {iosGlass ? (
                  <IosGlassBackdrop tintColor={colors.nature.sprout} style={styles.iosGlassFull} />
                ) : null}
                <AppIcon name={headerIcon} size={20} color={colors.action} />
              </View>
              <Text accessibilityRole="header" style={styles.title}>
                {sheetTitle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              hitSlop={8}
              onPress={onClose}
              style={withPress([
                styles.closeButton,
                isIos && (iosGlass ? styles.iosGlassCircle : styles.iosCloseOpaque),
              ])}
            >
              {iosGlass ? (
                <IosGlassBackdrop
                  isInteractive
                  style={styles.iosGlassFull}
                  testID="proposal-sheet-close-glass"
                />
              ) : null}
              <AppIcon name="close" size={20} color={colors.m3.onSurfaceVariant} />
            </Pressable>
          </View>

          <ScrollView
            ref={scrollRef}
            {...standardVerticalScrollProps}
            contentInsetAdjustmentBehavior={isIos ? "never" : undefined}
            style={styles.content}
            contentContainerStyle={styles.contentContainer}
          >
            {/* Resumo do livro alvo */}
            <View
              style={[
                styles.targetBookCard,
                isIos && (iosGlass ? styles.iosGlassSurfaceCard : styles.iosOpaqueSurfaceCard),
              ]}
            >
              {iosGlass ? <IosGlassBackdrop style={styles.iosGlassCardShape} /> : null}
              <BookCover
                id={targetBook.id}
                title={targetBook.title}
                photoUrl={targetBook.photoUrl}
                variant="list"
              />
              <View style={styles.targetBookInfo}>
                <Text style={styles.targetBookTitle} numberOfLines={2}>
                  {targetBook.title}
                </Text>
                <Text style={styles.targetBookAuthor} numberOfLines={1}>
                  {targetBook.author}
                </Text>
                <View style={styles.tagWrapper}>
                  <Tag variant={targetBook.modality} />
                  {salePriceLabel ? (
                    <Text style={styles.targetBookPrice}>{salePriceLabel}</Text>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Campo de mensagem opcional */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>Mensagem para quem anunciou (opcional)</Text>
                <Text style={styles.charCounter}>{message.length}/500</Text>
              </View>
              {wideWeb ? (
                <View style={styles.quickChipsRow} testID="proposal-quick-chips">
                  {quickSuggestionChips}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  {...standardHorizontalScrollProps}
                  testID="proposal-quick-chips"
                  style={styles.quickChipsScroll}
                  contentContainerStyle={styles.quickChipsScrollContent}
                >
                  {quickSuggestionChips}
                </ScrollView>
              )}
              <View
                style={[
                  styles.messageInputWrap,
                  isIos && (iosGlass ? styles.iosMessageInputGlassWrap : styles.iosMessageInputOpaqueWrap),
                  isIos && messageFocused && styles.iosMessageInputFocusedWrap,
                ]}
              >
                {iosGlass ? <IosGlassBackdrop isInteractive style={styles.iosGlassInputShape} /> : null}
                <TextInput
                  value={message}
                  onChangeText={(text) => setMessage(text.slice(0, 500))}
                  onFocus={() => {
                    setMessageFocused(true);
                    if (Platform.OS !== "web") {
                      setTimeout(() => {
                        scrollRef.current?.scrollTo({ y: 112, animated: true });
                      }, 120);
                    }
                  }}
                  onBlur={() => setMessageFocused(false)}
                  placeholder="Ex.: Olá! Tenho interesse, podemos combinar no IFPI ou na Praça da Bandeira?"
                  placeholderTextColor={colors.m3.onSurfaceVariant}
                  multiline
                  numberOfLines={3}
                  maxLength={500}
                  style={[
                    styles.messageInput,
                    isIos && styles.iosMessageInputTransparent,
                    !isIos && messageFocused && styles.messageInputFocused,
                  ]}
                  accessibilityLabel="Mensagem inicial da proposta"
                />
              </View>
            </View>

            {/* Se for troca, oferecer um livro em contrapartida */}
            {isTrade ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Oferecer um livro seu em troca (opcional)</Text>
                <Text style={styles.sectionHint}>
                  Escolha um dos seus livros disponíveis para propor uma troca direta.
                </Text>

                {loadingBooks ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator color={colors.action} />
                    <Text style={styles.loadingText}>Carregando seus livros…</Text>
                  </View>
                ) : availableUserBooks.length === 0 ? (
                  <View
                    style={[
                      styles.emptyBooksBox,
                      isIos && (iosGlass ? styles.iosGlassSurfaceSmall : styles.iosOpaqueSurfaceSmall),
                    ]}
                  >
                    {iosGlass ? <IosGlassBackdrop style={styles.iosGlassSmallShape} /> : null}
                    <Text style={styles.emptyBooksText}>
                      Você não tem livros disponíveis cadastrados para oferecer agora. A proposta pode ser enviada sem contrapartida.
                    </Text>
                  </View>
                ) : (
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Escolher livro para oferecer em troca"
                    style={styles.booksList}
                  >
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selectedBookId === null }}
                      accessibilityLabel="Nenhum livro de troca"
                      onPress={() => {
                        if (isIos) triggerHaptic("selection");
                        setSelectedBookId(null);
                      }}
                      style={withPress([
                        styles.bookOption,
                        isIos && (iosGlass ? styles.iosGlassSurfaceSmall : styles.iosOpaqueSurfaceSmall),
                        selectedBookId === null && styles.bookOptionSelected,
                        iosGlass && selectedBookId === null && styles.iosGlassOptionSelected,
                      ])}
                    >
                      {iosGlass ? (
                        <IosGlassBackdrop
                          isInteractive
                          tintColor={selectedBookId === null ? colors.nature.sprout : undefined}
                          style={styles.iosGlassSmallShape}
                        />
                      ) : null}
                      <View style={[styles.radioCircle, selectedBookId === null && styles.radioCircleSelected]}>
                        {selectedBookId === null ? <View style={styles.radioDot} /> : null}
                      </View>
                      <Text style={styles.bookOptionTitle}>Nenhum livro específico (combinar no chat)</Text>
                    </Pressable>

                    {availableUserBooks.map((userBook) => {
                      const isSelected = selectedBookId === userBook.id;
                      return (
                        <Pressable
                          key={userBook.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: isSelected }}
                          accessibilityLabel={`Oferecer ${userBook.title}`}
                          onPress={() => {
                            if (isIos) triggerHaptic("selection");
                            setSelectedBookId(userBook.id);
                          }}
                          style={withPress([
                            styles.bookOption,
                            isIos && (iosGlass ? styles.iosGlassSurfaceSmall : styles.iosOpaqueSurfaceSmall),
                            isSelected && styles.bookOptionSelected,
                            iosGlass && isSelected && styles.iosGlassOptionSelected,
                          ])}
                        >
                          {iosGlass ? (
                            <IosGlassBackdrop
                              isInteractive
                              tintColor={isSelected ? colors.nature.sprout : undefined}
                              style={styles.iosGlassSmallShape}
                            />
                          ) : null}
                          <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                            {isSelected ? <View style={styles.radioDot} /> : null}
                          </View>
                          <BookCover
                            id={userBook.id}
                            title={userBook.title}
                            photoUrl={userBook.photoUrl}
                            variant="list"
                          />
                          <View style={styles.bookOptionText}>
                            <Text style={styles.bookOptionTitle} numberOfLines={1}>
                              {userBook.title}
                            </Text>
                            <Text style={styles.bookOptionAuthor} numberOfLines={1}>
                              {userBook.author}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            {error ? <InlineErrorCard message={error} /> : null}
          </ScrollView>

          {/* Botões de Ação */}
          <View style={styles.actions}>
            <FilledButton
              label={isTrade ? "Enviar proposta de troca" : "Confirmar interesse"}
              disabled={submitDisabled}
              loading={submitting}
              loadingLabel="Enviando proposta…"
              onPress={() => void handleSubmit()}
            />
            {wideWeb || !isKeyboardVisible ? (
              <View style={styles.cancelActionWrap}>
                <TextButton
                  label="Cancelar"
                  disabled={submitting}
                  onPress={onClose}
                />
              </View>
            ) : null}
          </View>
        </ModalGlassSurface>
      </Animated.View>
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    scrim: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.45)",
      justifyContent: "flex-end",
    },
    scrimWide: {
      justifyContent: "center",
      alignItems: "center",
      padding: tokens.spacing[24],
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: tokens.radius.xxl,
      borderTopRightRadius: tokens.radius.xxl,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      maxHeight: "94%",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.15,
      shadowRadius: 10,
      elevation: 8,
    },
    iosSheetOverflow: {
      overflow: "hidden",
    },
    iosGlassFull: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.full,
      overflow: "hidden",
    },
    iosGlassCircle: {
      backgroundColor: "transparent",
      overflow: "hidden",
    },
    iosCloseOpaque: {
      backgroundColor: colors.m3.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    sheetWide: {
      width: "100%",
      maxWidth: 540,
      borderRadius: tokens.radius.xxl,
    },
    dragHandle: {
      width: 36,
      height: Platform.OS === "ios" ? 5 : 4,
      borderRadius: tokens.radius.full,
      backgroundColor: Platform.OS === "ios" ? tokens.ios.separator : colors.m3.outlineVariant,
      alignSelf: "center",
      marginTop: tokens.spacing[8],
      marginBottom: tokens.spacing[4],
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: tokens.spacing[16],
      paddingVertical: tokens.spacing[10],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: Platform.OS === "ios" ? tokens.ios.separator : colors.m3.outlineVariant,
    },
    headerTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
    },
    iconBox: {
      width: 32,
      height: 32,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.nature.sprout,
      alignItems: "center",
      justifyContent: "center",
    },
    title: {
      ...tokens.typography.titleMedium,
      color: colors.m3.onSurface,
      fontWeight: tokens.fontWeight.bold,
    },
    closeButton: {
      minWidth: Platform.OS === "ios" ? 44 : tokens.accessibility.touchTarget,
      minHeight: Platform.OS === "ios" ? 44 : tokens.accessibility.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: tokens.radius.full,
    },
    content: {
      flexShrink: 1,
      paddingHorizontal: tokens.spacing[16],
    },
    keyboardAccessory: {
      flexDirection: "row",
      justifyContent: "flex-end",
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[4],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.m3.outlineVariant,
    },
    contentContainer: {
      paddingVertical: tokens.spacing[12],
      gap: tokens.spacing[12],
    },
    targetBookCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.card,
      backgroundColor: colors.m3.surfaceContainerLow,
    },
    iosGlassSurfaceCard: {
      backgroundColor: "transparent",
      borderCurve: "continuous",
      overflow: "hidden",
    },
    iosOpaqueSurfaceCard: {
      backgroundColor: colors.m3.surfaceContainerLow,
      borderCurve: "continuous",
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
    },
    iosGlassCardShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.card,
      overflow: "hidden",
    },
    iosGlassSurfaceSmall: {
      backgroundColor: "transparent",
      borderColor: "transparent",
      borderCurve: "continuous",
      overflow: "hidden",
    },
    iosOpaqueSurfaceSmall: {
      backgroundColor: colors.m3.surfaceContainerLow,
      borderColor: colors.m3.outlineVariant,
      borderCurve: "continuous",
    },
    iosGlassSmallShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.cardSmall,
      overflow: "hidden",
    },
    iosGlassOptionSelected: {
      backgroundColor: "transparent",
      borderColor: colors.action,
    },
    targetBookInfo: {
      flex: 1,
      gap: tokens.spacing[4],
    },
    targetBookTitle: {
      ...tokens.typography.bodyLarge,
      fontWeight: tokens.fontWeight.semiBold,
      color: colors.m3.onSurface,
    },
    targetBookAuthor: {
      ...tokens.typography.bodyMedium,
      color: colors.m3.onSurfaceVariant,
    },
    tagWrapper: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      marginTop: tokens.spacing[2],
    },
    targetBookPrice: {
      ...tokens.typography.labelLarge,
      fontWeight: tokens.fontWeight.bold,
      color: colors.nature.foliageDeep,
      fontVariant: ["tabular-nums"],
    },
    section: {
      gap: tokens.spacing[8],
    },
    sectionHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    sectionLabel: {
      ...tokens.typography.labelMedium,
      fontWeight: tokens.fontWeight.semiBold,
      color: colors.m3.onSurface,
    },
    sectionHint: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
    },
    charCounter: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
    },
    quickChipsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[6],
    },
    quickChipsScroll: {
      marginHorizontal: -tokens.spacing[16],
    },
    quickChipsScrollContent: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingHorizontal: tokens.spacing[16],
      paddingVertical: tokens.spacing[2],
    },
    quickChip: {
      minHeight: Platform.OS === "ios" ? 38 : 40,
      justifyContent: "center",
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[6],
      borderRadius: tokens.radius.full,
      ...(Platform.OS === "ios" ? { borderCurve: "continuous" as const } : {}),
      backgroundColor: colors.m3.surfaceContainerLow,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
    },
    iosQuickChipGlass: {
      backgroundColor: "transparent",
      borderColor: "transparent",
      overflow: "hidden",
    },
    iosQuickChipOpaque: {
      backgroundColor: colors.m3.surfaceContainerLow,
      borderColor: colors.m3.outlineVariant,
    },
    quickChipSelected: {
      backgroundColor: colors.m3.secondaryContainer,
      borderColor: colors.action,
    },
    iosQuickChipSelected: {
      backgroundColor: "transparent",
      borderColor: colors.m3.focusRing,
    },
    iosQuickChipOpaqueSelected: {
      backgroundColor: colors.m3.primaryContainer,
      borderColor: colors.m3.focusRing,
    },
    quickChipText: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
    },
    quickChipTextSelected: {
      color: colors.m3.onSecondaryContainer,
      fontWeight: tokens.fontWeight.semiBold,
    },
    iosQuickChipTextSelected: {
      color: colors.action,
    },
    messageInputWrap: {},
    iosMessageInputGlassWrap: {
      borderRadius: tokens.radius.medium,
      borderCurve: "continuous",
      borderWidth: 1,
      borderColor: tokens.ios.separator,
      overflow: "hidden",
      backgroundColor: "transparent",
    },
    iosMessageInputOpaqueWrap: {
      borderRadius: tokens.radius.medium,
      borderCurve: "continuous",
      borderWidth: 1,
      borderColor: tokens.ios.separator,
      backgroundColor: tokens.ios.cell,
    },
    iosMessageInputFocusedWrap: {
      borderColor: colors.m3.focusRing,
      borderWidth: 1.5,
    },
    iosGlassInputShape: {
      ...StyleSheet.absoluteFill,
      borderRadius: tokens.radius.medium,
      overflow: "hidden",
    },
    messageInput: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.m3.outline,
      borderRadius: tokens.radius.medium,
      paddingHorizontal: tokens.spacing[12],
      paddingVertical: tokens.spacing[10],
      color: colors.m3.onSurface,
      ...tokens.typography.bodyLarge,
      fontSize: 16,
      lineHeight: 22,
      minHeight: 72,
      textAlignVertical: "top",
      ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as never) : {}),
    },
    iosMessageInputTransparent: {
      backgroundColor: "transparent",
      borderWidth: 0,
    },
    messageInputFocused: {
      borderColor: colors.action,
      borderWidth: 1.5,
    },
    loadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingVertical: tokens.spacing[12],
    },
    loadingText: {
      ...tokens.typography.bodyMedium,
      color: colors.m3.onSurfaceVariant,
    },
    emptyBooksBox: {
      padding: tokens.spacing[12],
      borderRadius: tokens.radius.cardSmall,
      backgroundColor: colors.m3.surfaceContainerLow,
    },
    emptyBooksText: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
    },
    booksList: {
      gap: tokens.spacing[8],
    },
    bookOption: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: tokens.accessibility.touchTarget,
      gap: tokens.spacing[10],
      padding: tokens.spacing[10],
      borderRadius: tokens.radius.cardSmall,
      borderWidth: 1,
      borderColor: colors.m3.outlineVariant,
      backgroundColor: colors.background,
    },
    bookOptionSelected: {
      borderColor: colors.action,
      backgroundColor: `${colors.nature.sprout}40`,
    },
    radioCircle: {
      width: 20,
      height: 20,
      borderRadius: tokens.radius.full,
      borderWidth: 2,
      borderColor: colors.m3.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    radioCircleSelected: {
      borderColor: colors.action,
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.action,
    },
    bookOptionText: {
      flex: 1,
      gap: 2,
    },
    bookOptionTitle: {
      ...tokens.typography.bodyMedium,
      fontWeight: tokens.fontWeight.medium,
      color: colors.m3.onSurface,
    },
    bookOptionAuthor: {
      ...tokens.typography.labelSmall,
      color: colors.m3.onSurfaceVariant,
    },
    errorBox: {
      padding: tokens.spacing[12],
      backgroundColor: colors.errorContainer,
      borderRadius: tokens.radius.cardSmall,
    },
    errorText: {
      ...tokens.typography.labelSmall,
      color: colors.error,
    },
    actions: {
      paddingHorizontal: tokens.spacing[16],
      paddingTop: tokens.spacing[12],
      gap: tokens.spacing[4],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: Platform.OS === "ios" ? tokens.ios.separator : colors.m3.outlineVariant,
    },
    cancelActionWrap: {
      alignItems: "center",
    },
  });
}
