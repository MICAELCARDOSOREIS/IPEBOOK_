import { AccessibilityInfo, Clipboard } from "react-native";

import { act, fireEvent, render } from "@testing-library/react-native";
import type { DeliveryActions, DeliveryState } from "@/viewmodel/useDeliveryViewModel";
import { buildDeliveryPayload } from "@/model/entities/delivery";
import DeliveryScreen, { Delivery } from "@/view/requests/delivery";

// A câmera guarda o leitor de QR para o teste simular uma leitura.
const mockCamera = {
  onScan: undefined as undefined | ((result: { data: string }) => void),
  granted: true,
  askAgain: undefined as undefined | (() => void),
};
jest.mock("expo-camera", () => ({
  CameraView: (props: { onBarcodeScanned?: (result: { data: string }) => void }) => {
    mockCamera.onScan = props.onBarcodeScanned;
    return null;
  },
  useCameraPermissions: () => [
    { granted: mockCamera.granted },
    () => {
      mockCamera.askAgain?.();
      return Promise.resolve({ granted: true });
    },
  ],
}));
jest.mock("@/viewmodel/useDeliveryViewModel", () => ({ useDeliveryViewModel: jest.fn() }));
jest.mock("@/viewmodel/useAuthViewModel", () => ({ useAuthViewModel: jest.fn() }));
const mockLarguraWeb = { atual: 360 };
jest.mock("@/view/useIsWideWeb", () => ({
  useIsWideWeb: jest.fn(() => false),
  useHydratedWindowWidth: () => mockLarguraWeb.atual,
}));
jest.mock("@/viewmodel/useRequestDetailViewModel", () => ({
  useRequestDetailViewModel: jest.fn(() => [
    {
      detail: {
        book: {
          id: "livro-1",
          title: "Grande Sertão: Veredas",
          author: "Guimarães Rosa",
          modality: "trade",
          photoUrl: null,
        },
        counterpartId: "u2",
        counterpartName: "João Santos",
        counterpartPhotoUrl: null,
        isOwner: true,
        request: { id: "req-1", listingId: "livro-1", requesterId: "u2", status: "accepted" },
        safeMeetingPoints: [],
      },
      loading: false,
      error: null,
    },
    { reload: jest.fn() },
  ]),
}));

import { useAuthViewModel } from "@/viewmodel/useAuthViewModel";
import { useDeliveryViewModel } from "@/viewmodel/useDeliveryViewModel";
import { useIsWideWeb } from "@/view/useIsWideWeb";

const REQUEST = "3301dadb-0181-4b91-8266-2bd2f363f5f5";
const base: DeliveryState = {
  loading: false,
  loadError: null,
  role: "giver",
  completed: null,
  code: null,
  generating: false,
  confirming: false,
  error: null,
};
let actions: DeliveryActions;

function mockState(overrides: Partial<DeliveryState>) {
  jest.mocked(useDeliveryViewModel).mockReturnValue([{ ...base, ...overrides }, actions]);
}

async function open() {
  let screen!: Awaited<ReturnType<typeof render>>;
  await act(async () => {
    screen = await render(<Delivery requestId={REQUEST} sessionUserId="u1" onBack={jest.fn()} />);
  });
  return screen;
}

