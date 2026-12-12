export type ImageSource = "camera" | "library";

export type PickedImage = {
  bytes: Uint8Array;
  fileName: string;
};

export type RawPickedImage = {
  uri: string;
  width: number;
  height: number;
  fileName: string;
};

export type ImageCropRect = {
  originX: number;
  originY: number;
  width: number;
  height: number;
};

export interface IImagePickerService {
  /**
   * Abre a câmera ou a galeria com recorte quadrado. Devolve `null` quando a pessoa cancela e lança
   * `ValidationError` com mensagem amigável quando a permissão é negada (ADR 0065).
   */
  pickSquareImage(source: ImageSource): Promise<PickedImage | null>;

  /**
   * Como `pickSquareImage`, com a proporção do recorte escolhida; a capa de livro usa 5:8 (Spec 092).
   */
  pickImage(source: ImageSource, aspect: readonly [number, number]): Promise<PickedImage | null>;

  /**
   * Abre a câmera ou a galeria sem recorte nativo, devolvendo URI e dimensões originais para o
   * recortador interno do aplicativo (Android, iOS e Web).
   */
  pickRawImage?(source: ImageSource): Promise<RawPickedImage | null>;

  /**
   * Aplica recorte opcional, reduz para no máximo 1080 px e comprime em JPEG para envio.
   */
  cropAndProcessImage?(raw: RawPickedImage, crop?: ImageCropRect): Promise<PickedImage>;
}
