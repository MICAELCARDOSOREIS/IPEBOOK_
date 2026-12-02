
import { fireEvent, render } from "@testing-library/react-native";
import { Avatar } from "@/view/components/Avatar";

describe("Avatar (design-system/04-componentes/avatar.md, Spec 078)", () => {
  it("mostra o ipê da marca quando não há foto, sem iniciais", async () => {
    const { getByLabelText, getByTestId, queryByText } = await render(<Avatar name="Ana Paula Martins" />);
    expect(getByLabelText("Ana Paula Martins")).toBeDefined();
    expect(getByTestId("avatar-ipe", { includeHiddenElements: true })).toBeDefined();
    expect(queryByText("AP")).toBeNull();
  });

  it("mostra a imagem quando há foto", async () => {
    const { getByLabelText, queryByTestId } = await render(
      <Avatar name="Ana Paula" photoUrl="https://exemplo.com/foto.png" />,
    );
    expect(getByLabelText("Ana Paula")).toBeDefined();
    expect(queryByTestId("avatar-ipe", { includeHiddenElements: true })).toBeNull();
  });

  it("volta ao ipê da marca quando a foto falha ao carregar e limpa erro ao trocar URL", async () => {
    const screen = await render(<Avatar name="Milena Books" photoUrl="https://exemplo.com/quebrada.jpg" />);
    await fireEvent(screen.getByLabelText("Milena Books"), "error");
    expect(screen.getByTestId("avatar-ipe", { includeHiddenElements: true })).toBeDefined();

    await screen.rerender(<Avatar name="Milena Books" photoUrl="https://exemplo.com/nova.jpg" />);
    expect(screen.queryByTestId("avatar-ipe", { includeHiddenElements: true })).toBeNull();
  });
});
