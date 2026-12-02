
import { act, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { colors } from "@/view/tokens";

jest.mock("@/view/useIsWideWeb", () => ({ useIsWideWeb: () => true, useHydratedWindowWidth: () => 1280, WIDE_WEB_MIN_WIDTH: 960 }));

import Welcome from "@/view/onboarding/welcome";

describe("Boas-vindas na web larga: página que apresenta o app (Spec 092)", () => {
  it("mostra a chamada, as seções e leva Entrar e Criar conta aos destinos", async () => {
    const onStart = jest.fn();
    const onSignIn = jest.fn();
    const onHelp = jest.fn();
    const screen = await render(<Welcome onStart={onStart} onSignIn={onSignIn} onHelp={onHelp} onTerms={() => {}} />);
    expect(screen.getByText("merece continuar.")).toBeDefined();
    expect(screen.getByText("Como funciona")).toBeDefined();
    expect(screen.getByText("Pronto para dar nova vida a um livro?")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByLabelText("Entrar")); });
    await act(async () => { fireEvent.press(screen.getByLabelText("Criar conta")); });
    await act(async () => { fireEvent.press(screen.getByLabelText("Já tenho conta")); });
    await act(async () => { fireEvent.press(screen.getByLabelText("Ajuda e perguntas frequentes")); });
    expect(onSignIn).toHaveBeenCalledTimes(2);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onHelp).toHaveBeenCalledTimes(1);
    // Regressão de segurança (Spec 092): sem botão de catálogo para visitantes.
    expect(screen.queryByLabelText(/Explorar/i)).toBeNull();
  });

  it("aplica as cores canônicas da marca nos cartões de Venda, Troca e Doação (ADR 0104)", async () => {
    const screen = await render(<Welcome onStart={jest.fn()} onSignIn={jest.fn()} />);
    const vendaTitle = screen.getByText("Venda");
    const trocaTitle = screen.getByText("Troca");
    const doacaoTitle = screen.getByText("Doação");

    expect(StyleSheet.flatten(vendaTitle.props.style).color).toBe(colors.badge.sale.text);
    expect(StyleSheet.flatten(trocaTitle.props.style).color).toBe(colors.badge.trade.text);
    expect(StyleSheet.flatten(doacaoTitle.props.style).color).toBe(colors.badge.donation.text);
    expect(StyleSheet.flatten(screen.getByTestId("wide-card-Venda").props.style).backgroundColor).toBe(colors.badge.sale.background);
    expect(StyleSheet.flatten(screen.getByTestId("wide-card-Troca").props.style).backgroundColor).toBe(colors.badge.trade.background);
    expect(StyleSheet.flatten(screen.getByTestId("wide-card-Doação").props.style).backgroundColor).toBe(colors.badge.donation.background);
    expect(screen.queryByText(/Acervo comunitário em Piripiri/)).toBeNull();
  });

  it("exibe apenas Começar agora e Explorar livros no hero quando onExplore está ativo", async () => {
    const onExplore = jest.fn();
    const screen = await render(<Welcome onStart={jest.fn()} onSignIn={jest.fn()} onExplore={onExplore} />);
    expect(screen.getByLabelText("Entrar")).toBeDefined();
    expect(screen.getByLabelText("Começar agora")).toBeDefined();
    expect(screen.getByText("Explorar livros")).toBeDefined();
    expect(screen.queryByLabelText("Já tenho conta")).toBeNull();
    await act(async () => { fireEvent.press(screen.getByText("Explorar livros")); });
    expect(onExplore).toHaveBeenCalledTimes(1);
  });

  it("usa role banner no topo largo para evitar <h1> contendo <h2> do logotipo", async () => {
    const screen = await render(<Welcome onStart={jest.fn()} onSignIn={jest.fn()} />);
    const wideHeader = screen.getByTestId("welcome-wide-header");
    expect(wideHeader.props.role).toBe("banner");
    expect(wideHeader.props.accessibilityRole).toBeUndefined();
    expect(screen.getByRole("header", { name: "Uma boa história" })).toBeDefined();
  });
});

describe("Boas-vindas no site como convite do beta (Spec 108)", () => {
  it("troca Entrar e Criar conta pelo teste do app e oculta Ver na Play Store na Home", async () => {
    const onStart = jest.fn();
    const onSignIn = jest.fn();
    const screen = await render(<Welcome betaInvite onStart={onStart} onSignIn={onSignIn} onTerms={() => {}} />);
    expect(screen.queryByLabelText("Entrar")).toBeNull();
    expect(screen.queryByLabelText("Criar conta")).toBeNull();
    expect(screen.queryByLabelText("Já tenho conta")).toBeNull();
    expect(screen.queryByText("Criar conta")).toBeNull();
    expect(screen.queryByLabelText("Ver na Play Store")).toBeNull();
    await act(async () => { fireEvent.press(screen.getByLabelText("Quero testar")); });
    for (const botao of screen.getAllByLabelText("Quero testar o app")) {
      await act(async () => { fireEvent.press(botao); });
    }
    expect(onStart).toHaveBeenCalledTimes(3);
    expect(onSignIn).not.toHaveBeenCalled();
  });
});
