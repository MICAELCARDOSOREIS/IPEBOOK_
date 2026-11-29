
import { act, fireEvent, render } from "@testing-library/react-native";
// @ts-expect-error Exportado pelo mock de react-native
import { AccessibilityInfo, Platform, StyleSheet, __emitKeyboardEvent } from "react-native";
import * as GlassEffect from "expo-glass-effect";
import { ProposalSheet } from "@/view/listings/ProposalSheet";
import { ThemeProvider } from "@/view/theme/ThemeProvider";
import type { Book } from "@/model/entities/book";

describe("ProposalSheet (Spec 113)", () => {
  const targetTradeBook: Book = {
    id: "b1",
    title: "Grande Sertão: Veredas",
    author: "Guimarães Rosa",
    ownerId: "other-user",
    modality: "trade",
    status: "available",
  };

  const targetSaleBook: Book = {
    ...targetTradeBook,
    id: "b2",
    title: "Capitães da Areia",
    author: "Jorge Amado",
    modality: "sale",
    price: 30,
  };

  const userBooks: Book[] = [
    {
      id: "ub1",
      title: "Dom Casmurro",
      author: "Machado de Assis",
      ownerId: "my-user",
      modality: "trade",
      status: "available",
    },
    {
      id: "ub2",
      title: "O Alquimista",
      author: "Paulo Coelho",
      ownerId: "my-user",
      modality: "trade",
      status: "available",
    },
  ];

  it("renderiza cabeçalho e campo de mensagem para livro de venda/doação", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetSaleBook}
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    expect(screen.getByRole("header", { name: "Solicitar Negociação" })).toBeDefined();
    expect(screen.getByText("R$ 30,00")).toBeDefined();
    expect(screen.getByText("Mensagem para quem anunciou (opcional)")).toBeDefined();
    const input = screen.getByLabelText("Mensagem inicial da proposta");
    expect(input.props.placeholder).not.toMatch(/opcional/i);
    const inputStyle = StyleSheet.flatten(input.props.style);
    expect(inputStyle.fontSize).toBeGreaterThanOrEqual(16);
    expect(screen.queryByText(/oferecer um livro/i)).toBeNull();
  });

  it("mantém a mensagem digitada e bloqueia apenas o envio durante a desconexão", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    const form = (submitDisabled: boolean) => (
      <ThemeProvider>
        <ProposalSheet visible targetBook={targetSaleBook} onClose={onClose} onSubmit={onSubmit} submitDisabled={submitDisabled} />
      </ThemeProvider>
    );

    const screen = await render(form(false));
    await fireEvent.changeText(screen.getByLabelText("Mensagem inicial da proposta"), "Posso buscar amanhã?");
    await screen.rerender(form(true));
    const submit = screen.getByRole("button", { name: "Confirmar interesse" });
    expect(submit).toBeDisabled();
    await fireEvent.press(submit);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled();
    expect(screen.getByDisplayValue("Posso buscar amanhã?")).toBeDefined();

    await screen.rerender(form(false));
    await fireEvent.press(screen.getByRole("button", { name: "Confirmar interesse" }));
    expect(onSubmit).toHaveBeenCalledWith({ initialMessage: "Posso buscar amanhã?", offeredBookId: undefined });
  });

  it("renderiza opções de livros do usuário quando o anúncio é de troca", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            userBooks={userBooks}
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    expect(screen.getByRole("header", { name: "Proposta de Troca" })).toBeDefined();
    expect(screen.getByText(/oferecer um livro/i)).toBeDefined();
    expect(screen.getByText("Dom Casmurro")).toBeDefined();
    expect(screen.getByText("O Alquimista")).toBeDefined();
  });

  it("mostra loading de livros quando loadingBooks for true", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            loadingBooks={true}
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    expect(screen.getByText("Carregando seus livros…")).toBeDefined();
  });

  it("mostra mensagem informativa quando o usuário não tiver livros disponíveis para troca", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            userBooks={[]}
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    expect(
      screen.getByText(/você não tem livros disponíveis cadastrados para oferecer agora/i),
    ).toBeDefined();
  });

  it("exibe mensagem de erro quando repassada via prop error", async () => {
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            error="Erro ao processar a proposta."
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    expect(screen.getByText("Erro ao processar a proposta.")).toBeDefined();
  });

  it("permite selecionar e desmarcar livro de troca voltando para nenhum específico", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            userBooks={userBooks}
            onSubmit={onSubmit}
          />
        </ThemeProvider>,
      );
    });

    // Seleciona livro
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Oferecer Dom Casmurro"));
    });

    // Desmarca voltando para nenhum livro específico
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Nenhum livro de troca"));
    });

    // Submete proposta
    const submitBtn = screen.getByRole("button", { name: "Enviar proposta de troca" });
    await act(async () => {
      fireEvent.press(submitBtn);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      initialMessage: undefined,
      offeredBookId: undefined,
    });
  });

  it("envia mensagem e livro selecionado no onSubmit", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetTradeBook}
            userBooks={userBooks}
            onSubmit={onSubmit}
          />
        </ThemeProvider>,
      );
    });

    // Digita mensagem
    const input = screen.getByLabelText("Mensagem inicial da proposta");
    await act(async () => {
      fireEvent.changeText(input, "Olá, tenho interesse e posso encontrar amanhã na praça.");
    });

    // Seleciona livro
    const bookOption = screen.getByLabelText("Oferecer Dom Casmurro");
    await act(async () => {
      fireEvent.press(bookOption);
    });

    // Submete proposta
    const submitBtn = screen.getByRole("button", { name: "Enviar proposta de troca" });
    await act(async () => {
      fireEvent.press(submitBtn);
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      initialMessage: "Olá, tenho interesse e posso encontrar amanhã na praça.",
      offeredBookId: "ub1",
    });
  });

  it("aciona onClose ao clicar em Cancelar ou no botão fechar do topo", async () => {
    const onClose = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={onClose}
            targetBook={targetSaleBook}
            onSubmit={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    const cancelBtn = screen.getByRole("button", { name: "Cancelar" });
    await act(async () => {
      fireEvent.press(cancelBtn);
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    const closeBtn = screen.getByRole("button", { name: "Fechar" });
    await act(async () => {
      fireEvent.press(closeBtn);
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("desvia a folha acima do teclado no Android quando keyboardDidShow dispara", async () => {
    const originalPlatform = Platform.OS;
    Platform.OS = "android";
    try {
      let screen!: Awaited<ReturnType<typeof render>>;
      await act(async () => {
        screen = await render(
          <ThemeProvider>
            <ProposalSheet
              visible={true}
              onClose={jest.fn()}
              targetBook={targetSaleBook}
              onSubmit={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      const readPaddingBottom = () => {
        const estilo = StyleSheet.flatten(screen.getByTestId("proposal-sheet-scrim").props.style);
        return estilo.paddingBottom?.__getValue?.() ?? 0;
      };

      expect(readPaddingBottom()).toBe(0);
      __emitKeyboardEvent("keyboardDidShow", 310);
      expect(readPaddingBottom()).toBe(310);
      __emitKeyboardEvent("keyboardDidHide", undefined);
      expect(readPaddingBottom()).toBe(0);
    } finally {
      Platform.OS = originalPlatform;
    }
  });

  it("preenche a mensagem em um toque com as sugestões rápidas da modalidade", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <ThemeProvider>
          <ProposalSheet
            visible={true}
            onClose={jest.fn()}
            targetBook={targetSaleBook}
            onSubmit={onSubmit}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Sugestão rápida: Ainda está disponível?" }));
    });
    expect(screen.getByDisplayValue("Ainda está disponível?")).toBeDefined();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Confirmar interesse" }));
    });
    expect(onSubmit).toHaveBeenCalledWith({
      initialMessage: "Ainda está disponível?",
      offeredBookId: undefined,
    });
  });

  it("aplica Liquid Glass nativo na folha, botão fechar e chips no iPhone e respeita Reduzir Transparência", async () => {
    const originalPlatform = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    jest.mocked(GlassEffect.isLiquidGlassAvailable).mockReturnValue(true);
    jest.mocked(GlassEffect.isGlassEffectAPIAvailable).mockReturnValue(true);
    const transparency = jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);

    try {
      let glassScreen!: Awaited<ReturnType<typeof render>>;
      await act(async () => {
        glassScreen = await render(
          <ThemeProvider>
            <ProposalSheet
              visible={true}
              onClose={jest.fn()}
              targetBook={targetTradeBook}
              userBooks={userBooks}
              onSubmit={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      expect(glassScreen.getByTestId("modal-ios-glass", { includeHiddenElements: true })).toBeDefined();
      expect(glassScreen.getByTestId("proposal-sheet-close-glass", { includeHiddenElements: true })).toBeDefined();
      expect(glassScreen.getAllByTestId("proposal-sheet-chip-glass", { includeHiddenElements: true })).toHaveLength(3);

      transparency.mockResolvedValue(true);
      let opaqueScreen!: Awaited<ReturnType<typeof render>>;
      await act(async () => {
        opaqueScreen = await render(
          <ThemeProvider>
            <ProposalSheet
              visible={true}
              onClose={jest.fn()}
              targetBook={targetTradeBook}
              userBooks={userBooks}
              onSubmit={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      expect(opaqueScreen.queryByTestId("modal-ios-glass", { includeHiddenElements: true })).toBeNull();
      expect(opaqueScreen.queryByTestId("proposal-sheet-close-glass", { includeHiddenElements: true })).toBeNull();
      expect(opaqueScreen.queryAllByTestId("proposal-sheet-chip-glass", { includeHiddenElements: true })).toHaveLength(0);
    } finally {
      transparency.mockRestore();
      Object.defineProperty(Platform, "OS", { value: originalPlatform, configurable: true });
    }
  });
});
