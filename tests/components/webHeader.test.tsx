import type React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { WebHeader } from "@/view/components/WebHeader";
import { ThemeProvider } from "@/view/theme/ThemeProvider";

afterEach(async () => {
  await cleanup();
});

async function wrap(node: React.ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

describe("WebHeader (Figma 34:70)", () => {
  it("navega pelos atalhos, abre Anunciar e mostra iniciais e selo de propostas", async () => {
    const onNavigate = jest.fn();
    const onAnnounce = jest.fn();
    const screen = await wrap(
      <WebHeader active="search" onNavigate={onNavigate} onAnnounce={onAnnounce} initials="LA" badgeCount={2} />,
    );

    expect(screen.getByText("LA")).toBeDefined();
    expect(screen.getByLabelText("Conversas, 2 com proposta")).toBeDefined();
    // Na tela de Pesquisa, evita duplicar o campo de busca já presente no corpo da página.
    expect(screen.queryByLabelText("Buscar título, autor ou categoria")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Anunciar um livro"));
    expect(onAnnounce).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("Meu perfil"));
    expect(onNavigate).toHaveBeenCalledWith("profile");
  });

  it("busca pelo termo digitado e, vazio, apenas abre a Pesquisa", async () => {
    const onNavigate = jest.fn();
    const onSearch = jest.fn();
    const screen = await wrap(<WebHeader onNavigate={onNavigate} onAnnounce={jest.fn()} onSearch={onSearch} />);

    await fireEvent(screen.getByLabelText("Buscar título, autor ou categoria"), "submitEditing");
    expect(onSearch).not.toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith("search");

    await fireEvent.changeText(screen.getByLabelText("Buscar título, autor ou categoria"), "  Dom Casmurro ");
    await fireEvent(screen.getByLabelText("Buscar título, autor ou categoria"), "submitEditing");
    expect(onSearch).toHaveBeenCalledWith("Dom Casmurro");
  });

  it("mostra iniciais no avatar superior quando a foto falha ao carregar e atualiza quando a URL muda", async () => {
    const screen = await wrap(
      <WebHeader
        onNavigate={jest.fn()}
        onAnnounce={jest.fn()}
        initials="MB"
        photoUrl="https://exemplo.com/invalida.jpg"
      />,
    );

    const img = screen.getByTestId("web-header-avatar-photo", { includeHiddenElements: true });
    await fireEvent(img, "error");
    expect(screen.getByText("MB")).toBeDefined();

    await screen.rerender(
      <ThemeProvider>
        <WebHeader
          onNavigate={jest.fn()}
          onAnnounce={jest.fn()}
          initials="MB"
          photoUrl="https://exemplo.com/valida.jpg"
        />
      </ThemeProvider>,
    );
    expect(screen.queryByText("MB")).toBeNull();
    expect(screen.getByTestId("web-header-avatar-photo", { includeHiddenElements: true })).toBeDefined();
  });
});
