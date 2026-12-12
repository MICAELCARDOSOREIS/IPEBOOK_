import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ImagePermissionDeniedError } from "@/model/errors";
import type { IImagePickerService } from "@/model/services/iImagePickerService";
import type { IListingPhotoUseCases } from "@/usecase/iListingPhotoUseCases";
import { useListingPhotoViewModel } from "@/viewmodel/useListingPhotoViewModel";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mounted: ReactTestRenderer[] = [];
afterEach(async () => {
  await act(async () => { mounted.splice(0).forEach((t) => t.unmount()); });
});

async function renderHook(picker: IImagePickerService, useCases: IListingPhotoUseCases) {
  let result!: ReturnType<typeof useListingPhotoViewModel>;
  function Probe() {
    result = useListingPhotoViewModel("u1", picker, useCases);
    return null;
  }
  await act(async () => { mounted.push(create(createElement(Probe))); });
  return { get current() { return result; } };
}

const image = { bytes: new Uint8Array([1]), fileName: "a.jpg" };

describe("useListingPhotoViewModel (Spec 092)", () => {
  it("escolhe com recorte de capa 5:8, envia e devolve a URL", async () => {
    const pickImage = jest.fn().mockResolvedValue(image);
    const upload = jest.fn().mockResolvedValue("https://cdn/u1/anuncio/a.jpg");
    const hook = await renderHook({ pickSquareImage: jest.fn(), pickImage }, { uploadListingPhoto: upload });
    let url: string | null = null;
    await act(async () => { url = await hook.current[1].choose("camera"); });
    expect(pickImage).toHaveBeenCalledWith("camera", [5, 8]);
    expect(upload).toHaveBeenCalledWith("u1", image);
    expect(url).toBe("https://cdn/u1/anuncio/a.jpg");
    expect(hook.current[0]).toEqual({ uploading: false, error: null });
  });

  it("usa recorte 1:6 para lombada e 5:8 para verso", async () => {
    const pickImage = jest.fn().mockResolvedValue(image);
    const upload = jest.fn().mockResolvedValue("https://cdn/u1/anuncio/lado.jpg");
    const hook = await renderHook({ pickSquareImage: jest.fn(), pickImage }, { uploadListingPhoto: upload });

    await act(async () => { await hook.current[1].choose("library", "spine"); });
    expect(pickImage).toHaveBeenLastCalledWith("library", [1, 6]);
    expect(upload).toHaveBeenLastCalledWith("u1", { ...image, side: "spine" });

    await act(async () => { await hook.current[1].choose("library", "back"); });
    expect(pickImage).toHaveBeenLastCalledWith("library", [5, 8]);
    expect(upload).toHaveBeenLastCalledWith("u1", { ...image, side: "back" });
  });

  it("cancelar não envia nem mostra erro", async () => {
    const upload = jest.fn();
    const hook = await renderHook({ pickSquareImage: jest.fn(), pickImage: jest.fn().mockResolvedValue(null) }, { uploadListingPhoto: upload });
    let url: string | null = "x";
    await act(async () => { url = await hook.current[1].choose("library"); });
    expect(url).toBeNull();
    expect(upload).not.toHaveBeenCalled();
    expect(hook.current[0].error).toBeNull();
  });

  it("mostra a mensagem de domínio ou uma genérica quando falha", async () => {
    const denied = await renderHook(
      { pickSquareImage: jest.fn(), pickImage: jest.fn().mockRejectedValue(new ImagePermissionDeniedError("Permita o acesso à câmera.")) },
      { uploadListingPhoto: jest.fn() },
    );
    await act(async () => { await denied.current[1].choose("camera"); });
    expect(denied.current[0].error).toBe("Permita o acesso à câmera.");
    expect(denied.current[0].permissionDenied).toBe(true);
    await act(async () => { denied.current[1].clearError(); });
    expect(denied.current[0].permissionDenied).toBeUndefined();
    const network = await renderHook(
      { pickSquareImage: jest.fn(), pickImage: jest.fn().mockResolvedValue(image) },
      { uploadListingPhoto: jest.fn().mockRejectedValue(new Error("rede")) },
    );
    await act(async () => { await network.current[1].choose("library"); });
    expect(network.current[0].error).toBe("Não foi possível enviar a foto. Tente novamente.");
    expect(network.current[0].permissionDenied).toBeUndefined();
  });

  it("ignora um segundo toque enquanto o seletor está aberto", async () => {
    let release!: (value: typeof image | null) => void;
    const pickImage = jest.fn().mockReturnValue(new Promise((resolve) => { release = resolve; }));
    const hook = await renderHook({ pickSquareImage: jest.fn(), pickImage }, { uploadListingPhoto: jest.fn() });
    await act(async () => { void hook.current[1].choose("camera"); void hook.current[1].choose("camera"); });
    expect(pickImage).toHaveBeenCalledTimes(1);
    await act(async () => { release(null); });
  });

  it("abre recorte para lombada, verso e capa e envia após confirmar ou cancela limpo", async () => {
    const raw = { uri: "file:///bruta.jpg", width: 1200, height: 1800, fileName: "lombada.jpg" };
    const pickRawImage = jest.fn().mockResolvedValue(raw);
    const cropAndProcessImage = jest.fn().mockResolvedValue(image);
    const upload = jest.fn().mockResolvedValue("https://cdn.ipebook/foto-lombada-1.jpg");
    const hook = await renderHook(
      { pickSquareImage: jest.fn(), pickImage: jest.fn(), pickRawImage, cropAndProcessImage },
      { uploadListingPhoto: upload },
    );

    let promise!: Promise<string | null>;
    await act(async () => {
      promise = hook.current[1].choose("library", "spine");
    });
    expect(hook.current[0].pendingCrop).toEqual({ raw, side: "spine", aspect: [1, 6] });

    const cropRect = { originX: 450, originY: 100, width: 300, height: 1600 };
    await act(async () => {
      await hook.current[1].confirmCrop(cropRect);
    });
    expect(cropAndProcessImage).toHaveBeenCalledWith(raw, cropRect);
    expect(upload).toHaveBeenCalledWith("u1", { ...image, side: "spine" });
    expect(await promise).toBe("https://cdn.ipebook/foto-lombada-1.jpg");
    expect(hook.current[0].pendingCrop).toBeUndefined();

    let canceledPromise!: Promise<string | null>;
    await act(async () => {
      canceledPromise = hook.current[1].choose("camera", "back");
    });
    expect(hook.current[0].pendingCrop?.aspect).toEqual([5, 8]);
    await act(async () => {
      hook.current[1].cancelCrop();
    });
    expect(await canceledPromise).toBeNull();
    expect(hook.current[0].pendingCrop).toBeUndefined();
  });
});
