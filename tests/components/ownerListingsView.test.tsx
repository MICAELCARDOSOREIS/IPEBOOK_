import { cleanup, fireEvent, render } from "@testing-library/react-native";
import type { Book } from "@/model/entities/book";
import {
  filterOwnerListings,
  type OwnerListingFilter,
  type OwnerListingsActions,
  type OwnerListingsState,
} from "@/viewmodel/useOwnerListingsViewModel";

jest.mock("@/viewmodel/useOwnerListingsViewModel", () => {
  const actual = jest.requireActual<typeof import("@/viewmodel/useOwnerListingsViewModel")>(
    "@/viewmodel/useOwnerListingsViewModel",
  );
  return {
    ...actual,
    useOwnerListingsViewModel: jest.fn(),
  };
});

import { OwnerListings } from "@/view/listings/ownerListings";
import { useOwnerListingsViewModel } from "@/viewmodel/useOwnerListingsViewModel";

const mockedUseOwnerListingsViewModel = jest.mocked(useOwnerListingsViewModel);

const books: Book[] = [
  {
    id: "venda",
    title: "Dom Casmurro",
    author: "Machado de Assis",
    ownerId: "ana",
    modality: "sale",
    price: 20,
    status: "available",
  },
  {
    id: "troca",
    title: "O Alquimista",
    author: "Paulo Coelho",
    ownerId: "ana",
    modality: "trade",
    status: "available",
  },
  {
    id: "doacao",
    title: "Iracema",
    author: "José de Alencar",
    ownerId: "ana",
    modality: "donation",
    status: "available",
  },
  {
    id: "box",
    title: "Trilogia Fundamentos",
    author: "Asimov",
    ownerId: "ana",
    modality: "sale",
    price: 95,
    isBox: true,
    boxVolumesCount: 3,
    status: "available",
  },
];

function stateWith(
  overrides: Partial<OwnerListingsState> = {},
  actionOverrides: Partial<OwnerListingsActions> = {},
): [OwnerListingsState, OwnerListingsActions] {
  const baseBooks = overrides.books ?? [];
  const query = overrides.query ?? "";
  const filter: OwnerListingFilter = overrides.filter ?? "all";
  return [
    {
      books: baseBooks,
      filteredBooks: overrides.filteredBooks ?? filterOwnerListings(baseBooks, query, filter),
      query,
      filter,
      loading: false,
      error: null,
      ...overrides,
    },
    {
      setQuery: jest.fn(),
      setFilter: jest.fn(),
      clearFilters: jest.fn(),
      reload: jest.fn(),
      ...actionOverrides,
    },
  ];
}

