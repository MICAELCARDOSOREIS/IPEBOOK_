import { useCallback, useEffect, useRef, useState } from "react";
import type { BookPhotoSide } from "@/model/bookPhotos";
import { DomainError, ImagePermissionDeniedError } from "@/model/errors";
import type {
  IImagePickerService,
  ImageCropRect,
  ImageSource,
  PickedImage,
  RawPickedImage,
} from "@/model/services/iImagePickerService";
import type { IListingPhotoUseCases } from "@/usecase/iListingPhotoUseCases";

export type PendingListingCrop = {
  raw: RawPickedImage;
  side?: BookPhotoSide;
  aspect: readonly [number, number];
};

export type ListingPhotoState = {
  uploading: boolean;
  error: string | null;
  permissionDenied?: boolean;
  pendingCrop?: PendingListingCrop | null;
};

const UPLOAD_ERROR = "Não foi possível enviar a foto. Tente novamente.";
/** Capa e verso do livro: retrato 5:8, a mesma proporção da capa ilustrativa. */
const COVER_ASPECT = [5, 8] as const;
/** Lombada do livro: faixa vertical estreita 1:6 proporcional ao Book3D. */
const SPINE_ASPECT = [1, 6] as const;

type PendingSession = {
  raw: RawPickedImage;
  side?: BookPhotoSide;
  resolve: (url: string | null) => void;
};

/**
 * Foto do anúncio pela câmera ou galeria (Spec 092): abre o seletor, permite recortar capa,
 * lombada ou verso no próprio app, envia e devolve a URL pública. `null` quando cancela ou dá erro.
 */
export function useListingPhotoViewModel(
  sessionUserId: string | null,
  picker: IImagePickerService,
  useCases: IListingPhotoUseCases,
): [
  ListingPhotoState,
  {
    choose: (source: ImageSource, side?: BookPhotoSide) => Promise<string | null>;
    confirmCrop: (crop?: ImageCropRect) => Promise<void>;
    cancelCrop: () => void;
    clearError: () => void;
  },
] {
  const [state, setState] = useState<ListingPhotoState>({ uploading: false, error: null });
  const active = useRef(true);
  const busy = useRef(false);
  const pendingSessionRef = useRef<PendingSession | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (pendingSessionRef.current) {
        pendingSessionRef.current.resolve(null);
        pendingSessionRef.current = null;
        busy.current = false;
      }
    };
  }, []);

  const uploadImage = useCallback(
    async (image: PickedImage, side?: BookPhotoSide): Promise<string | null> => {
      if (active.current) setState({ uploading: true, error: null });
      const file = side ? { ...image, side } : image;
      const url = await useCases.uploadListingPhoto(sessionUserId ?? "", file);
      if (active.current) setState({ uploading: false, error: null });
      return url;
    },
    [sessionUserId, useCases],
  );

  const handleError = useCallback((error: unknown) => {
    if (!active.current) return;
    setState({
      uploading: false,
      error: error instanceof DomainError ? error.message : UPLOAD_ERROR,
      ...(error instanceof ImagePermissionDeniedError ? { permissionDenied: true } : {}),
    });
  }, []);

  const choose = useCallback(
    async (source: ImageSource, side?: BookPhotoSide) => {
      if (busy.current) return null;
      busy.current = true;
      setState({ uploading: false, error: null });
      try {
        const aspect = side === "spine" ? SPINE_ASPECT : COVER_ASPECT;
        if (picker.pickRawImage && picker.cropAndProcessImage) {
          const raw = await picker.pickRawImage(source);
          if (!raw || !active.current) {
            busy.current = false;
            return null;
          }
          return await new Promise<string | null>((resolve) => {
            pendingSessionRef.current = { raw, side, resolve };
            setState({ uploading: false, error: null, pendingCrop: { raw, side, aspect } });
          });
        }
        const image = await picker.pickImage(source, aspect);
        if (!image) {
          busy.current = false;
          return null;
        }
        const url = await uploadImage(image, side);
        busy.current = false;
        return url;
      } catch (error) {
        handleError(error);
        busy.current = false;
        return null;
      }
    },
    [picker, uploadImage, handleError],
  );

  const confirmCrop = useCallback(
    async (crop?: ImageCropRect) => {
      const pending = pendingSessionRef.current;
      if (!pending || !picker.cropAndProcessImage) return;
      pendingSessionRef.current = null;
      if (active.current) setState({ uploading: true, error: null });
      try {
        const image = await picker.cropAndProcessImage(pending.raw, crop);
        const url = await uploadImage(image, pending.side);
        pending.resolve(url);
      } catch (error) {
        handleError(error);
        pending.resolve(null);
      } finally {
        busy.current = false;
      }
    },
    [picker, uploadImage, handleError],
  );

  const cancelCrop = useCallback(() => {
    const pending = pendingSessionRef.current;
    if (!pending) return;
    pendingSessionRef.current = null;
    busy.current = false;
    if (active.current) {
      setState((prev) => ({
        uploading: prev.uploading,
        error: prev.error,
        ...(prev.permissionDenied ? { permissionDenied: prev.permissionDenied } : {}),
      }));
    }
    pending.resolve(null);
  }, []);

  const clearError = useCallback(
    () =>
      setState((prev) => ({
        uploading: prev.uploading,
        error: null,
        ...(prev.pendingCrop ? { pendingCrop: prev.pendingCrop } : {}),
      })),
    [],
  );

  return [state, { choose, confirmCrop, cancelCrop, clearError }];
}
