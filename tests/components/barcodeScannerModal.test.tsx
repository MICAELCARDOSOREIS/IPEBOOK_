import { act, fireEvent, render } from "@testing-library/react-native";
import * as Linking from "expo-linking";
import { BarcodeScannerModal } from "@/view/components/BarcodeScannerModal";

const mockRequestPermission = jest.fn().mockResolvedValue({ granted: true, status: "granted" });
let mockPermission: { granted: boolean; canAskAgain: boolean; status: string } | null = {
  granted: true,
  canAskAgain: true,
  status: "granted",
};

jest.mock("expo-camera", () => ({
  useCameraPermissions: () => [mockPermission, mockRequestPermission],
  CameraView: (props: any) => {
    const ReactRuntime = require("react") as typeof import("react");
    return ReactRuntime.createElement("CameraView", { testID: "mock-camera-view", ...props });
  },
}));

describe("BarcodeScannerModal (Spec 059 / ADR 0042)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPermission = { granted: true, canAskAgain: true, status: "granted" };
  });

  it("não renderiza conteúdo quando visible=false", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={false} onClose={jest.fn()} onScan={jest.fn()} />,
      );
    });
    expect(screen.queryByText("Escanear ISBN")).toBeNull();
  });

  it("exibe mensagem de carregamento quando a permissão ainda é null", async () => {
    mockPermission = null;
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={jest.fn()} onScan={jest.fn()} />,
      );
    });
    expect(screen.getByText("Iniciando câmera...")).toBeDefined();
  });

  it("exibe solicitação de permissão quando permissão de câmera for negada", async () => {
    mockPermission = { granted: false, canAskAgain: true, status: "denied" };
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={jest.fn()} onScan={jest.fn()} />,
      );
    });

    expect(screen.getByText("Permissão de Câmera Necessária")).toBeDefined();
    expect(screen.getByLabelText("Solicitar permissão de câmera")).toBeDefined();
    expect(screen.getByLabelText("Fechar e digitar ISBN manualmente")).toBeDefined();
  });

  it("chama requestPermission ao tocar em 'Permitir Câmera'", async () => {
    mockPermission = { granted: false, canAskAgain: true, status: "denied" };
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={jest.fn()} onScan={jest.fn()} />,
      );
    });

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Solicitar permissão de câmera"));
    });
    expect(mockRequestPermission).toHaveBeenCalled();
  });

  it("abre os Ajustes do iPhone se a câmera estiver bloqueada", async () => {
    mockPermission = { granted: false, canAskAgain: false, status: "denied" };
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    try {
      const screen = await render(<BarcodeScannerModal visible onClose={jest.fn()} onScan={jest.fn()} />);
      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "Abrir Ajustes" }));
      });
      expect(openSettings).toHaveBeenCalledTimes(1);
      expect(mockRequestPermission).not.toHaveBeenCalled();
    } finally {
      openSettings.mockRestore();
    }
  });

  it("chama onClose ao tocar em 'Digitar ISBN Manualmente' ou no botão fechar", async () => {
    mockPermission = { granted: false, canAskAgain: true, status: "denied" };
    const onClose = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={onClose} onScan={jest.fn()} />,
      );
    });

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Fechar e digitar ISBN manualmente"));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Fechar leitor de código de barras"));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("renderiza a câmera e dispara onScan e onClose quando um código é detectado", async () => {
    const onScan = jest.fn();
    const onClose = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={onClose} onScan={onScan} />,
      );
    });

    const cameraView = screen.getByTestId("mock-camera-view");
    expect(cameraView).toBeDefined();

    await act(async () => {
      cameraView.props.onBarcodeScanned({ data: "9788535914849" });
    });

    expect(onScan).toHaveBeenCalledWith("9788535914849");
    expect(onClose).toHaveBeenCalledTimes(1);

    // Tentativa subsequente não deve disparar novamente
    await act(async () => {
      cameraView.props.onBarcodeScanned?.({ data: "9788535914849" });
    });
    expect(onScan).toHaveBeenCalledTimes(1);
  });

  it("exibe aviso amigável quando a câmera falha ao iniciar no dispositivo (onMountError)", async () => {
    const onClose = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <BarcodeScannerModal visible={true} onClose={onClose} onScan={jest.fn()} />,
      );
    });

    const cameraView = screen.getByTestId("mock-camera-view");
    await act(async () => {
      cameraView.props.onMountError?.({ message: "Requested device not found" });
    });

    expect(screen.getByText("Câmera Indisponível")).toBeDefined();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Fechar e digitar ISBN manualmente"));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
