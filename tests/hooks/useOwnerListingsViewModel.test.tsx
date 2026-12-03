import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { Book } from "@/model/entities/book";
import { DomainError } from "@/model/errors";
import type { IBookUseCases } from "@/usecase/iBookUseCases";
import { notifyBooksCatalogMutated } from "@/viewmodel/sessionCacheRegistry";
import {
  filterOwnerListings,
  useOwnerListingsViewModel,
} from "@/viewmodel/useOwnerListingsViewModel";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mounted: ReactTestRenderer[] = [];

const sampleBooks: Book[] = [
  {
    id: "b1",
    title: "Dom Casmurro",
    author: "Machado de Assis",
    ownerId: "sebo-1",
    modality: "sale",
    price: 22,
    status: "available",
  },
  {
    id: "b2",
    title: "Macunaíma",
    author: "Mário de Andrade",
    ownerId: "sebo-1",
    modality: "trade",
    status: "available",
  },
  {
    id: "b3",
    title: "Box As Crônicas de Nárnia",
    author: "C. S. Lewis",
    ownerId: "sebo-1",
    modality: "sale",
    price: 90,
    isBox: true,
    boxVolumesCount: 7,
    status: "available",
  },
  {
    id: "b4",
    title: "Rascunho Oculto",
    author: "Sebo",
    ownerId: "sebo-1",
    modality: "donation",
    status: "draft",
  },
  {
    id: "b5",
    title: "Pausado Oculto",
    author: "Sebo",
    ownerId: "sebo-1",
    modality: "donation",
    status: "paused",
  },
  {
    id: "b6",
    title: "Livro de Terceiro",
    author: "Outro",
    ownerId: "outro-1",
    modality: "sale",
    price: 15,
    status: "available",
  },
];

async function renderHook(ownerId: string, useCases: IBookUseCases) {
  let result!: ReturnType<typeof useOwnerListingsViewModel>;
  function HookProbe() {
    result = useOwnerListingsViewModel(ownerId, useCases);
    return null;
  }
  await act(async () => {
    mounted.push(create(createElement(HookProbe)));
  });
  return {
    get current() {
      return result;
    },
  };
}

function makeBookUseCases(overrides: Partial<IBookUseCases> = {}): IBookUseCases {
  return {
    readPublicOwnerListings: jest.fn().mockResolvedValue({ data: sampleBooks, cachedAt: null }),
    listBooks: jest.fn().mockResolvedValue(sampleBooks),
    createListing: jest.fn(),
    getBookById: jest.fn(),
    listMyListings: jest.fn(),
    cancelListing: jest.fn(),
    updateListing: jest.fn(),
    togglePauseListing: jest.fn(),
    listDrafts: jest.fn(),
    saveDraft: jest.fn(),
    discardDraft: jest.fn(),
    publishDraft: jest.fn(),
    ...overrides,
  };
}

afterEach(async () => {
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount());
  });
});

describe("useOwnerListingsViewModel (Spec 146)", () => {
  it("carrega anúncios públicos do dono excluindo rascunhos, pausados e terceiros", async () => {
    const useCases = makeBookUseCases();
    const hook = await renderHook("sebo-1", useCases);

    expect(hook.current[0].loading).toBe(false);
    expect(hook.current[0].error).toBeNull();
    expect(hook.current[0].books.map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
    expect(hook.current[0].filteredBooks.map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
  });

  it("filtra por título/autor (sem exigir acento) e por modalidade/boxes", async () => {
    const useCases = makeBookUseCases();
    const hook = await renderHook("sebo-1", useCases);

    await act(async () => {
      hook.current[1].setQuery("macunaima");
    });
    expect(hook.current[0].filteredBooks.map((b) => b.id)).toEqual(["b2"]);

    await act(async () => {
      hook.current[1].clearFilters();
      hook.current[1].setFilter("box");
    });
    expect(hook.current[0].filteredBooks.map((b) => b.id)).toEqual(["b3"]);

    expect(filterOwnerListings(sampleBooks.slice(0, 3), "machado", "sale").map((b) => b.id)).toEqual(["b1"]);
  });

  it("trata erros com mensagem segura e recarrega após mutação no catálogo", async () => {
    const readPublicOwnerListings = jest
      .fn()
      .mockRejectedValueOnce(new DomainError("Falha ao consultar sebo."))
      .mockResolvedValueOnce({ data: [sampleBooks[0]], cachedAt: null });
    const useCases = makeBookUseCases({ readPublicOwnerListings });
    const hook = await renderHook("sebo-1", useCases);

    expect(hook.current[0].error).toBe("Falha ao consultar sebo.");

    await act(async () => {
      notifyBooksCatalogMutated();
    });
    expect(hook.current[0].error).toBeNull();
    expect(hook.current[0].books.map((b) => b.id)).toEqual(["b1"]);
  });
});
