import type {
  IImagePickerService,
  ImageCropRect,
  ImageSource,
  PickedImage,
  RawPickedImage,
} from "@/model/services/iImagePickerService";

/** Seletor em memória para testes e modo sem backend: devolve a imagem configurada ou `null` (cancelado). */
export class MemoryImagePickerService implements IImagePickerService {
  constructor(private next: PickedImage | null = null) {}

  setNext(image: PickedImage | null): void {
    this.next = image;
  }

  async pickSquareImage(_source: ImageSource): Promise<PickedImage | null> {
    return this.next;
  }

  async pickImage(_source: ImageSource, _aspect: readonly [number, number]): Promise<PickedImage | null> {
    return this.next;
  }

  async pickRawImage(_source: ImageSource): Promise<RawPickedImage | null> {
    if (!this.next) return null;
    return { uri: "memory://picked.jpg", width: 1000, height: 1000, fileName: this.next.fileName };
  }

  async cropAndProcessImage(raw: RawPickedImage, _crop?: ImageCropRect): Promise<PickedImage> {
    return this.next ?? { bytes: new Uint8Array([1]), fileName: raw.fileName };
  }
}
