import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BookPhotoSide } from "@/model/bookPhotos";
import type { ImageCropRect, RawPickedImage } from "@/model/services/iImagePickerService";
import { AppIcon } from "@/view/components/AppIcon";
import { type FocusableElement, useModalFocusTrap } from "@/view/components/Dialog";
import { useTheme } from "@/view/theme/ThemeProvider";
import { tokens, type ColorPalette } from "@/view/tokens";

export type NormalizedCrop = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type DragKind = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e";

export type ImageCropModalProps = {
  visible: boolean;
  image: RawPickedImage | null;
  side?: BookPhotoSide;
  aspect: readonly [number, number];
  onConfirm: (crop: ImageCropRect) => void;
  onCancel: () => void;
};

const FULL_CROP: NormalizedCrop = { x: 0, y: 0, w: 1, h: 1 };
const HANDLE_HIT = 36;
const MIN_CROP_PX = 28;

const SIDE_TITLES: Record<BookPhotoSide, string> = {
  cover: "Recortar capa",
  spine: "Recortar lombada",
  back: "Recortar verso",
};

const SIDE_HINTS: Record<BookPhotoSide, string> = {
  cover: "Arraste os cantos ou bordas para enquadrar apenas a frente do livro.",
  spine: "Arraste as bordas para pegar só a lombada e cortar o fundo ao redor.",
  back: "Arraste os cantos ou bordas para enquadrar apenas a contracapa.",
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Calcula o retângulo inicial normalizado (`0..1`) centralizado na proporção pedida. */
export function computeInitialCrop(
  dispW: number,
  dispH: number,
  aspect: readonly [number, number],
): NormalizedCrop {
  if (dispW <= 0 || dispH <= 0 || aspect[0] <= 0 || aspect[1] <= 0) return FULL_CROP;
  const targetRatio = aspect[0] / aspect[1];
  const fill = 0.88;
  let cropH = dispH * fill;
  let cropW = cropH * targetRatio;
  if (cropW > dispW * fill) {
    cropW = dispW * fill;
    cropH = cropW / targetRatio;
  }
  const w = clamp(cropW / dispW, Math.min(0.12, 1), 1);
  const h = clamp(cropH / dispH, Math.min(0.18, 1), 1);
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    w,
    h,
  };
}

/** Aplica deslocamento normalizado ao retângulo de recorte sem sair da imagem. */
export function applyCropDrag(
  start: NormalizedCrop,
  kind: DragKind,
  dxNorm: number,
  dyNorm: number,
  minW: number,
  minH: number,
): NormalizedCrop {
  if (kind === "move") {
    return {
      x: clamp(start.x + dxNorm, 0, 1 - start.w),
      y: clamp(start.y + dyNorm, 0, 1 - start.h),
      w: start.w,
      h: start.h,
    };
  }

  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;

  if (kind.includes("w")) left = clamp(start.x + dxNorm, 0, right - minW);
  if (kind.includes("e")) right = clamp(start.x + start.w + dxNorm, left + minW, 1);
  if (kind.includes("n")) top = clamp(start.y + dyNorm, 0, bottom - minH);
  if (kind.includes("s")) bottom = clamp(start.y + start.h + dyNorm, top + minH, 1);

  return {
    x: left,
    y: top,
    w: right - left,
    h: bottom - top,
  };
}

/** Converte recorte normalizado (`0..1`) para pixels reais da imagem original. */
export function toPixelCropRect(
  crop: NormalizedCrop,
  realWidth: number,
  realHeight: number,
): ImageCropRect {
  const safeW = Math.max(1, Math.round(realWidth));
  const safeH = Math.max(1, Math.round(realHeight));
  const originX = clamp(Math.round(crop.x * safeW), 0, safeW - 1);
  const originY = clamp(Math.round(crop.y * safeH), 0, safeH - 1);
  const width = clamp(Math.round(crop.w * safeW), 1, safeW - originX);
  const height = clamp(Math.round(crop.h * safeH), 1, safeH - originY);
  return { originX, originY, width, height };
}

/** Modal de recorte de imagem interativo compatível com Android, iOS e Web. */
export function ImageCropModal(props: ImageCropModalProps) {
  if (!props.visible || !props.image) return null;
  return <ImageCropModalContent {...props} image={props.image} />;
}

