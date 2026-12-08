import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ModalGlassSurface } from "@/view/components/ModalGlassSurface";
import { AppIcon } from "@/view/components/AppIcon";
import { FilledButton } from "@/view/components/FilledButton";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { iosNeutralCardStyle } from "@/view/components/IosCardSurface";
import { OutlinedButton } from "@/view/components/OutlinedButton";
import { TextField } from "@/view/components/TextField";
import { triggerHaptic } from "@/view/haptics";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { useFormErrorAnnouncer } from "@/view/useFormErrorAnnouncer";

import { withPress } from "@/view/pressFeedback";
export type NegotiationRatingModalProps = {
  visible: boolean;
  counterpartName: string;
  selectedScore: number;
  comment?: string;
  onChangeComment?: (comment: string) => void;
  onSelectScore: (score: number) => void;
  onSubmit: () => Promise<boolean>;
  onClose: () => void;
  isSubmitting: boolean;
  submitError: string | null;
  isSuccess: boolean;
};

const SCORES = [1, 2, 3, 4, 5] as const;

const ratingModalStylesCache = new WeakMap<ColorPalette, ReturnType<typeof createStyles>>();
function getRatingModalStyles(colors: ColorPalette) {
  let cached = ratingModalStylesCache.get(colors);
  if (!cached) {
    cached = createStyles(colors);
    ratingModalStylesCache.set(colors, cached);
  }
  return cached;
}

/**
 * Modal para avaliar a negociação presencial (Spec 063 / ADR 0046).
 * Telas Figma 06.21 (Avaliar negociação) e 06.22 (Avaliação enviada).
 */
export function NegotiationRatingModal(props: NegotiationRatingModalProps) {
  if (!props.visible) return null;
  return <NegotiationRatingModalContent {...props} />;
}

