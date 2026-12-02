import { cleanup, fireEvent, render } from "@testing-library/react-native";
import React from "react";
// @ts-expect-error Exportado pelo mock de react-native
import { __emitKeyboardEvent, Platform, StyleSheet } from "react-native";
import { NeighborhoodSelectorModal } from "@/view/components/NeighborhoodSelectorModal";

describe("NeighborhoodSelectorModal (Spec 067 / ADR 0050)", () => {
  afterEach(() => {
    cleanup();
  });

  it("não renderiza conteúdo quando visible é falso", async () => {
    const { queryByText } = await render(
      <NeighborhoodSelectorModal
        visible={false}
        currentNeighborhood="all"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    expect(queryByText("Filtrar por cidade")).toBeNull();
  });

  it("renderiza as cidades atendidas (Piripiri e Batalha) e a opção 'Todas as cidades' quando visível", async () => {
    const { getByText, getByLabelText } = await render(
      <NeighborhoodSelectorModal
        visible={true}
        currentNeighborhood="all"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    expect(getByText("Filtrar por cidade")).toBeDefined();
    expect(getByLabelText("Selecionar todas as cidades")).toBeDefined();
    expect(getByLabelText("Selecionar cidade Piripiri")).toBeDefined();
    expect(getByLabelText("Selecionar cidade Batalha")).toBeDefined();
  });

  it("filtra a lista de cidades ao digitar no campo de busca", async () => {
    const { getByPlaceholderText, getByLabelText, queryByLabelText } = await render(
      <NeighborhoodSelectorModal
        visible={true}
        currentNeighborhood="all"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    const input = getByPlaceholderText("Buscar cidade");
    await React.act(async () => {
      fireEvent.changeText(input, "batalha");
    });

    expect(getByLabelText("Selecionar cidade Batalha")).toBeDefined();
    expect(queryByLabelText("Selecionar cidade Piripiri")).toBeNull();
  });

  it("chama onSelect ao tocar em uma cidade", async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const { getByLabelText } = await render(
      <NeighborhoodSelectorModal
        visible={true}
        currentNeighborhood="all"
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    const batalhaBtn = getByLabelText("Selecionar cidade Batalha");
    fireEvent.press(batalhaBtn);

    expect(onSelect).toHaveBeenCalledWith("Batalha");
  });

  it("chama onClose ao tocar no botão fechar", async () => {
    const onClose = jest.fn();
    const { getByLabelText } = await render(
      <NeighborhoodSelectorModal
        visible={true}
        currentNeighborhood="all"
        onSelect={jest.fn()}
        onClose={onClose}
      />,
    );

    const closeBtn = getByLabelText("Fechar seletor de locais");
    fireEvent.press(closeBtn);

    expect(onClose).toHaveBeenCalled();
  });

  it("desvia a lista de locais acima do teclado no Android quando keyboardDidShow dispara", async () => {
    const originalPlatform = Platform.OS;
    Platform.OS = "android";
    try {
      const { getByTestId } = await render(
        <NeighborhoodSelectorModal
          visible={true}
          currentNeighborhood="all"
          onSelect={jest.fn()}
          onClose={jest.fn()}
        />,
      );

      const readPaddingBottom = () => {
        const estilo = StyleSheet.flatten(getByTestId("neighborhood-selector-scrim").props.style);
        return estilo.paddingBottom?.__getValue?.() ?? 0;
      };

      expect(readPaddingBottom()).toBe(0);
      await React.act(async () => {
        __emitKeyboardEvent("keyboardDidShow", 300);
      });
      expect(readPaddingBottom()).toBe(300);
      await React.act(async () => {
        __emitKeyboardEvent("keyboardDidHide", undefined);
      });
      expect(readPaddingBottom()).toBe(0);
    } finally {
      Platform.OS = originalPlatform;
    }
  });
});
