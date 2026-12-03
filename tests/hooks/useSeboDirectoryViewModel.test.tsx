import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { SeboDirectoryEntry } from "@/model/entities/publicProfile";
import { DomainError } from "@/model/errors";
import type { IPublicProfileUseCases } from "@/usecase/iPublicProfileUseCases";
import { useSeboDirectoryViewModel, useVerifiedSeboIds } from "@/viewmodel/useSeboDirectoryViewModel";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mounted: ReactTestRenderer[] = [];

async function renderHook(useCases: IPublicProfileUseCases) {
  let result!: ReturnType<typeof useSeboDirectoryViewModel>;
  function HookProbe() {
    result = useSeboDirectoryViewModel(useCases);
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

afterEach(async () => {
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount());
  });
});

const SEBO_PIRIPIRI: SeboDirectoryEntry = {
  userId: "sebo-1",
  name: "Sebo Exemplo Piripiri",
  joinedAt: "2026-11-15T10:00:00.000Z",
  averageRating: null,
  ratingCount: 0,
  completedNegotiations: 0,
  accountType: "sebo",
  verifiedPartner: true,
  storeSlug: "sebo-exemplo",
  storeAddress: "Praça da Bandeira, Piripiri - PI",
  availableListingsCount: 2,
};

const SEBO_BATALHA: SeboDirectoryEntry = {
  userId: "sebo-2",
  name: "Milena Books",
  joinedAt: "2026-12-01T10:00:00.000Z",
  averageRating: null,
  ratingCount: 0,
  completedNegotiations: 0,
  accountType: "sebo",
  verifiedPartner: true,
  storeSlug: "milenabookss",
  storeBio: "Acervo em Batalha.",
  storeAddress: "Centro, Batalha - PI",
  availableListingsCount: 4,
};

describe("testes de hook: useSeboDirectoryViewModel (Spec 146)", () => {
  it("carrega sebos verificados e filtra por cidade e termo de busca", async () => {
    const useCases: IPublicProfileUseCases = {
      getPublicProfile: jest.fn(),
      updateProfile: jest.fn(),
      listVerifiedSebos: jest.fn().mockResolvedValue([SEBO_PIRIPIRI, SEBO_BATALHA]),
    };

    const hook = await renderHook(useCases);
    expect(hook.current[0].loading).toBe(false);
    expect(hook.current[0].error).toBeNull();
    expect(hook.current[0].filteredSebos).toHaveLength(2);

    await act(async () => {
      hook.current[1].setCityFilter("Batalha");
    });
    expect(hook.current[0].filteredSebos).toHaveLength(1);
    expect(hook.current[0].filteredSebos[0].name).toBe("Milena Books");

    await act(async () => {
      hook.current[1].clearFilters();
      hook.current[1].setQuery("piripiri");
    });
    expect(hook.current[0].filteredSebos).toHaveLength(1);
    expect(hook.current[0].filteredSebos[0].storeSlug).toBe("sebo-exemplo");
  });

  it("expõe erro amigável em falha ao carregar sebos e recarrega com sucesso", async () => {
    const listVerifiedSebos = jest
      .fn()
      .mockRejectedValueOnce(new DomainError("Não foi possível carregar os sebos parceiros."))
      .mockResolvedValueOnce([SEBO_BATALHA]);
    const useCases: IPublicProfileUseCases = {
      getPublicProfile: jest.fn(),
      updateProfile: jest.fn(),
      listVerifiedSebos,
    };

    const hook = await renderHook(useCases);
    expect(hook.current[0].error).toBe("Não foi possível carregar os sebos parceiros.");
    expect(hook.current[0].loading).toBe(false);

    await act(async () => {
      await hook.current[1].reload();
    });
    expect(hook.current[0].error).toBeNull();
    expect(hook.current[0].sebos).toHaveLength(1);
  });

  it("retorna conjunto de IDs de sebos verificados em useVerifiedSeboIds", async () => {
    const useCases: IPublicProfileUseCases = {
      getPublicProfile: jest.fn(),
      updateProfile: jest.fn(),
      listVerifiedSebos: jest.fn().mockResolvedValue([SEBO_PIRIPIRI, SEBO_BATALHA]),
    };

    let ids!: ReadonlySet<string>;
    function IdsProbe() {
      ids = useVerifiedSeboIds(useCases);
      return null;
    }

    await act(async () => {
      mounted.push(create(createElement(IdsProbe)));
    });

    expect(ids.has("sebo-1")).toBe(true);
    expect(ids.has("sebo-2")).toBe(true);
    expect(ids.has("leitor-comum")).toBe(false);
  });
});
