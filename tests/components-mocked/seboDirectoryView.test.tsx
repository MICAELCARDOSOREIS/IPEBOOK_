import { cleanup, fireEvent, render } from "@testing-library/react-native";
import type React from "react";
import type { Book } from "@/model/entities/book";
import type { SeboDirectoryEntry } from "@/model/entities/publicProfile";
import { CatalogBookCard } from "@/view/components/CatalogBookCard";
import { CreateListingStep3 } from "@/view/listings/createListingStep3";
import { SeboDirectory } from "@/view/listings/seboDirectory";
import { SearchBookCard } from "@/view/search/SearchBookCard";
import { useSeboDirectoryViewModel } from "@/viewmodel/useSeboDirectoryViewModel";

jest.mock("@/viewmodel/useSeboDirectoryViewModel", () => ({
  ...jest.requireActual<typeof import("@/viewmodel/useSeboDirectoryViewModel")>("@/viewmodel/useSeboDirectoryViewModel"),
  useSeboDirectoryViewModel: jest.fn(),
}));

const sebo = (over: Partial<SeboDirectoryEntry> = {}): SeboDirectoryEntry => ({
  userId: "sebo-1",
  name: "Milena Books",
  joinedAt: "2026-12-01T00:00:00.000Z",
  averageRating: null,
  ratingCount: 0,
  completedNegotiations: 0,
  accountType: "sebo",
  verifiedPartner: true,
  storeSlug: "milenabookss",
  storeBio: "Literatura brasileira e acadêmicos em Batalha.",
  storeAddress: "Centro, Batalha - PI",
  storeHours: "Seg–Sáb · 08h–18h",
  availableListingsCount: 3,
  ...over,
});

function setup(
  filteredSebos: readonly SeboDirectoryEntry[],
  options: { loading?: boolean; error?: string | null; query?: string; cityFilter?: "all" | "Piripiri" | "Batalha" } = {},
) {
  const actions = {
    reload: jest.fn().mockResolvedValue(undefined),
    setQuery: jest.fn(),
    setCityFilter: jest.fn(),
    clearFilters: jest.fn(),
  };
  jest.mocked(useSeboDirectoryViewModel).mockReturnValue([
    {
      sebos: filteredSebos,
      filteredSebos,
      query: options.query ?? "",
      cityFilter: options.cityFilter ?? "all",
      loading: options.loading ?? false,
      error: options.error ?? null,
    },
    actions,
  ]);
  return actions;
}

async function renderDirectory(props: Partial<React.ComponentProps<typeof SeboDirectory>> = {}) {
  return render(<SeboDirectory onOpenSebo={jest.fn()} {...props} />);
}