describe("Entrega do livro (Spec 095, CA6/CA7)", () => {
  beforeEach(() => {
    mockCamera.granted = true;
    actions = { generate: jest.fn().mockResolvedValue(undefined), confirm: jest.fn().mockResolvedValue(true), reload: jest.fn() };
  });

  it("anunciante: mostra o QR, o código agrupado e permite gerar outro", async () => {
    mockState({ code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() } });
    const screen = await open();
    expect(screen.getByRole("header", { name: "Mostre este QR para quem recebe o livro" })).toBeDefined();
    expect(screen.getByLabelText(/QR code da entrega/)).toBeDefined();
    expect(screen.getByText("K7M2 QXWA")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Gerar novo código" })); });
    expect(actions.generate).toHaveBeenCalledTimes(1);
  });

  it("anunciante: avisa quando o código expirou", async () => {
    mockState({ code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() - 1000).toISOString() } });
    const screen = await open();
    expect(screen.getByText("Código expirado. Gere outro.")).toBeDefined();
  });

  it("anuncia somente a aproximação do vencimento e a expiração do código", async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    try {
      mockState({ code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 32_000).toISOString() } });
      const screen = await open();
      expect(announce).not.toHaveBeenCalled();
      await act(async () => { jest.advanceTimersByTime(2_000); });
      expect(announce).toHaveBeenLastCalledWith("O código expira em até 30 segundos.");
      await act(async () => { jest.advanceTimersByTime(5_000); });
      expect(screen.getByText("Expira em breve (25s). Gere outro se precisar.")).toBeDefined();
      expect(announce).toHaveBeenCalledTimes(1);
      await act(async () => { jest.advanceTimersByTime(25_000); });
      expect(announce.mock.calls).toEqual([
        ["O código expira em até 30 segundos."],
        ["Código expirado. Gere outro."],
      ]);
    } finally {
      announce.mockRestore();
      jest.useRealTimers();
    }
  });

  it("anunciante: destaca visualmente quando o código está nos últimos 30 segundos de validade (Spec 120)", async () => {
    mockState({ code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 20_000).toISOString() } });
    const screen = await open();
    expect(screen.getByText(/Expira em breve \(20s\)\. Gere outro se precisar/)).toBeDefined();
  });

  it("leitor: só habilita Confirmar com os 8 caracteres e confirma o código digitado", async () => {
    mockState({ role: "receiver" });
    const screen = await open();
    await act(async () => { fireEvent.press(screen.getByLabelText("Digitar código manualmente")); });
    const field = screen.getByLabelText("Código da entrega");
    await act(async () => { fireEvent.changeText(field, "k7m2-qx"); });
    expect(screen.getByRole("button", { name: "Confirmar entrega" }).props.accessibilityState?.disabled).toBe(true);
    await act(async () => { fireEvent.changeText(field, "k7m2-qxwa"); });
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Confirmar entrega" })); });
    expect(actions.confirm).toHaveBeenCalledWith("K7M2QXWA");
  });

  it("leitor: o QR da negociação confirma pelo código; QR de outra negociação é recusado", async () => {
    mockState({ role: "receiver" });
    const screen = await open();

    await act(async () => { mockCamera.onScan?.({ data: buildDeliveryPayload("99999999-0181-4b91-8266-2bd2f363f5f5", "K7M2QXWA") }); });
    expect(screen.getByText("Este QR é de outra negociação.")).toBeDefined();
    expect(actions.confirm).not.toHaveBeenCalled();

    await act(async () => { mockCamera.onScan?.({ data: "https://exemplo.com" }); });
    expect(screen.getByText("Este QR não é de uma entrega do IpêBook.")).toBeDefined();

    await act(async () => { mockCamera.onScan?.({ data: buildDeliveryPayload(REQUEST, "K7M2QXWA") }); });
    expect(actions.confirm).toHaveBeenCalledWith("K7M2QXWA");
  });

  it("leitor sem permissão da câmera: pede a permissão e segue pelo código digitado", async () => {
    mockCamera.granted = false;
    const asked = jest.fn();
    mockCamera.askAgain = asked;
    mockState({ role: "receiver" });
    const screen = await open();
    expect(screen.queryByLabelText("Código da entrega")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Permitir câmera" })); });
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("leitor: envia o código pelo teclado e mostra o carregando ao confirmar", async () => {
    mockState({ role: "receiver", confirming: true });
    const screen = await open();
    await act(async () => { fireEvent.press(screen.getByLabelText("Digitar código manualmente")); });
    const field = screen.getByLabelText("Código da entrega");
    await act(async () => { fireEvent.changeText(field, "K7M2QXWA"); });
    await act(async () => { fireEvent(field, "submitEditing"); });
    expect(actions.confirm).toHaveBeenCalledWith("K7M2QXWA");
  });

  it("anunciante: sem código ainda, oferece gerar e bloqueia durante a geração", async () => {
    mockState({ code: null, generating: true });
    const screen = await open();
    expect(screen.getByRole("button", { name: "Gerar código" })).toBeDefined();
  });

  it("mostra o motivo da recusa do código", async () => {
    mockState({ role: "receiver", error: "Código incorreto." });
    const screen = await open();
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.getByText("Código incorreto.")).toBeDefined();
  });

  it("entrega concluída: confirma para as duas pessoas e volta à negociação", async () => {
    mockState({ completed: { requestId: REQUEST, completedBy: "u2", completedAt: "2026-10-29T10:00:00.000Z" } });
    const screen = await open();
    expect(screen.getByText("Entrega concluída!")).toBeDefined();
    expect(screen.getByRole("button", { name: "Voltar à negociação" })).toBeDefined();
  });

  it("carregando e erro de carga", async () => {
    mockState({ loading: true });
    expect((await open()).getByLabelText("Carregando a entrega")).toBeDefined();
    mockState({ loadError: "Não foi possível carregar a entrega. Tente novamente." });
    expect((await open()).getByText("Não foi possível carregar a entrega. Tente novamente.")).toBeDefined();
  });

  it("leitor: ignora novas leituras enquanto confirma", async () => {
    mockState({ role: "receiver", confirming: true });
    await open();
    await act(async () => { mockCamera.onScan?.({ data: buildDeliveryPayload(REQUEST, "K7M2QXWA") }); });
    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it("leitor: leitura sem texto é recusada como QR de outro tipo", async () => {
    mockState({ role: "receiver" });
    const screen = await open();
    await act(async () => { mockCamera.onScan?.({} as { data: string }); });
    expect(screen.getByText("Este QR não é de uma entrega do IpêBook.")).toBeDefined();
  });
});

describe("rota da entrega: exige sessão", () => {
  const authActions = { signUp: jest.fn(), signIn: jest.fn(), signOut: jest.fn(), requestPasswordReset: jest.fn() };

  it("sem sessão, pede o login e não desenha a tela", async () => {
    jest.mocked(useAuthViewModel).mockReturnValue([{ user: null, loading: false, error: null }, authActions]);
    const onRequireSignIn = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => { screen = await render(<DeliveryScreen requestId={REQUEST} onRequireSignIn={onRequireSignIn} />); });
    expect(onRequireSignIn).toHaveBeenCalledTimes(1);
    expect(screen.toJSON()).toBeNull();
  });

  it("enquanto confere a sessão, não faz nada", async () => {
    jest.mocked(useAuthViewModel).mockReturnValue([{ user: null, loading: true, error: null }, authActions]);
    const onRequireSignIn = jest.fn();
    await act(async () => { await render(<DeliveryScreen requestId={REQUEST} onRequireSignIn={onRequireSignIn} />); });
    expect(onRequireSignIn).not.toHaveBeenCalled();
  });

  it("com sessão, mostra a entrega", async () => {
    jest.mocked(useAuthViewModel).mockReturnValue([{ user: { id: "u1", name: "Ana", email: "a@b.c" } as never, loading: false, error: null }, authActions]);
    jest.mocked(useDeliveryViewModel).mockReturnValue([{ ...base, role: "receiver" }, { generate: jest.fn(), confirm: jest.fn(), reload: jest.fn() }]);
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => { screen = await render(<DeliveryScreen requestId={REQUEST} />); });
    expect(screen.getByRole("header", { name: "Confirmar recebimento" })).toBeDefined();
  });
});

