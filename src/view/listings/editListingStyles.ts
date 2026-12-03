import { Platform, StyleSheet } from "react-native";
import { fontFamily, tokens, type ColorPalette } from "@/view/tokens";
import { WEB_GUTTER, WEB_MAX_WIDTH } from "@/view/webLayout";

export const EDIT_WIDE_MAX_WIDTH = WEB_MAX_WIDTH;

export function createEditListingStyles(colors: ColorPalette) {
  return StyleSheet.create({
    page: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      paddingBottom: tokens.spacing[48],
    },
    content: {
      width: "100%",
      maxWidth: 520,
      alignSelf: "center",
      paddingHorizontal: tokens.spacing[16],
      paddingTop: tokens.spacing[12],
      paddingBottom: tokens.spacing[24],
      gap: tokens.spacing[14],
    },
    contentWide: {
      maxWidth: EDIT_WIDE_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: WEB_GUTTER,
      paddingTop: tokens.spacing[20],
      gap: tokens.spacing[16],
    },
    wideIntro: {
      gap: tokens.spacing[4],
    },
    breadcrumb: {
      marginBottom: tokens.spacing[2],
    },
    columns: {
      gap: tokens.spacing[14],
    },
    columnsWide: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: tokens.spacing[24],
    },
    column: {
      gap: tokens.spacing[14],
    },
    wideLeftColumn: {
      flex: 1.08,
      minWidth: 0,
      gap: tokens.spacing[16],
    },
    wideRightColumn: {
      flex: 0.92,
      minWidth: 0,
      gap: tokens.spacing[16],
    },
    wideTextFieldsRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: tokens.spacing[12],
    },
    wideTextFieldHalf: {
      flex: 1,
      minWidth: 0,
    },
    sectionCard: {
      backgroundColor: colors.m3.surfaceContainerLow,
      borderRadius: tokens.radius.card,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      padding: tokens.spacing[16],
      gap: tokens.spacing[14],
    },
    sectionHeader: {
      gap: tokens.spacing[2],
    },
    sectionTitle: {
      ...tokens.typography.titleMedium,
      fontFamily: fontFamily.semiBold,
      color: colors.text,
    },
    sectionHint: {
      ...tokens.typography.footnote,
      color: colors.secondaryText,
    },
    fieldHeaderRow: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: tokens.spacing[8],
    },
    fieldHint: {
      ...tokens.typography.labelMedium,
      color: colors.secondaryText,
    },
    boxVolumesField: {
      marginTop: tokens.spacing[8],
      paddingLeft: tokens.spacing[24],
    },
    descriptionFooterRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: tokens.spacing[8],
      paddingHorizontal: tokens.spacing[4],
      marginTop: -tokens.spacing[6],
    },
    descriptionCounterError: {
      color: colors.error,
    },
    cityInfoRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      paddingTop: tokens.spacing[4],
    },
    cityInfoText: {
      ...tokens.typography.footnote,
      color: colors.secondaryText,
    },
    actionBar: {
      width: "100%",
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.book.paperEdge,
      shadowColor: colors.m3.shadow,
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 4,
    },
    iosActionBarGlass: {
      backgroundColor: "transparent",
      borderTopColor: tokens.glass.stroke,
      overflow: "hidden",
    },
    iosActionBarOpaque: {
      backgroundColor: colors.m3.surfaceContainer,
    },
    actionBarInner: {
      width: "100%",
      maxWidth: 520,
      alignSelf: "center",
      paddingHorizontal: tokens.spacing[16],
      paddingTop: tokens.spacing[12],
      paddingBottom: tokens.spacing[12],
      gap: tokens.spacing[8],
    },
    actionBarRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[10],
    },
    actionBarCancel: {
      flexShrink: 0,
    },
    actionBarPrimary: {
      flex: 1,
    },
    statusContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: tokens.spacing[24],
      gap: tokens.spacing[16],
    },
    statusText: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
      textAlign: "center",
    },
    backButtonContainer: {
      marginTop: tokens.spacing[16],
      width: "100%",
      maxWidth: 240,
    },
    subtitle: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
    },
    sectionLabel: {
      ...tokens.typography.labelLarge,
      fontFamily: fontFamily.semiBold,
      color: colors.text,
    },
    photoGrid: {
      flexDirection: "row",
      gap: tokens.spacing[12],
    },
    photoGridWide: {
      flexDirection: "row",
      alignItems: "stretch",
      gap: tokens.spacing[12],
    },
    coverSlot: {
      flex: 2,
      aspectRatio: undefined,
      minWidth: 0,
    },
    coverSlotWide: {
      flex: 1.2,
      aspectRatio: undefined,
      height: 176,
      minWidth: 0,
    },
    sideSlots: {
      flex: 1,
      gap: tokens.spacing[12],
    },
    sideSlotsWide: {
      flex: 2,
      flexDirection: "row",
      gap: tokens.spacing[12],
      minWidth: 0,
    },
    sideSlot: {
      minWidth: 0,
    },
    sideSlotWide: {
      flex: 1,
      aspectRatio: undefined,
      height: 176,
      minWidth: 0,
    },
    uploadingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[12],
    },
    photoErrorBlock: {
      gap: tokens.spacing[8],
    },
    photoUrlBlock: {
      gap: tokens.spacing[4],
      marginTop: tokens.spacing[4],
    },
    photoLinkToggleRow: {
      alignItems: "flex-start",
    },
    photoHelperText: {
      ...tokens.typography.labelMedium,
      color: colors.secondaryText,
    },
    field: {
      gap: tokens.spacing[8],
    },
    categoryRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[6],
    },
    modalityRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: tokens.spacing[8],
    },
    errorText: {
      ...tokens.typography.bodyMedium,
      color: colors.error,
    },
    successText: {
      ...tokens.typography.bodyMedium,
      color: colors.success,
      fontWeight: tokens.fontWeight.semiBold,
    },
    wideActionsCard: {
      gap: tokens.spacing[12],
    },
    wideActionsRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      flexWrap: "wrap",
      gap: tokens.spacing[12],
    },
    wideCancelButton: {
      minWidth: 132,
      ...(Platform.OS === "web" ? ({ cursor: "pointer" } as never) : {}),
    },
    widePrimaryButton: {
      minWidth: 210,
      ...(Platform.OS === "web" ? ({ cursor: "pointer" } as never) : {}),
    },
  });
}
