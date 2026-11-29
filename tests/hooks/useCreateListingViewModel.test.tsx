import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { AuthError, ValidationError } from "@/model/errors";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import type { ILogger } from "@/model/services/iLogger";
import type { IRateLimiter } from "@/model/services/iRateLimiter";
import type { IBookUseCases } from "@/usecase/iBookUseCases";
import { MemoryBookDataSource } from "@/infra/datasources/memoryBookDataSource";
import { BookUseCases } from "@/usecase/bookUseCases";
import { useHomeViewModel } from "@/viewmodel/useHomeViewModel";

const mockStore = new Map<string, string>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

import {
  CREATE_LISTING_DRAFT_KEY,
  type CreateListingDraft,
  useCreateListingViewModel,
} from "@/viewmodel/useCreateListingViewModel";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mounted: ReactTestRenderer[] = [];

const fakeRateLimiter = {
  checkAndRecord: jest.fn(() => ({ allowed: true, remainingAttempts: 5, retryAfterMs: 0 })),
  reset: jest.fn(),
  getTimeUntilResetMs: jest.fn(() => 0),
} as unknown as IRateLimiter;
const fakeLogger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as ILogger;
const fakeMetadataService = { lookupByIsbn: jest.fn(async () => null) } as unknown as IBookMetadataService;

function stubUseCases(overrides: Partial<IBookUseCases> = {}): IBookUseCases {
  return {
    listBooks: async () => [],
    createListing: jest.fn(async (input) => ({
      id: "new-1",
      title: input.title,
      author: input.author,
      ownerId: "user-1",
      modality: input.modality,
      price: input.price,
      status: "available" as const,
    })),
    getBookById: async () => {
      throw new Error("not implemented");
    },
    listMyListings: async () => [],
    cancelListing: jest.fn(async () => {}),
    updateListing: jest.fn(async () => {
      throw new Error("not implemented");
    }),
    togglePauseListing: jest.fn(async () => {
      throw new Error("not implemented");
    }),
    listDrafts: jest.fn(async () => []),
    saveDraft: jest.fn(async () => {
      throw new Error("not implemented");
    }),
    discardDraft: jest.fn(async () => {}),
    publishDraft: jest.fn(async () => {
      throw new Error("not implemented");
    }),
    ...overrides,
  };
}

async function renderHook(useCases: IBookUseCases) {
  let result!: ReturnType<typeof useCreateListingViewModel>;
  function HookProbe() {
    result = useCreateListingViewModel(useCases, fakeRateLimiter, fakeLogger, fakeMetadataService);
    return null;
  }
  await act(async () => {
    mounted.push(create(createElement(HookProbe)));
  });
  return {
    get current() { return result; },
  };
}

afterEach(async () => {
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount());
  });
});