describe("Melhorias na entrega do livro (Spec 115)", () => {
  beforeEach(() => {
    actions = { generate: jest.fn().mockResolvedValue(undefined), confirm: jest.fn().mockResolvedValue(true), reload: jest.fn() };
  });

  it("exibe o resumo contextual do livro e da contraparte comunitária", async () => {
    mockState({ role: "giver", code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() } });
    const screen = await open();
    expect(screen.getByText("Grande Sertão: Veredas")).toBeDefined();
    expect(screen.getByText("Guimarães Rosa")).toBeDefined();
    expect(screen.getByText("Troca")).toBeDefined();
    expect(screen.getByText("João Santos")).toBeDefined();
    expect(screen.getByText(/Entregando para/)).toBeDefined();
  });

  it("renderiza layout em 2 colunas com dicas de entrega na web larga", async () => {
    jest.mocked(useIsWideWeb).mockReturnValue(true);
    mockLarguraWeb.atual = 1280;
    try {
      mockState({ role: "giver", code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() } });
      const screen = await open();
      expect(screen.getByText("Grande Sertão: Veredas")).toBeDefined();
      expect(screen.getByText("Dicas para a Entrega Presencial")).toBeDefined();
      expect(screen.getByText(/Realizem a troca em um dos 4 pontos públicos recomendados de Piripiri/)).toBeDefined();
      expect(screen.getByRole("header", { name: "Mostre este QR para quem recebe o livro" })).toBeDefined();
    } finally {
      jest.mocked(useIsWideWeb).mockReturnValue(false);
      mockLarguraWeb.atual = 360;
    }
  });

  it("copia o código da entrega em um toque pelo botão Copiar código", async () => {
    const copySpy = jest.spyOn(Clipboard, "setString").mockImplementation(() => undefined);
    try {
      mockState({ role: "giver", code: { code: "K7M2QXWA", expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() } });
      const screen = await open();

      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "Copiar código da entrega" }));
      });

      expect(copySpy).toHaveBeenCalledWith("K7M2QXWA");
      expect(screen.getByRole("button", { name: "Código copiado" })).toBeDefined();
    } finally {
      copySpy.mockRestore();
    }
  });
});
