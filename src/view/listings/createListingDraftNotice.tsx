import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/view/components/AppIcon";
import { Snackbar } from "@/view/components/Snackbar";
import { TextButton } from "@/view/components/TextButton";
import { useTheme } from "@/view/theme/ThemeProvider";
import { tokens } from "@/view/tokens";

type CreateListingDraftNoticeProps = {
  hasDraft: boolean;
  onDiscard: () => void;
  onUndo?: () => void;
};

export function CreateListingDraftNotice({ hasDraft, onDiscard, onUndo }: CreateListingDraftNoticeProps) {
  const { colors } = useTheme();
  if (!hasDraft) {
    return onUndo ? (
      <Snackbar visible message="Rascunho descartado" actionLabel="Desfazer" onAction={onUndo} duration={0} />
    ) : null;
  }
  return (
    <View style={[styles.banner, { backgroundColor: colors.nature.sprout, borderColor: `${colors.nature.foliage}30` }]}>
      <View style={styles.summary}>
        <AppIcon name="checkCircle" size={16} color={colors.nature.foliageDeep} />
        <Text style={[styles.label, { color: colors.nature.foliageDeep }]}>Rascunho salvo neste aparelho</Text>
      </View>
      <TextButton label="Descartar rascunho" onPress={onDiscard} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: tokens.spacing[12],
    paddingVertical: tokens.spacing[4],
    borderRadius: tokens.radius.medium,
    borderWidth: 1,
    gap: tokens.spacing[8],
  },
  summary: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[6], flexGrow: 1, flexShrink: 1 },
  label: { ...tokens.typography.labelSmall, fontWeight: tokens.fontWeight.medium, flexShrink: 1 },
});