describe("useCreateListingViewModel (ISO/IEC 25010 - Adequação Funcional)", () => {
  beforeEach(() => {
    mockStore.clear();
  });
  it.each([false, true])("atualiza o catálogo aberto ao publicar (rascunho: %s)", async (resumeDraft) => {
    const useCases = new BookUseCases(new MemoryBookDataSource());
    const input = { title: "Livro recém-publicado", author: "Autora", modality: "donation" as const };
    const draft = resumeDraft ? await useCases.saveDraft(input, "user-1") : null;
    let home!: ReturnType<typeof useHomeViewModel>[0];
    function HomeProbe() {
      [home] = useHomeViewModel(useCases);
      return null;
    }
    await act(async () => { mounted.push(create(createElement(HomeProbe))); });
    const listing = await renderHook(useCases);
    expect(home.books).toEqual([]);

    await act(async () => {
      if (draft) {
        await listing.current[1].loadServerDraft(draft.id);
      } else {
        listing.current[1].setTitle(input.title);
        listing.current[1].setAuthor(input.author);
        listing.current[1].setModality(input.modality);
      }
    });
    await act(async () => {
      expect(await listing.current[1].submit("user-1")).toMatchObject({ title: input.title, status: "available" });
    });

    expect(home.books).toEqual([expect.objectContaining({ title: input.title, status: "available" })]);
  });

  it("inicia com estado padrão do formulário", async () => {
    const hook = await renderHook(stubUseCases());
    const [state] = hook.current;
    expect(state.title).toBe("");
    expect(state.author).toBe("");
    expect(state.modality).toBe("sale");
    expect(state.price).toBe("");
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.success).toBe(false);
  });

  it("atualiza campos do formulário via actions", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].setTitle("Dom Casmurro");
    });
    expect(hook.current[0].title).toBe("Dom Casmurro");

    await act(async () => {
      hook.current[1].setAuthor("Machado de Assis");
    });
    expect(hook.current[0].author).toBe("Machado de Assis");

    await act(async () => {
      hook.current[1].setModality("donation");
    });
    expect(hook.current[0].modality).toBe("donation");

    await act(async () => {
      hook.current[1].setPrice("29,90");
    });
    expect(hook.current[0].price).toBe("29,90");
  });

  it("limpa o preço ao mudar modalidade para troca ou doação", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].setPrice("15.00");
    });
    expect(hook.current[0].price).toBe("15.00");

    await act(async () => {
      hook.current[1].setModality("trade");
    });
    expect(hook.current[0].price).toBe("");
  });

  it("cadastra anúncio com sucesso e reseta formulário", async () => {
    const mock = stubUseCases();
    const hook = await renderHook(mock);

    await act(async () => {
      hook.current[1].setTitle("Livro Teste");
      hook.current[1].setAuthor("Autor Teste");
      hook.current[1].setModality("donation");
    });

    let result: unknown;
    await act(async () => {
      result = await hook.current[1].submit("user-1");
    });

    expect(result).toBeTruthy();
    expect(hook.current[0].success).toBe(true);
    expect(hook.current[0].title).toBe("");
    expect(hook.current[0].author).toBe("");
    expect(mock.createListing).toHaveBeenCalledWith(
      { title: "Livro Teste", author: "Autor Teste", modality: "donation", price: undefined, city: "Piripiri", state: "PI" },
      "user-1",
    );
  });

  it("permite informar bairro de Piripiri no anúncio", async () => {
    const mock = stubUseCases();
    const hook = await renderHook(mock);

    await act(async () => {
      hook.current[1].setTitle("Livro de Piripiri");
      hook.current[1].setAuthor("Autor");
      hook.current[1].setNeighborhood("Centro");
    });

    await act(async () => {
      await hook.current[1].submit("user-1");
    });

    expect(mock.createListing).toHaveBeenCalledWith(
      expect.objectContaining({ city: "Piripiri", state: "PI", neighborhood: "Centro" }),
      "user-1",
    );
  });

  it("inclui categoria preenchida ao publicar", async () => {
    const mock = stubUseCases();
    const hook = await renderHook(mock);
    await act(async () => {
      hook.current[1].setTitle("Livro Teste");
      hook.current[1].setAuthor("Autor Teste");
      hook.current[1].setCategory(" Romance ");
    });
    await act(async () => { await hook.current[1].submit("user-1"); });
    expect(mock.createListing).toHaveBeenCalledWith(
      expect.objectContaining({ category: "Romance" }), "user-1",
    );
  });

  it("exibe erro de sessão quando sessionUserId é nulo", async () => {
    const mock = stubUseCases({
      createListing: jest.fn(async () => { throw new AuthError("Sessão obrigatória para cadastrar anúncio."); }),
    });
    const hook = await renderHook(mock);

    await act(async () => {
      hook.current[1].setTitle("Livro");
      hook.current[1].setAuthor("Autor");
    });

    await act(async () => {
      await hook.current[1].submit(null);
    });

    expect(hook.current[0].error).toBe("Sessão obrigatória para cadastrar anúncio.");
    expect(hook.current[0].loading).toBe(false);
    expect(hook.current[0].success).toBe(false);
  });

  it("exibe erro de validação quando payload é inválido", async () => {
    const mock = stubUseCases({
      createListing: jest.fn(async () => { throw new ValidationError("Título do livro é obrigatório."); }),
    });
    const hook = await renderHook(mock);

    await act(async () => {
      await hook.current[1].submit("user-1");
    });

    expect(hook.current[0].error).toBe("Título do livro é obrigatório.");
    expect(hook.current[0].loading).toBe(false);
  });

  it("sanitiza exceções técnicas inesperadas", async () => {
    const mock = stubUseCases({
      createListing: jest.fn(async () => { throw new Error("Internal server error"); }),
    });
    const hook = await renderHook(mock);

    await act(async () => {
      await hook.current[1].submit("user-1");
    });

    expect(hook.current[0].error).toBe("Não foi possível cadastrar o anúncio. Tente novamente.");
  });

  it("reseta o formulário para o estado inicial", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].setTitle("Algo");
      hook.current[1].setAuthor("Alguém");
    });
    expect(hook.current[0].title).toBe("Algo");

    await act(async () => {
      hook.current[1].reset();
    });

    expect(hook.current[0].title).toBe("");
    expect(hook.current[0].author).toBe("");
    expect(hook.current[0].modality).toBe("sale");
  });

  it("gerencia foto da capa e galeria de fotos", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].setPhotoUrl("https://exemplo.com/capa.jpg");
      hook.current[1].addPhoto("https://exemplo.com/foto1.jpg");
      hook.current[1].addPhoto("https://exemplo.com/foto2.jpg");
    });

    expect(hook.current[0].photoUrl).toBe("https://exemplo.com/capa.jpg");
    expect(hook.current[0].photos).toEqual([
      "https://exemplo.com/foto1.jpg",
      "https://exemplo.com/foto2.jpg",
    ]);

    await act(async () => {
      hook.current[1].removePhoto(0);
    });

    expect(hook.current[0].photos).toEqual(["https://exemplo.com/foto2.jpg"]);
  });

  it("substitui a foto do slot escolhido com setPhotoAt", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].addPhoto("https://exemplo.com/lombada.jpg");
      hook.current[1].addPhoto("https://exemplo.com/paginas.jpg");
    });

    await act(async () => {
      hook.current[1].setPhotoAt(1, "https://exemplo.com/paginas-nova.jpg");
    });

    expect(hook.current[0].photos).toEqual([
      "https://exemplo.com/lombada.jpg",
      "https://exemplo.com/paginas-nova.jpg",
    ]);

    await act(async () => {
      hook.current[1].setPhotoAt(9, "https://exemplo.com/fora.jpg");
    });
    expect(hook.current[0].photos).toHaveLength(2);
  });

  it("salva foto do verso no slot 1 sem jogar para lombada e compacta slots vazios ao publicar", async () => {
    const useCases = stubUseCases();
    const hook = await renderHook(useCases);
    const backUrl = "https://exemplo.com/foto-verso-1.jpg";
    const spineUrl = "https://exemplo.com/foto-lombada-1.jpg";

    await act(async () => {
      hook.current[1].setTitle("Alchemised");
      hook.current[1].setAuthor("SenLinYu");
      hook.current[1].setModality("donation");
      hook.current[1].setPhotoAt(1, backUrl);
    });

    expect(hook.current[0].photos).toEqual(["", backUrl]);

    await act(async () => {
      await hook.current[1].submit("user-1");
    });
    expect(useCases.createListing).toHaveBeenCalledWith(
      expect.objectContaining({ photos: [backUrl] }),
      "user-1",
    );

    // Adicionar lombada depois não sobrescreve o verso; remover lombada mantém o verso no slot 1.
    await act(async () => {
      hook.current[1].setPhotoAt(1, backUrl);
      hook.current[1].setPhotoAt(0, spineUrl);
    });
    expect(hook.current[0].photos).toEqual([spineUrl, backUrl]);

    await act(async () => {
      hook.current[1].setPhotoAt(0, "");
    });
    expect(hook.current[0].photos).toEqual(["", backUrl]);

    await act(async () => {
      hook.current[1].resumeDraft({
        id: "draft-1",
        title: "Alchemised",
        author: "SenLinYu",
        ownerId: "user-1",
        modality: "donation",
        status: "draft",
        photos: [backUrl],
      });
    });
    expect(hook.current[0].photos).toEqual(["", backUrl]);
  });

  it("recusa preço não numérico antes de chamar createListing", async () => {
    const mock = stubUseCases();
    const hook = await renderHook(mock);

    await act(async () => {
      hook.current[1].setTitle("Livro Teste");
      hook.current[1].setAuthor("Autor Teste");
      hook.current[1].setPrice("abc");
    });

    let result: unknown = "pendente";
    await act(async () => {
      result = await hook.current[1].submit("user-1");
    });

    expect(result).toBeNull();
    expect(hook.current[0].error).toBe("Informe um preço maior que zero.");
    expect(hook.current[0].loading).toBe(false);
    expect(mock.createListing).not.toHaveBeenCalled();
  });

  it("bloqueia adicionar mais de 5 fotos na galeria", async () => {
    const hook = await renderHook(stubUseCases());

    await act(async () => {
      hook.current[1].addPhoto("https://exemplo.com/1.jpg");
      hook.current[1].addPhoto("https://exemplo.com/2.jpg");
      hook.current[1].addPhoto("https://exemplo.com/3.jpg");
      hook.current[1].addPhoto("https://exemplo.com/4.jpg");
      hook.current[1].addPhoto("https://exemplo.com/5.jpg");
    });

    expect(hook.current[0].photos).toHaveLength(5);

    await act(async () => {
      hook.current[1].addPhoto("https://exemplo.com/6.jpg");
    });

    expect(hook.current[0].photos).toHaveLength(5);
    expect(hook.current[0].error).toBe("O anúncio pode conter no máximo 5 fotos.");
  });

  describe("persistência de rascunho no AsyncStorage (Spec 017 / Spec 072)", () => {
    it("salva o rascunho preenchido no AsyncStorage", async () => {
      const hook = await renderHook(stubUseCases());

      await act(async () => {
        hook.current[1].setIsbn("9788535914849");
        hook.current[1].setTitle("Dom Casmurro");
        hook.current[1].setAuthor("Machado de Assis");
        hook.current[1].setCategory("Literatura");
        hook.current[1].setModality("sale");
        hook.current[1].setPrice("25,00");
        hook.current[1].setNeighborhood("Centro");
        hook.current[1].setCondition("good");
        hook.current[1].setDescription("Exemplar em excelente estado.");
        hook.current[1].setPhotoUrl("https://exemplo.com/capa.jpg");
        hook.current[1].addPhoto("https://exemplo.com/foto1.jpg");
      });

      await act(async () => {
        await hook.current[1].saveDraft();
      });

      const raw = mockStore.get(CREATE_LISTING_DRAFT_KEY);
      expect(raw).toBeDefined();
      const draft = JSON.parse(raw!) as CreateListingDraft;
      expect(draft.isbn).toBe("9788535914849");
      expect(draft.title).toBe("Dom Casmurro");
      expect(draft.author).toBe("Machado de Assis");
      expect(draft.category).toBe("Literatura");
      expect(draft.modality).toBe("sale");
      expect(draft.price).toBe("25,00");
      expect(draft.neighborhood).toBe("Centro");
      expect(draft.condition).toBe("good");
      expect(draft.description).toBe("Exemplar em excelente estado.");
      expect(draft.photoUrl).toBe("https://exemplo.com/capa.jpg");
      expect(draft.photos).toEqual(["https://exemplo.com/foto1.jpg"]);
    });

    it("carrega rascunho existente e preenche o estado", async () => {
      const savedDraft: CreateListingDraft = {
        isbn: "9788573261769",
        title: "Iracema",
        author: "José de Alencar",
        category: "Clássicos",
        modality: "trade",
        price: "",
        neighborhood: "Floresta",
        condition: "marked",
        description: "Contém anotações a lápis.",
        photoUrl: "https://exemplo.com/iracema.jpg",
        photos: ["https://exemplo.com/p1.jpg", "https://exemplo.com/p2.jpg"],
      };
      mockStore.set(CREATE_LISTING_DRAFT_KEY, JSON.stringify(savedDraft));

      const hook = await renderHook(stubUseCases());
      let loaded = false;

      await act(async () => {
        loaded = await hook.current[1].loadDraft();
      });

      expect(loaded).toBe(true);
      const [state] = hook.current;
      expect(state.isbn).toBe("9788573261769");
      expect(state.title).toBe("Iracema");
      expect(state.author).toBe("José de Alencar");
      expect(state.category).toBe("Clássicos");
      expect(state.modality).toBe("trade");
      expect(state.price).toBe("");
      expect(state.neighborhood).toBe("Floresta");
      expect(state.condition).toBe("marked");
      expect(state.description).toBe("Contém anotações a lápis.");
      expect(state.photoUrl).toBe("https://exemplo.com/iracema.jpg");
      expect(state.photos).toEqual(["https://exemplo.com/p1.jpg", "https://exemplo.com/p2.jpg"]);
    });

    it("retorna false ao tentar carregar quando não há rascunho", async () => {
      const hook = await renderHook(stubUseCases());
      let loaded = false;

      await act(async () => {
        loaded = await hook.current[1].loadDraft();
      });

      expect(loaded).toBe(false);
      expect(hook.current[0].title).toBe("");
    });

    it("retorna false e não quebra quando o JSON do rascunho estiver corrompido", async () => {
      mockStore.set(CREATE_LISTING_DRAFT_KEY, "invalido{json");
      const hook = await renderHook(stubUseCases());
      let loaded = false;

      await act(async () => {
        loaded = await hook.current[1].loadDraft();
      });

      expect(loaded).toBe(false);
      expect(hook.current[0].title).toBe("");
    });

    it("limpa rascunho do AsyncStorage via clearDraft", async () => {
      mockStore.set(CREATE_LISTING_DRAFT_KEY, JSON.stringify({ title: "Livro Antigo" }));
      const hook = await renderHook(stubUseCases());

      await act(async () => {
        await hook.current[1].clearDraft();
      });

      expect(mockStore.has(CREATE_LISTING_DRAFT_KEY)).toBe(false);
    });

    it("limpa rascunho do AsyncStorage ao submeter com sucesso", async () => {
      mockStore.set(CREATE_LISTING_DRAFT_KEY, JSON.stringify({ title: "Livro Publicado" }));
      const mock = stubUseCases();
      const hook = await renderHook(mock);

      await act(async () => {
        hook.current[1].setTitle("Livro Publicado");
        hook.current[1].setAuthor("Autor");
      });

      await act(async () => {
        const res = await hook.current[1].submit("user-draft-1");
        expect(res).not.toBeNull();
      });

      expect(mockStore.has(CREATE_LISTING_DRAFT_KEY)).toBe(false);
    });

    it("limpa rascunho do AsyncStorage ao resetar o formulário", async () => {
      mockStore.set(CREATE_LISTING_DRAFT_KEY, JSON.stringify({ title: "Rascunho a Descartar" }));
      const hook = await renderHook(stubUseCases());

      await act(async () => {
        hook.current[1].reset();
      });

      expect(mockStore.has(CREATE_LISTING_DRAFT_KEY)).toBe(false);
      expect(hook.current[0].title).toBe("");
    });

    it("restaura o rascunho descartado e deixa a versão restaurada no aparelho", async () => {
      const hook = await renderHook(stubUseCases());
      let undo: () => void = () => {};
      await act(async () => {
        hook.current[1].setTitle("Livro para restaurar");
        hook.current[1].setAuthor("Autora");
      });
      await act(async () => {
        void hook.current[1].saveDraft();
        undo = hook.current[1].reset();
      });
      expect(hook.current[0].title).toBe("");
      expect(mockStore.has(CREATE_LISTING_DRAFT_KEY)).toBe(false);

      await act(async () => { undo(); });
      expect(hook.current[0].author).toBe("Autora");
      await act(async () => { await hook.current[1].saveDraft(); });
      expect(JSON.parse(mockStore.get(CREATE_LISTING_DRAFT_KEY) ?? "{}")).toMatchObject({
        title: "Livro para restaurar",
        author: "Autora",
      });
    });

    it("gerencia fotos limitando no máximo a 5 fotos", async () => {
      const hook = await renderHook(stubUseCases());
      await act(async () => {
        hook.current[1].addPhoto("foto-1");
        hook.current[1].addPhoto("foto-2");
        hook.current[1].addPhoto("foto-3");
        hook.current[1].addPhoto("foto-4");
        hook.current[1].addPhoto("foto-5");
      });
      expect(hook.current[0].photos).toHaveLength(5);

      // Tenta 6ª foto
      await act(async () => {
        hook.current[1].addPhoto("foto-6");
      });
      expect(hook.current[0].photos).toHaveLength(5);
      expect(hook.current[0].error).toContain("máximo 5 fotos");

      // Remove foto
      await act(async () => {
        hook.current[1].removePhoto(0);
      });
      expect(hook.current[0].photos).toHaveLength(4);
    });

    it("loadServerDraft retoma rascunho de servidor ou trata status inválido e erro", async () => {
      const draftBook = {
        id: "draft-server-1",
        title: "Livro em Rascunho",
        author: "Autor Teste",
        status: "draft" as const,
        draftStep: 2,
        modality: "donation" as const,
      };
      const nonDraftBook = {
        ...draftBook,
        status: "available" as const,
      };
      const useCases = stubUseCases({
        getBookById: jest.fn()
          .mockResolvedValueOnce(draftBook as never)
          .mockResolvedValueOnce(nonDraftBook as never)
          .mockRejectedValueOnce(new Error("Erro ao buscar rascunho")),
      });

      const hook = await renderHook(useCases);

      // Sucesso
      let step: number | null = null;
      await act(async () => {
        step = await hook.current[1].loadServerDraft("draft-server-1");
      });
      expect(step).toBe(2);
      expect(hook.current[0].title).toBe("Livro em Rascunho");

      // Livro já não é rascunho
      await act(async () => {
        step = await hook.current[1].loadServerDraft("draft-server-1");
      });
      expect(step).toBeNull();

      // Erro na busca
      await act(async () => {
        step = await hook.current[1].loadServerDraft("draft-server-1");
      });
      expect(step).toBeNull();
    });

    it("submit publica rascunho quando draftId está presente", async () => {
      const draftBook = {
        id: "draft-123",
        title: "Rascunho",
        author: "Autor",
        status: "draft" as const,
        modality: "donation" as const,
      };
      const publishedBook = {
        ...draftBook,
        status: "available" as const,
      };
      const useCases = stubUseCases({
        getBookById: jest.fn().mockResolvedValue(draftBook as never),
        publishDraft: jest.fn().mockResolvedValue(publishedBook as never),
      });

      const hook = await renderHook(useCases);
      await act(async () => {
        await hook.current[1].loadServerDraft("draft-123");
      });

      let result: unknown = null;
      await act(async () => {
        result = await hook.current[1].submit("user-owner-1");
      });
      expect(result).toMatchObject({ status: "available" });
      expect(useCases.publishDraft).toHaveBeenCalledWith("draft-123", expect.anything(), "user-owner-1");
    });

    it("permite marcar como box e definir quantidade de volumes (Spec 112)", async () => {
      const useCases = stubUseCases();
      const hook = await renderHook(useCases);

      act(() => {
        hook.current[1].setTitle("Coleção Sherlock Holmes");
        hook.current[1].setAuthor("Arthur Conan Doyle");
        hook.current[1].setModality("sale");
        hook.current[1].setPrice("85");
        hook.current[1].setIsBox(true);
        hook.current[1].setBoxVolumesCount("4");
      });

      expect(hook.current[0].isBox).toBe(true);
      expect(hook.current[0].boxVolumesCount).toBe("4");

      await act(async () => {
        await hook.current[1].submit("user-owner-1");
      });

      expect(useCases.createListing).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Coleção Sherlock Holmes",
          isBox: true,
          boxVolumesCount: 4,
        }),
        "user-owner-1",
      );

      // Desmarcar box limpa volumes no input construído
      act(() => {
        hook.current[1].setIsBox(false);
      });
      expect(hook.current[0].isBox).toBe(false);
      expect(hook.current[0].boxVolumesCount).toBe("");
    });
  });
});
