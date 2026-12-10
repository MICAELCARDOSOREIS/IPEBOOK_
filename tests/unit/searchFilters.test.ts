import type { Book } from "@/model/entities/book";
import {
  DEFAULT_SEARCH_FILTERS,
  activeFilters,
  describeResults,
  filterBooks,
  matchesCondition,
  matchesPrice,
  removeFilter,
  sortBooks,
  type SearchFilters,
} from "@/viewmodel/searchFilters";

const book = (over: Partial<Book>): Book => ({
  id: "b1",
  title: "Dom Casmurro",
  author: "Machado de Assis",
  ownerId: "other",
  modality: "sale",
  price: 25,
  status: "available",
  ...over,
});

const withFilters = (patch: Partial<SearchFilters>): SearchFilters => ({ ...DEFAULT_SEARCH_FILTERS, ...patch });

describe("searchFilters (Spec 028 · Figma 02.03/02.04)", () => {
  it("considera bom estado quando a conservação não foi informada", () => {
    expect(matchesCondition(book({}), "good")).toBe(true);
    expect(matchesCondition(book({ condition: "good" }), "good")).toBe(true);
    expect(matchesCondition(book({ condition: "new" }), "good")).toBe(false);
    expect(matchesCondition(book({ condition: "worn" }), "good")).toBe(false);
    expect(matchesCondition(book({ condition: "worn" }), "all")).toBe(true);
    expect(matchesCondition(book({ condition: "new" }), "new")).toBe(true);
    expect(matchesCondition(book({ condition: "marked" }), "marked")).toBe(true);
    expect(matchesCondition(book({ condition: "worn" }), "worn")).toBe(true);
    expect(matchesCondition(book({ condition: "good" }), "new")).toBe(false);
  });

  it("trata doação e preço zero como gratuitos e exclui gratuitos das faixas pagas", () => {
    expect(matchesPrice(book({ modality: "donation" }), "free")).toBe(true);
    expect(matchesPrice(book({ price: 0 }), "free")).toBe(true);
    expect(matchesPrice(book({ price: 15 }), "under20")).toBe(true);
    expect(matchesPrice(book({ price: 0 }), "under20")).toBe(false);
    expect(matchesPrice(book({ price: 35 }), "under20")).toBe(false);
    expect(matchesPrice(book({ price: 35 }), "under50")).toBe(true);
  });

  it("combina termo, bairro e filtros de forma cumulativa", () => {
    const books = [
      book({ id: "1", category: "Ficção", neighborhood: "Centro", condition: "good" }),
      book({ id: "2", category: "Ficção", neighborhood: "Petecas", condition: "worn" }),
      book({ id: "3", category: "Didáticos", neighborhood: "Centro", condition: "good" }),
    ];

    expect(filterBooks(books, { term: "", filters: DEFAULT_SEARCH_FILTERS, neighborhood: "all" })).toHaveLength(3);
    expect(
      filterBooks(books, { term: "casmurro", filters: withFilters({ category: "Ficção" }), neighborhood: "Centro" }),
    ).toEqual([books[0]]);
    expect(
      filterBooks(books, { term: "", filters: withFilters({ condition: "good" }), neighborhood: "all" }),
    ).toEqual([books[0], books[2]]);
  });

  it("filtra Piripiri sem incluir livros de Batalha", () => {
    const books = [
      book({ id: "piripiri", city: "Piripiri", neighborhood: "Centro" }),
      book({ id: "batalha", city: "Batalha", neighborhood: "Praça da Matriz" }),
    ];
    for (const neighborhood of ["Piripiri", "Piripiri (Todos os locais)", "Todos os bairros (Piripiri)"]) {
      expect(filterBooks(books, { term: "", filters: DEFAULT_SEARCH_FILTERS, neighborhood }).map((item) => item.id)).toEqual(["piripiri"]);
    }
  });

  it("ordena sem mutar a lista recebida", () => {
    const books = [book({ id: "1", title: "B", price: 40 }), book({ id: "2", title: "A", price: 10 })];
    const sorted = sortBooks(books, "title");

    expect(sorted.map((item) => item.title)).toEqual(["A", "B"]);
    expect(books.map((item) => item.title)).toEqual(["B", "A"]);
    expect(sortBooks(books, "price_asc").map((item) => item.price)).toEqual([10, 40]);
    expect(sortBooks(books, "price_desc").map((item) => item.price)).toEqual([40, 10]);
    expect(sortBooks(books, "recent")).toEqual(books);
  });

  it("ordena por bairros de Piripiri e prioriza o bairro ativo do leitor (Spec 121, ADR 0095)", () => {
    const list = [
      book({ id: "1", title: "Livro 1", neighborhood: "Floresta" }),
      book({ id: "2", title: "Livro 2", neighborhood: "Centro" }),
      book({ id: "3", title: "Livro 3", neighborhood: "Pacavira" }),
      book({ id: "4", title: "Livro 4", neighborhood: undefined }),
    ];

    // Sem bairro preferido: agrupa alfabeticamente por bairro, sem bairro ao final
    const byNeighborhood = sortBooks(list, "neighborhood");
    expect(byNeighborhood.map((b) => b.neighborhood)).toEqual(["Centro", "Floresta", "Pacavira", undefined]);

    // Com bairro preferido 'Pacavira': Pacavira vem em primeiro lugar
    const withPreferred = sortBooks(list, "neighborhood", "Pacavira");
    expect(withPreferred.map((b) => b.neighborhood)).toEqual(["Pacavira", "Centro", "Floresta", undefined]);
  });

  it("gera os chips dos filtros aplicados na ordem do Figma 02.04", () => {
    const filters = withFilters({ modality: "trade", category: "Ficção", condition: "good", priceRange: "under20" });

    expect(activeFilters(filters)).toEqual([
      { key: "modality", label: "Troca" },
      { key: "category", label: "Ficção" },
      { key: "condition", label: "Bom estado" },
      { key: "priceRange", label: "Até R$ 20" },
    ]);
    expect(activeFilters(DEFAULT_SEARCH_FILTERS)).toEqual([]);
  });

  it("remove apenas o filtro escolhido", () => {
    const filters = withFilters({ modality: "trade", priceRange: "under20" });

    expect(removeFilter(filters, "modality")).toEqual(withFilters({ priceRange: "under20" }));
    expect(removeFilter(filters, "priceRange")).toEqual(withFilters({ modality: "trade" }));
    expect(removeFilter(filters, "condition")).toEqual(filters);
  });

  it("descreve a faixa de resultados como no Figma 02.04", () => {
    expect(describeResults(0, DEFAULT_SEARCH_FILTERS)).toBe("0 livros disponíveis");
    expect(describeResults(1, DEFAULT_SEARCH_FILTERS)).toBe("1 livro disponível");
    expect(describeResults(1, withFilters({ modality: "sale", category: "Literatura" }))).toBe(
      "1 livro à venda · Literatura",
    );
    expect(describeResults(3, withFilters({ modality: "donation", condition: "good" }))).toBe(
      "3 livros para doação · Bom estado",
    );
    expect(describeResults(1, withFilters({ modality: "sale", condition: "new" }))).toBe(
      "1 livro à venda · Novo",
    );
    expect(activeFilters(withFilters({ condition: "worn" }))).toEqual([
      { key: "condition", label: "Desgastado" },
    ]);
  });

  it("filtra apenas boxes e coleções de livros (Spec 112)", () => {
    const books = [
      book({ id: "1", title: "Livro avulso", isBox: false }),
      book({ id: "2", title: "Box Harry Potter", isBox: true, boxVolumesCount: 7 }),
      book({ id: "3", title: "Trilogia Fundação", isBox: true, boxVolumesCount: 3 }),
    ];

    const filtrados = filterBooks(books, {
      term: "",
      filters: withFilters({ onlyBoxes: true }),
      neighborhood: "all",
    });

    expect(filtrados).toHaveLength(2);
    expect(filtrados.map((b) => b.id)).toEqual(["2", "3"]);
  });

  it("gera chip e gerencia remoção do filtro de boxes (Spec 112)", () => {
    const filters = withFilters({ onlyBoxes: true, category: "Ficção" });

    expect(activeFilters(filters)).toContainEqual({
      key: "onlyBoxes",
      label: "Boxes e coleções",
    });

    const semBox = removeFilter(filters, "onlyBoxes");
    expect(semBox.onlyBoxes).toBe(false);
    expect(activeFilters(semBox)).toHaveLength(1);
  });

  it("inclui 'Box/Coleção' na descrição resumida dos resultados (Spec 112)", () => {
    expect(describeResults(2, withFilters({ onlyBoxes: true }))).toBe(
      "2 livros disponíveis · Boxes e coleções",
    );
    expect(describeResults(1, withFilters({ onlyBoxes: true, modality: "sale" }))).toBe(
      "1 livro à venda · Boxes e coleções",
    );
  });
});
