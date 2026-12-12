import { useMemo, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import type { ImageCropRect, ImageSource } from "@/model/services/iImagePickerService";
import type { PendingListingCrop } from "@/viewmodel/useListingPhotoViewModel";
import { tokens, type ColorPalette } from "@/view/tokens";
import { useTheme } from "@/view/theme/ThemeProvider";
import { useIsWideWeb } from "@/view/useIsWideWeb";
import { AddPhotoCard } from "@/view/components/AddPhotoCard";
import { ImageCropModal } from "@/view/components/ImageCropModal";
import { PhotoSourceSheet } from "@/view/components/PhotoSourceSheet";
import { PermissionPromptDialog } from "@/view/components/PermissionPromptDialog";
import { TextButton } from "@/view/components/TextButton";
import { TextField } from "@/view/components/TextField";
import { AppIcon } from "@/view/components/AppIcon";
import { InlineErrorCard } from "@/view/components/InlineErrorCard";
import { IosCardSurface } from "@/view/components/IosCardSurface";
import { OpenAppSettingsButton } from "@/view/components/OpenAppSettingsButton";
import { hasPhotoPermission } from "@/view/listings/photoPermission";

export type CreateListingStep2Props = {
  photoUrl: string;
  photos: readonly string[];
  loading: boolean;
  error: string | null;
  errorRef?: React.Ref<any>;
  onSetPhotoUrl: (url: string) => void;
  onRemovePhoto: (index: number) => void;
  /** Foto nova pela câmera ou galeria (Spec 092); `cover` é a capa, `extra` as demais. */
  onChoosePhoto?: (slot: "cover" | "extra", source: ImageSource, slotIndex?: number) => void;
  uploading?: boolean;
  photoError?: string | null;
  photoPermissionDenied?: boolean;
  pendingCrop?: PendingListingCrop | null;
  onConfirmCrop?: (crop: ImageCropRect) => void;
  onCancelCrop?: () => void;
};

export function CreateListingStep2({
  photoUrl,
  photos,
  loading,
  error,
  errorRef,
  onSetPhotoUrl,
  onRemovePhoto,
  onChoosePhoto,
  uploading = false,
  photoError,
  photoPermissionDenied,
  pendingCrop,
  onConfirmCrop,
  onCancelCrop,
}: CreateListingStep2Props) {
  const [sheetSlot, setSheetSlot] = useState<{ slot: "cover" | "extra"; index?: number } | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{
    slot: "cover" | "extra";
    index?: number;
    source: ImageSource;
  } | null>(null);
  const [showLinkField, setShowLinkField] = useState(false);
  const { colors } = useTheme();
  const wideWeb = useIsWideWeb();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const bookSide = sheetSlot?.slot === "cover" ? "cover"
    : sheetSlot?.index === 0 ? "spine"
    : sheetSlot?.index === 1 ? "back"
    : undefined;
  const photoTitle = bookSide === "spine" ? "Foto da lombada"
    : bookSide === "back" ? "Foto do verso"
    : "Foto da capa";

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Mostre seu livro.</Text>
      <Text style={styles.subtitle}>
        As fotos são opcionais. Uma foto nítida ajuda a conhecer o estado do exemplar. Você pode adicionar capa, lombada e verso.
      </Text>

      {/* `04.04`: capa em destaque à esquerda, lombada e verso empilhados à direita. */}
      <View style={wideWeb ? styles.webPhotoGrid : styles.photoGrid}>
        <AddPhotoCard
          label="Foto da capa"
          photoUrl={photoUrl}
          onPress={() => setSheetSlot({ slot: "cover" })}
          onRemovePhoto={() => onSetPhotoUrl("")}
          style={wideWeb ? styles.webCoverSlot : styles.coverSlot}
        />
        <View testID="step2-side-slots" style={wideWeb ? styles.webSideSlots : styles.sideSlots}>
          <AddPhotoCard
            label="Lombada"
            photoUrl={photos[0] || undefined}
            onPress={() => setSheetSlot({ slot: "extra", index: 0 })}
            onRemovePhoto={() => onRemovePhoto(0)}
            style={wideWeb ? styles.webSideSlot : styles.sideSlot}
          />
          <AddPhotoCard
            label="Verso"
            photoUrl={photos[1] || undefined}
            onPress={() => setSheetSlot({ slot: "extra", index: 1 })}
            onRemovePhoto={() => onRemovePhoto(1)}
            style={wideWeb ? styles.webSideSlot : styles.sideSlot}
          />
        </View>
      </View>

      {uploading ? (
        <View accessibilityLiveRegion="polite" style={styles.uploadingRow}>
          <ActivityIndicator color={colors.action} accessibilityLabel="Enviando foto" />
          <Text style={styles.tipText}>Enviando a foto…</Text>
        </View>
      ) : null}
      {photoError ? (
        <View style={styles.photoErrorBlock}>
          <InlineErrorCard message={photoError} />
          {Platform.OS === "ios" && photoPermissionDenied ? <OpenAppSettingsButton /> : null}
          <Text style={styles.tipText}>
            Dá para publicar sem foto: enquanto não houver imagem, usamos uma capa ilustrativa do livro.
          </Text>
        </View>
      ) : null}

      {showLinkField ? (
        <TextField
          label="Endereço da foto da capa"
          labelBackgroundColor={wideWeb ? colors.m3.surfaceContainerLow : undefined}
          value={photoUrl}
          onChangeText={onSetPhotoUrl}
          editable={!loading}
          placeholder="https://exemplo.com/capa.jpg"
          autoCapitalize="none"
          helperText="Cole o link de uma imagem pública, se preferir."
        />
      ) : (
        <TextButton label="Prefiro colar o link de uma imagem" onPress={() => setShowLinkField(true)} />
      )}

      <PhotoSourceSheet
        visible={sheetSlot !== null}
        title={photoTitle}
        bookSide={bookSide}
        onChoose={(source) => {
          const slot = sheetSlot;
          setSheetSlot(null);
          if (!slot) return;
          void hasPhotoPermission(source).then((granted) => {
            if (granted) {
              onChoosePhoto?.(slot.slot, source, slot.index);
            } else {
              // O motivo do acesso à câmera/galeria vem antes do prompt nativo (Spec 020, CA2).
              setPendingPhoto({ ...slot, source });
            }
          });
        }}
        onClose={() => setSheetSlot(null)}
      />

      <PermissionPromptDialog
        permission="photos"
        status={pendingPhoto ? "explain" : "idle"}
        onAllow={() => {
          const pending = pendingPhoto;
          setPendingPhoto(null);
          if (pending) onChoosePhoto?.(pending.slot, pending.source, pending.index);
        }}
        onLater={() => setPendingPhoto(null)}
        onDismiss={() => setPendingPhoto(null)}
      />

      <ImageCropModal
        visible={Boolean(pendingCrop)}
        image={pendingCrop?.raw ?? null}
        side={pendingCrop?.side}
        aspect={pendingCrop?.aspect ?? [5, 8]}
        onConfirm={(crop) => onConfirmCrop?.(crop)}
        onCancel={() => onCancelCrop?.()}
      />

      {wideWeb ? (
        <View style={styles.webTipBox}>
          <View style={styles.tipHeaderRow}>
            <AppIcon name="info" size={18} color={colors.action} />
            <Text style={styles.tipTitle}>Dica de foto</Text>
          </View>
          <Text style={styles.tipText}>
            Use luz natural. Mostre a lombada e o verso para ajudar a identificar o estado do exemplar.
          </Text>
        </View>
      ) : (
        <IosCardSurface variant="glass" style={styles.tipBox}>
          <View style={styles.tipHeaderRow}>
            <AppIcon name="info" size={18} color={colors.action} />
            <Text style={styles.tipTitle}>Dica de foto</Text>
          </View>
          <Text style={styles.tipText}>
            Use luz natural. Mostre a lombada e o verso para ajudar a identificar o estado do exemplar.
          </Text>
        </IosCardSurface>
      )}

      {error ? <InlineErrorCard textRef={errorRef} message={error} /> : null}
    </>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    photoGrid: { flexDirection: "row", gap: tokens.spacing[12] },
    webPhotoGrid: {
      flexDirection: "row",
      gap: tokens.spacing[16],
      width: "100%",
    },
    coverSlot: { flex: 2, aspectRatio: undefined, minWidth: 0 },
    webCoverSlot: {
      flex: 1.4,
      aspectRatio: undefined,
      height: 220,
      minWidth: 0,
    },
    sideSlots: { flex: 1, gap: tokens.spacing[12] },
    webSideSlots: {
      flex: 1,
      flexDirection: "row",
      gap: tokens.spacing[16],
    },
    sideSlot: { minWidth: 0 },
    webSideSlot: {
      flex: 1,
      aspectRatio: undefined,
      height: 220,
      minWidth: 0,
    },
    title: {
      ...tokens.typography.brandHeadline,
      color: colors.text,
      fontSize: 26,
      lineHeight: 32,
    },
    subtitle: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
      lineHeight: 20,
      marginTop: tokens.spacing[2],
    },
    uploadingRow: { flexDirection: "row", alignItems: "center", gap: tokens.spacing[12] },
    tipBox: {
      backgroundColor: colors.m3.surfaceContainerHigh,
      borderRadius: tokens.radius.medium,
      padding: tokens.spacing[16],
      gap: tokens.spacing[4],
    },
    webTipBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.book.paperEdge,
      borderRadius: tokens.radius.large,
      padding: tokens.spacing[16],
      gap: tokens.spacing[6],
    },
    tipHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[8],
    },
    tipTitle: {
      ...tokens.typography.titleMedium,
      color: colors.text,
    },
    tipText: {
      ...tokens.typography.bodyMedium,
      color: colors.secondaryText,
      lineHeight: 20,
    },
    photoErrorBlock: {
      gap: tokens.spacing[8],
    },
    errorText: {
      ...tokens.typography.bodyMedium,
      color: colors.error,
    },
  });
}
