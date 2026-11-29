import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/view/components/AppIcon";
import { useTheme } from "@/view/theme/ThemeProvider";
import { type ColorPalette, tokens } from "@/view/tokens";

export type NegotiationStep = {
  label: string;
  done: boolean;
};

type Props = {
  steps: NegotiationStep[];
  currentStep: number;
};

/** Indicador horizontal de etapas da negociação (aceita → encontro → concluída). */
export function NegotiationStepper({ steps, currentStep }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const completedCount = steps.filter((item) => item.done).length;
  const activeLabel = steps.find((item) => !item.done)?.label ?? "Tudo concluído";

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Andamento: ${completedCount} de ${steps.length} etapas. ${activeLabel}`}
      style={styles.progressRow}
      testID="request-progress-stepper"
    >
      {steps.map((item, index) => {
        const current = index === currentStep;
        const leftDone = index > 0 && steps[index - 1].done;
        const rightDone = item.done;
        return (
          <View
            key={item.label}
            accessibilityLabel={current ? `Etapa atual: ${item.label}` : undefined}
            style={styles.progressItem}
          >
            <View style={styles.progressTrackRow}>
              <View
                style={[
                  styles.progressTrackLine,
                  index === 0 && styles.progressTrackHidden,
                  leftDone && styles.progressTrackDone,
                ]}
              />
              <View
                style={[
                  styles.progressDot,
                  item.done && styles.progressDotDone,
                  current && styles.progressDotCurrent,
                ]}
              >
                {item.done ? (
                  <AppIcon name="check" size={15} color={colors.surface} />
                ) : (
                  <Text style={[styles.progressNumber, current && styles.progressNumberCurrent]}>
                    {index + 1}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.progressTrackLine,
                  index === steps.length - 1 && styles.progressTrackHidden,
                  rightDone && styles.progressTrackDone,
                ]}
              />
            </View>
            <Text
              style={[
                styles.progressLabel,
                item.done && styles.progressLabelDone,
                current && styles.progressLabelCurrent,
              ]}
            >
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    progressRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colors.m3.surfaceContainerLow,
      borderRadius: tokens.radius.card,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      paddingVertical: tokens.spacing[16],
      paddingHorizontal: tokens.spacing[4],
    },
    progressItem: { flex: 1, alignItems: "center", gap: tokens.spacing[8] },
    progressTrackRow: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
    },
    progressTrackLine: {
      flex: 1,
      height: 2,
      backgroundColor: colors.m3.outlineVariant,
    },
    progressTrackDone: { backgroundColor: colors.action },
    progressTrackHidden: { opacity: 0 },
    progressDot: {
      width: 28,
      height: 28,
      borderRadius: tokens.radius.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.m3.outlineVariant,
    },
    progressDotDone: { backgroundColor: colors.action, borderColor: colors.action },
    progressNumber: { ...tokens.typography.labelMedium, color: colors.m3.onSurfaceVariant },
    progressLabel: {
      ...tokens.typography.labelMedium,
      color: colors.m3.onSurfaceVariant,
      textAlign: "center",
    },
    progressLabelDone: { color: colors.text, fontWeight: tokens.fontWeight.semiBold },
    progressDotCurrent: {
      backgroundColor: colors.m3.primaryContainer,
      borderColor: colors.action,
      borderWidth: 2,
    },
    progressNumberCurrent: { color: colors.actionDeep, fontWeight: tokens.fontWeight.bold },
    progressLabelCurrent: { color: colors.actionDeep, fontWeight: tokens.fontWeight.bold },
  });
}