describe("diretório público de sebos parceiros (/sebos, Spec 146)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renderiza sebos parceiros com cidade de Batalha, PI e abre vitrine pelo slug", async () => {
    const onOpenSebo = jest.fn();
    const actions = setup([
      sebo(),
      sebo({
        userId: "sebo-2",
        name: "Sebo Exemplo Piripiri",
        storeSlug: "sebo-exemplo",
        storeBio: "Clássicos e escolares.",
        storeAddress: "Centro, Piripiri - PI",
        availableListingsCount: 1,
      }),
    ]);

    const screen = await renderDirectory({ onOpenSebo });

    expect(screen.queryByText(/\d+\s+sebos?\s+verificados?/i)).toBeNull();
    expect(screen.queryByText(/livros no acervo/i)).toBeNull();
    expect(screen.getByText("Milena Books")).toBeDefined();
    expect(screen.getByText("Batalha, PI")).toBeDefined();
    expect(screen.getByText("3 livros disponíveis")).toBeDefined();
    expect(screen.getByText("Sebo Exemplo Piripiri")).toBeDefined();
    expect(screen.getByText("Piripiri, PI")).toBeDefined();
    expect(screen.getByText("1 livro disponível")).toBeDefined();

    await fireEvent.press(screen.getByLabelText("Filtrar sebos por Batalha"));
    expect(actions.setCityFilter).toHaveBeenCalledWith("Batalha");

    await fireEvent.press(screen.getByLabelText("Ver vitrine de Milena Books"));
    expect(onOpenSebo).toHaveBeenCalledWith("milenabookss");
  });

  it("exibe estado vazio com limpeza quando filtro não encontra sebo", async () => {
    const emptyActions = setup([], { query: "inexistente" });
    const screen = await renderDirectory();

    expect(screen.getByTestId("sebo-directory-empty")).toBeDefined();
    await fireEvent.press(screen.getByLabelText("Limpar filtros de sebos"));
    expect(emptyActions.clearFilters).toHaveBeenCalledTimes(1);
  });

  it("exibe estado de erro com ação de tentar novamente", async () => {
    const errorActions = setup([], { error: "Falha de rede" });
    const errScreen = await renderDirectory();
    await fireEvent.press(errScreen.getByText("Tentar novamente"));
    expect(errorActions.reload).toHaveBeenCalledTimes(1);
  });

  it("destaca livros publicados por sebo parceiro no card da Home", async () => {
    const sampleBook: Book = {
      id: "book-sebo-1",
      title: "Grande Sertão",
      author: "Guimarães Rosa",
      ownerId: "sebo-1",
      modality: "sale",
      price: 35,
      status: "available",
      city: "Batalha",
      state: "PI",
      neighborhood: "Batalha",
    };

    const catalogScreen = await render(
      <CatalogBookCard book={sampleBook} isSebo onPress={jest.fn()} />,
    );
    expect(catalogScreen.getByText("Sebo")).toBeDefined();
    expect(catalogScreen.getByTestId("catalog-book-sebo-badge")).toBeDefined();
    expect(catalogScreen.getByLabelText(/de sebo parceiro/)).toBeDefined();
  });

  it("destaca livros publicados por sebo parceiro no card da Pesquisa", async () => {
    const sampleBook: Book = {
      id: "book-sebo-1",
      title: "Grande Sertão",
      author: "Guimarães Rosa",
      ownerId: "sebo-1",
      modality: "sale",
      price: 35,
      status: "available",
      city: "Batalha",
      state: "PI",
      neighborhood: "Batalha",
    };

    const searchScreen = await render(
      <SearchBookCard
        item={sampleBook}
        wideWeb={false}
        isSebo
        gridColumns={1}
        userId={null}
        onPress={jest.fn()}
        onFavoriteToggle={jest.fn()}
      />,
    );
    expect(searchScreen.getByTestId("search-book-sebo-badge")).toBeDefined();
    expect(searchScreen.getByText("Sebo")).toBeDefined();
  });

  it("exibe apenas opções de entrega de Piripiri ou Batalha conforme a cidade do usuário", async () => {
    const piripiriScreen = await render(
      <CreateListingStep3
        condition={null}
        category=""
        description=""
        neighborhood=""
        userCity="Piripiri"
        loading={false}
        error={null}
        onSetCondition={jest.fn()}
        onSetCategory={jest.fn()}
        onSetDescription={jest.fn()}
      />,
    );
    expect(piripiriScreen.getByText("Campus IFPI Piripiri")).toBeDefined();
    expect(piripiriScreen.queryByText("Batalha")).toBeNull();
  });

  it("exibe apenas opção de entrega em Batalha quando o usuário é de Batalha", async () => {
    const batalhaScreen = await render(
      <CreateListingStep3
        condition={null}
        category=""
        description=""
        neighborhood="Batalha"
        userCity="Batalha"
        loading={false}
        error={null}
        onSetCondition={jest.fn()}
        onSetCategory={jest.fn()}
        onSetDescription={jest.fn()}
      />,
    );
    expect(batalhaScreen.getByText("Praça da Matriz")).toBeDefined();
    expect(batalhaScreen.getByText("Praça Matriz, Praça da Matriz, 277, Batalha - PI, 64190-000")).toBeDefined();
    expect(batalhaScreen.getByText("Entrega em Batalha, PI")).toBeDefined();
    expect(batalhaScreen.queryByText("Campus IFPI Piripiri")).toBeNull();
  });
});
