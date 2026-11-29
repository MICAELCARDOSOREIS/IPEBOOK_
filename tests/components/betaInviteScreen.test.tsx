import { act, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { MemoryBetaTesterDataSource } from "@/infra/datasources/memoryBetaTesterDataSource";
import { BetaSignupUseCases } from "@/usecase/betaSignupUseCases";
import { BetaInviteScreen } from "@/view/beta/betaInviteScreen";
import { colors } from "@/view/tokens";
import { useBetaSignupViewModel } from "@/viewmodel/useBetaSignupViewModel";

function Harness({ dataSource, onOpenStore }: { dataSource: MemoryBetaTesterDataSource; onOpenStore: () => void }) {
  const [state, actions] = useBetaSignupViewModel(new BetaSignupUseCases(dataSource));
  return <BetaInviteScreen state={state} actions={actions} onOpenStore={onOpenStore} />;
}

async function renderScreen() {
  const dataSource = new MemoryBetaTesterDataSource();
  const onOpenStore = jest.fn();
  let screen!: Awaited<ReturnType<typeof render>>;
  await act(async () => {
    screen = await render(<Harness dataSource={dataSource} onOpenStore={onOpenStore} />);
  });
  return { screen, dataSource, onOpenStore };
}

describe("BetaInviteScreen (Spec 108)", () => {
  it("abre a Play Store pelo botão", async () => {
    const { screen, onOpenStore } = await renderScreen();
    await act(async () => { fireEvent.press(screen.getByText("Ver o IpêBook na Play Store")); });
    expect(onOpenStore).toHaveBeenCalledTimes(1);
  });

  it("exibe explicação sobre o uso do Gmail, prazo de liberação e não mostra Continuar com Google", async () => {
    const { screen } = await renderScreen();
    expect(screen.getByText("Por que pedimos seu Gmail e quando libera?")).toBeDefined();
    expect(screen.getByText(/Quando fica liberado\? \(até 24 horas\)/i)).toBeDefined();
    expect(screen.getByText(/Como baixar depois da liberação\?/i)).toBeDefined();
    expect(screen.queryByText("Abrir grupo de testadores")).toBeNull();
    expect(screen.queryByText(/na hora/i)).toBeNull();
    expect(screen.queryByText("Continuar com Google")).toBeNull();
  });

  it("mostra o erro quando o e-mail é inválido e não grava", async () => {
    const { screen, dataSource } = await renderScreen();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Gmail"), "sem-arroba"); });
    await act(async () => { fireEvent.press(screen.getByText("Solicitar acesso com este Gmail")); });
    expect(screen.getByText("Informe um e-mail válido.")).toBeDefined();
    expect(dataSource.list()).toHaveLength(0);
  });

  it("grava o Gmail, confirma e permite inscrever outro", async () => {
    const { screen, dataSource } = await renderScreen();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Seu nome (opcional)"), "Ana"); });
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Gmail"), "Ana@Gmail.com"); });
    await act(async () => { fireEvent.press(screen.getByText("Solicitar acesso com este Gmail")); });
    expect(dataSource.list()).toEqual([{ email: "ana@gmail.com", name: "Ana" }]);
    expect(screen.getByText("Inscrição recebida!")).toBeDefined();
    expect(screen.getByText(/ana@gmail\.com/)).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByText("Inscrever outro e-mail")); });
    expect(screen.getByText("Solicitar acesso com este Gmail")).toBeDefined();
  });
});

describe("Destaques da comunidade e ações de loja do beta (Spec 108)", () => {
  it("exibe os cartões de destaque e leva direto para o teste e Play Store após envio do Gmail", async () => {
    const onOpenUrl = jest.fn();
    const onOpenStore = jest.fn();
    const state = { loading: false, error: null, success: true };
    const actions = { submit: jest.fn(), reset: jest.fn() };
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BetaInviteScreen state={state} actions={actions} onOpenUrl={onOpenUrl} onOpenStore={onOpenStore} />,
      );
    });
    expect(screen.getByText("Troca, venda e doação")).toBeDefined();
    expect(screen.getByText("Encontros em Piripiri")).toBeDefined();
    expect(screen.getByText("Leitores fundadores")).toBeDefined();
    expect(StyleSheet.flatten(screen.getByText("Troca, venda e doação").props.style).color).toBe(colors.badge.sale.text);
    expect(StyleSheet.flatten(screen.getByText("Encontros em Piripiri").props.style).color).toBe(colors.badge.trade.text);
    expect(StyleSheet.flatten(screen.getByText("Leitores fundadores").props.style).color).toBe(colors.badge.donation.text);
    expect(screen.queryByText("Entrar no grupo de testadores")).toBeNull();

    await act(async () => { fireEvent.press(screen.getByText("Abrir teste na Play Store")); });
    await act(async () => { fireEvent.press(screen.getByText("Ver o IpêBook na Play Store")); });
    expect(onOpenUrl).toHaveBeenCalledWith("https://play.google.com/apps/testing/com.ipebook.app?hl=pt-BR");
    expect(onOpenStore).toHaveBeenCalledTimes(1);
  });
});

describe("Navegação para a Home a partir do Beta (Spec 108)", () => {
  it("chama onNavigateHome ao clicar no botão 'Início' ou no logotipo", async () => {
    const onNavigateHome = jest.fn();
    const state = { loading: false, error: null, success: false };
    const actions = { submit: jest.fn(), reset: jest.fn() };

    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BetaInviteScreen
          state={state}
          actions={actions}
          onNavigateHome={onNavigateHome}
        />,
      );
    });

    await act(async () => {
      fireEvent.press(screen.getByText("Início"));
    });
    expect(onNavigateHome).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Ir para a página inicial do IpêBook"));
    });
    expect(onNavigateHome).toHaveBeenCalledTimes(2);
  });

  it("abre e fecha o guia visual passo a passo ao tocar no botão de ajuda", async () => {
    const state = { loading: false, error: null, success: false };
    const actions = { submit: jest.fn(), reset: jest.fn() };

    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<BetaInviteScreen state={state} actions={actions} />);
    });

    expect(screen.queryByText("Como liberar e baixar o IpêBook (passo a passo)")).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText("Precisa de ajuda para instalar?"));
    });

    expect(screen.getByText("Como liberar e baixar o IpêBook (passo a passo)")).toBeDefined();
    expect(screen.getByText("Entre no grupo de testadores")).toBeDefined();
    expect(screen.getByText("Confirme sua participação no grupo")).toBeDefined();
    expect(screen.getByText("Torne-se um testador no Google Play")).toBeDefined();
    expect(screen.getByText("Baixe o aplicativo na Play Store")).toBeDefined();

    await act(async () => {
      fireEvent.press(screen.getByText("Ocultar guia de instalação"));
    });
    expect(screen.queryByText("Como liberar e baixar o IpêBook (passo a passo)")).toBeNull();
  });

  it("não exibe alternância de tema escuro para manter consistência com o app", async () => {
    const state = { loading: false, error: null, success: false };
    const actions = { submit: jest.fn(), reset: jest.fn() };

    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<BetaInviteScreen state={state} actions={actions} />);
    });

    expect(screen.queryByLabelText("Usar tema escuro")).toBeNull();
    expect(screen.queryByLabelText("Usar tema claro")).toBeNull();
  });
});
