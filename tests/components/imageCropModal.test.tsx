import { act, fireEvent, render } from "@testing-library/react-native";
import {
  applyCropDrag,
  computeInitialCrop,
  ImageCropModal,
  toPixelCropRect,
} from "@/view/components/ImageCropModal";

describe("ImageCropModal", () => {
  it("calcula recorte inicial proporcional para lombada (1:6) e capa (5:8)", () => {
    const spine = computeInitialCrop(300, 400, [1, 6]);
    expect(spine.w).toBeLessThan(spine.h);
    expect(spine.x).toBeGreaterThan(0.3);
    expect(spine.x + spine.w).toBeLessThan(0.7);

    const cover = computeInitialCrop(400, 400, [5, 8]);
    expect(cover.w / cover.h).toBeCloseTo(5 / 8, 1);
  });

  it("move e redimensiona o recorte sem ultrapassar os limites da imagem", () => {
    const moved = applyCropDrag({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, "move", 0.9, -0.5, 0.05, 0.05);
    expect(moved).toEqual({ x: 0.6, y: 0, w: 0.4, h: 0.4 });

    const resized = applyCropDrag({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, "w", -0.5, 0, 0.1, 0.1);
    expect(resized.x).toBe(0);
    expect(resized.w).toBeCloseTo(0.6, 5);
  });

  it("converte o recorte normalizado para pixels reais da imagem", () => {
    expect(toPixelCropRect({ x: 0.25, y: 0.1, w: 0.5, h: 0.8 }, 1000, 2000)).toEqual({
      originX: 250,
      originY: 200,
      width: 500,
      height: 1600,
    });
  });

  it("renderiza título contextual para lombada, verso e capa e dispara ações de confirmar e cancelar", async () => {
    const raw = { uri: "file:///foto.jpg", width: 1000, height: 1500, fileName: "foto.jpg" };
    const onConfirm = jest.fn();
    const onCancel = jest.fn();

    const spineScreen = await render(
      <ImageCropModal visible image={raw} side="spine" aspect={[1, 6]} onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(spineScreen.getByText("Recortar lombada")).toBeDefined();

    await act(async () => {
      fireEvent.press(spineScreen.getByLabelText("Selecionar foto inteira"));
      fireEvent.press(spineScreen.getByLabelText("Recortar e usar foto"));
    });
    expect(onConfirm).toHaveBeenCalledWith({ originX: 0, originY: 0, width: 1000, height: 1500 });

    await act(async () => {
      fireEvent.press(spineScreen.getByLabelText("Cancelar recorte"));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    const backScreen = await render(
      <ImageCropModal visible image={raw} side="back" aspect={[5, 8]} onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(backScreen.getByText("Recortar verso")).toBeDefined();

    const coverScreen = await render(
      <ImageCropModal visible image={raw} side="cover" aspect={[5, 8]} onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(coverScreen.getByText("Recortar capa")).toBeDefined();
  });
});