function ImageCropModalContent({
  visible,
  image,
  side = "cover",
  aspect,
  onConfirm,
  onCancel,
}: Omit<ImageCropModalProps, "image"> & { image: RawPickedImage }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [realSize, setRealSize] = useState({ width: image.width, height: image.height });
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [crop, setCrop] = useState<NormalizedCrop>(FULL_CROP);
  const initializedUriRef = useRef<string | null>(null);

  const cancelRef = useRef<FocusableElement | null>(null);
  const confirmRef = useRef<FocusableElement | null>(null);
  useModalFocusTrap(visible, () => [cancelRef.current, confirmRef.current], onCancel);

  useEffect(() => {
    setRealSize({ width: image.width, height: image.height });
    initializedUriRef.current = null;
  }, [image.width, image.height]);

  const dispSize = useMemo(() => {
    if (stageSize.width <= 32 || stageSize.height <= 32 || realSize.width <= 0 || realSize.height <= 0) {
      return { width: 0, height: 0 };
    }
    const availW = stageSize.width - 32;
    const availH = stageSize.height - 32;
    const scale = Math.min(availW / realSize.width, availH / realSize.height);
    return {
      width: Math.max(1, Math.round(realSize.width * scale)),
      height: Math.max(1, Math.round(realSize.height * scale)),
    };
  }, [stageSize.width, stageSize.height, realSize.width, realSize.height]);

  useEffect(() => {
    if (dispSize.width <= 0 || dispSize.height <= 0) return;
    if (initializedUriRef.current === image.uri) return;
    initializedUriRef.current = image.uri;
    setCrop(computeInitialCrop(dispSize.width, dispSize.height, aspect));
  }, [dispSize.width, dispSize.height, image.uri, aspect]);

  const cropRef = useRef(crop);
  cropRef.current = crop;
  const dispSizeRef = useRef(dispSize);
  dispSizeRef.current = dispSize;

  const responders = useMemo(() => {
    const make = (kind: DragKind) => {
      const startRef = { current: cropRef.current };
      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startRef.current = cropRef.current;
        },
        onPanResponderMove: (_evt, gesture) => {
          const { width: dw, height: dh } = dispSizeRef.current;
          if (dw <= 0 || dh <= 0) return;
          const minW = Math.min(1, MIN_CROP_PX / dw);
          const minH = Math.min(1, MIN_CROP_PX / dh);
          setCrop(applyCropDrag(startRef.current, kind, gesture.dx / dw, gesture.dy / dh, minW, minH));
        },
      });
    };
    return {
      move: make("move"),
      nw: make("nw"),
      ne: make("ne"),
      sw: make("sw"),
      se: make("se"),
      n: make("n"),
      s: make("s"),
      w: make("w"),
      e: make("e"),
    };
  }, []);

  const handleStageLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStageSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };

  const boxLeft = crop.x * dispSize.width;
  const boxTop = crop.y * dispSize.height;
  const boxWidth = crop.w * dispSize.width;
  const boxHeight = crop.h * dispSize.height;

  const handleResetAspect = () => {
    if (dispSize.width <= 0 || dispSize.height <= 0) return;
    setCrop(computeInitialCrop(dispSize.width, dispSize.height, aspect));
  };

  const handleFullImage = () => {
    setCrop(FULL_CROP);
  };

  const handleConfirm = () => {
    onConfirm(toPixelCropRect(crop, realSize.width, realSize.height));
  };

  return (
    <Modal
      accessibilityViewIsModal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Pressable
            ref={cancelRef as never}
            accessibilityRole="button"
            accessibilityLabel="Cancelar recorte"
            onPress={onCancel}
            style={({ pressed }) => [styles.headerAction, pressed && styles.headerActionPressed]}
          >
            <AppIcon name="close" size={22} color="#FFFFFF" />
            <Text style={styles.headerActionText}>Cancelar</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.headerTitle}>
            {SIDE_TITLES[side]}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <Text style={styles.hint}>{SIDE_HINTS[side]}</Text>

        <View style={styles.stage} onLayout={handleStageLayout}>
          {dispSize.width > 0 && dispSize.height > 0 ? (
            <View style={{ width: dispSize.width, height: dispSize.height, position: "relative" }}>
              <Image
                source={{ uri: image.uri }}
                style={{ width: dispSize.width, height: dispSize.height }}
                resizeMode="contain"
                onLoad={(event) => {
                  const src = event.nativeEvent?.source;
                  if (src && src.width > 0 && src.height > 0 && (realSize.width <= 0 || realSize.height <= 0)) {
                    setRealSize({ width: src.width, height: src.height });
                  }
                }}
              />

              {/* Máscara escura ao redor da área selecionada */}
              <View pointerEvents="none" style={[styles.scrim, { top: 0, left: 0, right: 0, height: boxTop }]} />
              <View
                pointerEvents="none"
                style={[
                  styles.scrim,
                  { top: boxTop + boxHeight, left: 0, right: 0, bottom: 0 },
                ]}
              />
              <View
                pointerEvents="none"
                style={[styles.scrim, { top: boxTop, left: 0, width: boxLeft, height: boxHeight }]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.scrim,
                  { top: boxTop, left: boxLeft + boxWidth, right: 0, height: boxHeight },
                ]}
              />

              {/* Caixa de recorte arrastável */}
              <View
                testID="crop-box"
                style={[
                  styles.cropBox,
                  {
                    left: boxLeft,
                    top: boxTop,
                    width: boxWidth,
                    height: boxHeight,
                  },
                  Platform.OS === "web" ? ({ cursor: "move" } as never) : null,
                ]}
                {...responders.move.panHandlers}
              >
                {/* Grade sutil de terços */}
                <View pointerEvents="none" style={[styles.gridLineV, { left: "33.33%" }]} />
                <View pointerEvents="none" style={[styles.gridLineV, { left: "66.66%" }]} />
                <View pointerEvents="none" style={[styles.gridLineH, { top: "33.33%" }]} />
                <View pointerEvents="none" style={[styles.gridLineH, { top: "66.66%" }]} />

                {/* Alças dos 4 cantos */}
                <View
                  testID="crop-handle-nw"
                  style={[styles.handleHit, styles.handleNW, webCursor("nwse-resize")]}
                  {...responders.nw.panHandlers}
                >
                  <View style={[styles.cornerVisual, styles.cornerNW]} />
                </View>
                <View
                  testID="crop-handle-ne"
                  style={[styles.handleHit, styles.handleNE, webCursor("nesw-resize")]}
                  {...responders.ne.panHandlers}
                >
                  <View style={[styles.cornerVisual, styles.cornerNE]} />
                </View>
                <View
                  testID="crop-handle-sw"
                  style={[styles.handleHit, styles.handleSW, webCursor("nesw-resize")]}
                  {...responders.sw.panHandlers}
                >
                  <View style={[styles.cornerVisual, styles.cornerSW]} />
                </View>
                <View
                  testID="crop-handle-se"
                  style={[styles.handleHit, styles.handleSE, webCursor("nwse-resize")]}
                  {...responders.se.panHandlers}
                >
                  <View style={[styles.cornerVisual, styles.cornerSE]} />
                </View>

                {/* Alças das 4 bordas (facilitam ajustar largura da lombada) */}
                <View
                  testID="crop-handle-n"
                  style={[styles.edgeHitH, styles.edgeN, webCursor("ns-resize")]}
                  {...responders.n.panHandlers}
                >
                  <View style={styles.edgeBarH} />
                </View>
                <View
                  testID="crop-handle-s"
                  style={[styles.edgeHitH, styles.edgeS, webCursor("ns-resize")]}
                  {...responders.s.panHandlers}
                >
                  <View style={styles.edgeBarH} />
                </View>
                <View
                  testID="crop-handle-w"
                  style={[styles.edgeHitV, styles.edgeW, webCursor("ew-resize")]}
                  {...responders.w.panHandlers}
                >
                  <View style={styles.edgeBarV} />
                </View>
                <View
                  testID="crop-handle-e"
                  style={[styles.edgeHitV, styles.edgeE, webCursor("ew-resize")]}
                  {...responders.e.panHandlers}
                >
                  <View style={styles.edgeBarV} />
                </View>
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <View style={styles.presetsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajustar para proporção ideal"
              onPress={handleResetAspect}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.secondaryBtnPressed]}
            >
              <Text style={styles.secondaryBtnText}>Proporção ideal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Selecionar foto inteira"
              onPress={handleFullImage}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.secondaryBtnPressed]}
            >
              <Text style={styles.secondaryBtnText}>Foto inteira</Text>
            </Pressable>
          </View>
          <Pressable
            ref={confirmRef as never}
            accessibilityRole="button"
            accessibilityLabel="Recortar e usar foto"
            onPress={handleConfirm}
            style={({ pressed }) => [styles.confirmBtn, pressed && styles.confirmBtnPressed]}
          >
            <AppIcon name="check" size={18} color={colors.m3.onPrimary} />
            <Text style={styles.confirmBtnText}>Recortar e usar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function webCursor(cursor: string) {
  return Platform.OS === "web" ? ({ cursor } as never) : null;
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "#0E1113",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: tokens.spacing[16],
      paddingVertical: tokens.spacing[12],
    },
    headerAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: tokens.spacing[6],
      paddingVertical: tokens.spacing[6],
      paddingHorizontal: tokens.spacing[8],
      borderRadius: tokens.radius.small,
    },
    headerActionPressed: {
      backgroundColor: "rgba(255,255,255,0.12)",
    },
    headerActionText: {
      ...tokens.typography.labelLarge,
      color: "#FFFFFF",
    },
    headerTitle: {
      ...tokens.typography.titleMedium,
      color: "#FFFFFF",
    },
    headerSpacer: {
      width: 84,
    },
    hint: {
      ...tokens.typography.footnote,
      color: "rgba(255,255,255,0.78)",
      textAlign: "center",
      paddingHorizontal: tokens.spacing[20],
      paddingBottom: tokens.spacing[8],
    },
    stage: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    scrim: {
      position: "absolute",
      backgroundColor: "rgba(0,0,0,0.62)",
    },
    cropBox: {
      position: "absolute",
      borderWidth: 1.5,
      borderColor: "#FFFFFF",
    },
    gridLineV: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: "rgba(255,255,255,0.28)",
    },
    gridLineH: {
      position: "absolute",
      left: 0,
      right: 0,
      height: 1,
      backgroundColor: "rgba(255,255,255,0.28)",
    },
    handleHit: {
      position: "absolute",
      width: HANDLE_HIT,
      height: HANDLE_HIT,
      alignItems: "center",
      justifyContent: "center",
    },
    handleNW: { top: -HANDLE_HIT / 2, left: -HANDLE_HIT / 2 },
    handleNE: { top: -HANDLE_HIT / 2, right: -HANDLE_HIT / 2 },
    handleSW: { bottom: -HANDLE_HIT / 2, left: -HANDLE_HIT / 2 },
    handleSE: { bottom: -HANDLE_HIT / 2, right: -HANDLE_HIT / 2 },
    cornerVisual: {
      width: 18,
      height: 18,
      borderColor: "#FFFFFF",
    },
    cornerNW: { borderTopWidth: 3.5, borderLeftWidth: 3.5, alignSelf: "flex-start", marginTop: 9, marginLeft: 9 },
    cornerNE: { borderTopWidth: 3.5, borderRightWidth: 3.5, alignSelf: "flex-end", marginTop: 9, marginRight: 9 },
    cornerSW: { borderBottomWidth: 3.5, borderLeftWidth: 3.5, alignSelf: "flex-start", marginBottom: 9, marginLeft: 9 },
    cornerSE: { borderBottomWidth: 3.5, borderRightWidth: 3.5, alignSelf: "flex-end", marginBottom: 9, marginRight: 9 },
    edgeHitH: {
      position: "absolute",
      left: "25%",
      width: "50%",
      height: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    edgeN: { top: -14 },
    edgeS: { bottom: -14 },
    edgeBarH: {
      width: 28,
      height: 4,
      borderRadius: 2,
      backgroundColor: "#FFFFFF",
    },
    edgeHitV: {
      position: "absolute",
      top: "25%",
      height: "50%",
      width: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    edgeW: { left: -14 },
    edgeE: { right: -14 },
    edgeBarV: {
      width: 4,
      height: 28,
      borderRadius: 2,
      backgroundColor: "#FFFFFF",
    },
    footer: {
      paddingHorizontal: tokens.spacing[16],
      paddingTop: tokens.spacing[12],
      paddingBottom: tokens.spacing[16],
      gap: tokens.spacing[12],
    },
    presetsRow: {
      flexDirection: "row",
      justifyContent: "center",
      gap: tokens.spacing[12],
    },
    secondaryBtn: {
      paddingVertical: tokens.spacing[8],
      paddingHorizontal: tokens.spacing[14],
      borderRadius: 999,
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.28)",
      backgroundColor: "rgba(255,255,255,0.08)",
    },
    secondaryBtnPressed: {
      backgroundColor: "rgba(255,255,255,0.18)",
    },
    secondaryBtnText: {
      ...tokens.typography.labelMedium,
      color: "#FFFFFF",
    },
    confirmBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: tokens.spacing[8],
      backgroundColor: colors.m3.primary,
      paddingVertical: tokens.spacing[12],
      borderRadius: 999,
    },
    confirmBtnPressed: {
      opacity: 0.9,
    },
    confirmBtnText: {
      ...tokens.typography.labelLarge,
      color: colors.m3.onPrimary,
    },
  });
}