function NegotiationRatingModalContent({
  visible,
  counterpartName,
  selectedScore,
  comment = "",
  onChangeComment,
  onSelectScore,
  onSubmit,
  onClose,
  isSubmitting,
  submitError,
  isSuccess,
}: NegotiationRatingModalProps) {
  const { colors } = useTheme();
  const styles = getRatingModalStyles(colors);
  const isIos = Platform.OS === "ios";
  const submitErrorRef = useFormErrorAnnouncer(submitError);

  const handleClose = () => {
    if (isSubmitting) return;
    if (isIos) triggerHaptic("light");
    onClose();
  };

  const handleSubmit = async () => {
    if (isIos) triggerHaptic("light");
    const ok = await onSubmit();
    if (ok && isIos) triggerHaptic("success");
  };

  return (
    <Modal
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      accessibilityViewIsModal={visible}
      animationType="fade"
      transparent
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar avaliação ao tocar fora"
          style={StyleSheet.absoluteFill}
          disabled={isSubmitting}
          onPress={handleClose}
        />
        <ModalGlassSurface
          radius={isIos ? tokens.radius.xl : tokens.radius.large}
          style={[styles.card, isIos && styles.cardIos]}
          accessibilityViewIsModal
        >
          {isSuccess ? (
            <View style={styles.successContent}>
              <View style={styles.successIconBox}>
                <AppIcon name="check" size={32} color={colors.badge.sale.text} />
              </View>
              <Text accessibilityRole="header" style={styles.title}>
                Avaliação enviada!
              </Text>
              <Text style={styles.body}>
                Sua nota ajuda a construir uma comunidade leitora de confiança e respeito em Piripiri.
              </Text>
              <View style={styles.starRowStatic}>
                {SCORES.map((score) => (
                  <Text
                    key={score}
                    style={[
                      styles.starStatic,
                      score <= selectedScore ? styles.starFilled : styles.starEmpty,
                    ]}
                  >
                    ★
                  </Text>
                ))}
              </View>
              <View style={styles.buttonContainer}>
                <FilledButton
                  label="Concluir"
                  accessibilityLabel="Fechar diálogo de avaliação"
                  onPress={handleClose}
                />
              </View>
            </View>
          ) : (
            <View style={styles.formContent}>
              <Text accessibilityRole="header" style={styles.title}>
                Avaliar negociação
              </Text>
              <Text style={styles.subtitle}>
                Como foi a sua experiência com{" "}
                <Text style={styles.counterpartBold}>{counterpartName}</Text> no encontro em Piripiri?
              </Text>

              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Selecione a nota de 1 a 5 estrelas"
                style={styles.starRow}
              >
                {SCORES.map((score) => {
                  const isFilled = score <= selectedScore;
                  return (
                    <Pressable
                      key={score}
                      testID={`star-radio-${score}`}
                      accessibilityRole="radio"
                      accessibilityLabel={`${score} ${score === 1 ? "estrela" : "estrelas"}`}
                      accessibilityState={{ checked: score === selectedScore }}
                      onPress={() => {
                        if (Platform.OS === "ios") triggerHaptic("selection");
                        onSelectScore(score);
                      }}
                      disabled={isSubmitting}
                      style={withPress(styles.starButton)}
                    >
                      <Text style={[styles.starIcon, isFilled ? styles.starFilled : styles.starEmpty]}>
                        ★
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.scoreLegend}>
                {selectedScore === 5
                  ? "Excelente · Encontro pontual e exemplar"
                  : selectedScore === 4
                  ? "Muito bom · Negociação tranquila"
                  : selectedScore === 3
                  ? "Bom · Encontro realizado"
                  : selectedScore === 2
                  ? "Regular · Houve contratempos"
                  : "Ruim · Experiência insatisfatória"}
              </Text>

              <TextField
                label="Comentário sobre a negociação (opcional)"
                value={comment}
                onChangeText={onChangeComment ?? (() => {})}
                multiline
                maxLength={1000}
                editable={!isSubmitting}
              />

              {submitError ? (
                <InlineErrorCard
                  message={submitError}
                  textRef={submitErrorRef}
                  style={styles.errorCard}
                />
              ) : null}

              <View style={[styles.actionRow, isIos && styles.actionRowIos]}>
                <View style={isIos ? styles.actionSlotIos : styles.actionSlot}>
                  <FilledButton
                    label={isSubmitting ? "Enviando…" : "Enviar avaliação"}
                    accessibilityLabel="Confirmar e enviar avaliação"
                    loading={isSubmitting}
                    onPress={() => void handleSubmit()}
                  />
                </View>
                <View style={isIos ? styles.actionSlotIos : styles.actionSlot}>
                  <OutlinedButton
                    label="Agora não"
                    accessibilityLabel="Fechar diálogo sem avaliar agora"
                    disabled={isSubmitting}
                    onPress={handleClose}
                  />
                </View>
              </View>
            </View>
          )}
        </ModalGlassSurface>
      </View>
    </Modal>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.m3.scrim,
      justifyContent: "center",
      alignItems: "center",
      padding: tokens.spacing[20],
    },
    card: {
      width: "100%",
      maxWidth: 440,
      backgroundColor: colors.surface,
      borderRadius: tokens.radius.large,
      padding: tokens.spacing[24],
      borderWidth: 1,
      borderColor: colors.border,
      ...iosNeutralCardStyle(colors),
      gap: tokens.spacing[16],
    },
    cardIos: {
      borderRadius: tokens.radius.xl,
      borderCurve: "continuous",
      overflow: "hidden",
    },
    formContent: {
      gap: tokens.spacing[16],
      alignItems: "center",
    },
    successContent: {
      gap: tokens.spacing[16],
      alignItems: "center",
    },
    successIconBox: {
      width: 56,
      height: 56,
      borderRadius: tokens.radius.full,
      backgroundColor: colors.badge.sale.background,
      alignItems: "center",
      justifyContent: "center",
    },
    title: {
      ...tokens.typography.titleLarge,
      color: colors.text,
      textAlign: "center",
    },
    subtitle: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
      textAlign: "center",
      lineHeight: tokens.lineHeight[22],
    },
    counterpartBold: {
      fontWeight: tokens.fontWeight.bold,
      color: colors.text,
    },
    starRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: tokens.spacing[8],
      paddingVertical: tokens.spacing[8],
    },
    starRowStatic: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: tokens.spacing[6],
      paddingVertical: tokens.spacing[4],
    },
    starButton: {
      minWidth: tokens.accessibility.touchTarget,
      minHeight: tokens.accessibility.touchTarget,
      justifyContent: "center",
      alignItems: "center",
    },
    starIcon: {
      ...tokens.typography.ratingStarInteractive,
    },
    starStatic: {
      ...tokens.typography.ratingStarStatic,
    },
    starFilled: {
      color: colors.highlight,
    },
    starEmpty: {
      color: colors.border,
    },
    scoreLegend: {
      ...tokens.typography.labelSmall,
      color: colors.action,
      fontWeight: tokens.fontWeight.semiBold,
      textAlign: "center",
    },
    body: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
      textAlign: "center",
      lineHeight: tokens.lineHeight[22],
    },
    errorCard: {
      width: "100%",
    },
    actionRow: {
      flexDirection: "row-reverse",
      justifyContent: "space-between",
      width: "100%",
      gap: tokens.spacing[12],
      marginTop: tokens.spacing[8],
    },
    actionRowIos: {
      flexDirection: "column",
      gap: tokens.spacing[10],
    },
    actionSlot: {
      flex: 1,
    },
    actionSlotIos: {
      width: "100%",
    },
    buttonContainer: {
      width: "100%",
      marginTop: tokens.spacing[8],
    },
  });
}