describe("OwnerListings (perfil público e vitrine de sebo — Spec 146)", () => {
  afterEach(() => {
    cleanup();
  });

  it("lista os anúncios publicados da pessoa, com contagem e modalidades", async () => {
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books: books.slice(0, 3) }));
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Ana Paula" />);

    expect(screen.getByText("Anúncios de Ana Paula (3)")).toBeDefined();
    expect(screen.getByText("Dom Casmurro")).toBeDefined();
    expect(screen.getByText("R$ 20,00")).toBeDefined();
    expect(screen.getByText("Para trocar")).toBeDefined();
    expect(screen.getByText("Gratuito")).toBeDefined();
    expect(screen.getAllByText("Disponível").length).toBe(3);
    expect(screen.getAllByText("Piripiri").length).toBe(3);
  });

  it("exibe título de Acervo, selo Box e aciona busca e filtros no modo sebo", async () => {
    const setQuery = jest.fn();
    const setFilter = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(
      stateWith({ books }, { setQuery, setFilter }),
    );
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);

    expect(screen.getByText("Acervo de Milena Books (4)")).toBeDefined();
    expect(screen.getByText("Box · 3")).toBeDefined();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar título ou autor neste sebo"), "Dom");
    await fireEvent.press(screen.getByLabelText("Boxes"));
    expect(setQuery).toHaveBeenCalledWith("Dom");
    expect(setFilter).toHaveBeenCalledWith("box");
  });

  it("mostra estado vazio orientativo quando o filtro não encontra resultados e permite limpar", async () => {
    const clearFilters = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(
      stateWith({ books, query: "Inexistente", filteredBooks: [] }, { clearFilters }),
    );
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);

    expect(screen.getByTestId("owner-listings-filter-empty")).toBeDefined();
    await fireEvent.press(screen.getByLabelText("Mostrar todos os livros"));
    expect(clearFilters).toHaveBeenCalledTimes(1);
  });

  it("aciona onOpenBook com o id do livro tocado", async () => {
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books: books.slice(0, 3) }));
    const onOpenBook = jest.fn();
    const screen = await render(
      <OwnerListings ownerId="ana" ownerName="Ana Paula" onOpenBook={onOpenBook} />,
    );

    await fireEvent.press(screen.getByLabelText("Ver Dom Casmurro"));
    expect(onOpenBook).toHaveBeenCalledWith("venda");
  });

  it("não renderiza durante o carregamento", async () => {
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ loading: true, books }));
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Ana Paula" />);

    expect(screen.queryByTestId("owner-listings")).toBeNull();
  });

  it("não renderiza quando a pessoa não tem anúncios publicados", async () => {
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books: [] }));
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Ana Paula" />);

    expect(screen.queryByTestId("owner-listings")).toBeNull();
  });

  it("mostra o erro com tentativa nova em vez de esconder a seção", async () => {
    const reload = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(
      stateWith({ books: [], error: "Não foi possível carregar os anúncios." }, { reload }),
    );
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Ana Paula" />);

    expect(screen.getByTestId("owner-listings-error")).toBeDefined();
    expect(screen.getByText("Não foi possível carregar os anúncios.")).toBeDefined();

    await fireEvent.press(screen.getByLabelText("Tentar novamente"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("mostra estado vazio acolhedor para sebo sem livros ao visitante e permite consultar no chat", async () => {
    const onConsultStock = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books: [] }));
    const visitorScreen = await render(
      <OwnerListings ownerId="ana" ownerName="Milena Books" isSebo onConsultStock={onConsultStock} />,
    );
    expect(visitorScreen.getByTestId("owner-listings-sebo-empty")).toBeDefined();
    expect(visitorScreen.getByText("Acervo em preparação")).toBeDefined();
    expect(visitorScreen.queryByLabelText("Anunciar primeiro livro do sebo")).toBeNull();

    await fireEvent.press(visitorScreen.getByLabelText("Perguntar para Milena Books sobre livros"));
    expect(onConsultStock).toHaveBeenCalledTimes(1);
  });

  it("mostra atalho para anunciar primeiro livro quando é o titular do sebo sem livros", async () => {
    const onCreateListing = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books: [] }));
    const ownerScreen = await render(
      <OwnerListings
        ownerId="ana"
        ownerName="Milena Books"
        isSebo
        isOwnProfile
        onCreateListing={onCreateListing}
      />,
    );
    const btn = ownerScreen.getByLabelText("Anunciar primeiro livro do sebo");
    await fireEvent.press(btn);
    expect(onCreateListing).toHaveBeenCalledTimes(1);
  });

  it("anuncia contagem filtrada, usa aria-level 2 no cabeçalho e expõe hint nos cards", async () => {
    const clearFilters = jest.fn();
    mockedUseOwnerListingsViewModel.mockReturnValue(
      stateWith(
        { books, filter: "sale", filteredBooks: [books[0]] },
        { clearFilters },
      ),
    );
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);

    expect(screen.getByRole("header").props["aria-level"]).toBe(2);
    expect(screen.getByText("Mostrando 1 de 4 livros").props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByLabelText("Ver Dom Casmurro").props.accessibilityHint).toContain("Machado de Assis");

    await fireEvent.press(screen.getByLabelText("Limpar busca e filtro"));
    expect(clearFilters).toHaveBeenCalledTimes(1);
  });

  it("aplica cores distintas da modalidade nos chips de Venda, Troca e Doação", async () => {
    const readChipBg = (styleProp: unknown): string | undefined => {
      const flat = Array.isArray(styleProp) ? styleProp.flat(Infinity) : [styleProp];
      for (let i = flat.length - 1; i >= 0; i--) {
        const entry = flat[i] as { backgroundColor?: string } | null | undefined;
        if (entry && typeof entry.backgroundColor === "string") return entry.backgroundColor;
      }
      return undefined;
    };

    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books, filter: "sale" }));
    const screen = await render(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);
    const saleBg = readChipBg(screen.getByLabelText("Venda").props.style);

    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books, filter: "trade" }));
    await screen.rerender(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);
    const tradeBg = readChipBg(screen.getByLabelText("Troca").props.style);

    mockedUseOwnerListingsViewModel.mockReturnValue(stateWith({ books, filter: "donation" }));
    await screen.rerender(<OwnerListings ownerId="ana" ownerName="Milena Books" isSebo />);
    const donationBg = readChipBg(screen.getByLabelText("Doação").props.style);

    expect(saleBg).toBe("#1E4E27");
    expect(tradeBg).toBe("#58331F");
    expect(donationBg).toBe("#F5B718");
  });
});
