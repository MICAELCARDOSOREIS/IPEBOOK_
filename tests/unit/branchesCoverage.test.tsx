import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

const mockStorageMap = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorageMap.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorageMap.set(key, value);
    }),
    clear: jest.fn(async () => {
      mockStorageMap.clear();
    }),
  },
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Tag } from "@/view/components/Tag";
import { NotFound } from "@/view/components/NotFound";
import { Checkbox } from "@/view/components/Checkbox";
import { usePwaViewModel } from "@/viewmodel/usePwaViewModel";
import { usePersistedSearchFilters, SEARCH_FILTERS_STORAGE_KEY } from "@/viewmodel/usePersistedSearchFilters";
import { useActiveNeighborhood, ACTIVE_NEIGHBORHOOD_STORAGE_KEY } from "@/viewmodel/useActiveNeighborhood";
import { useNavigationBadgesViewModel } from "@/viewmodel/useNavigationBadgesViewModel";
import { useNotificationPreferencesViewModel } from "@/viewmodel/useNotificationPreferencesViewModel";
import { useInviteFriendsViewModel } from "@/viewmodel/useInviteFriendsViewModel";
import { useDraftsViewModel } from "@/viewmodel/useDraftsViewModel";
import { MemoryBlockedUserDataSource } from "@/infra/datasources/memoryBlockedUserDataSource";
import { ShareUseCases } from "@/usecase/shareUseCases";
import { DomainError, ValidationError } from "@/model/errors";

describe("Cobertura direcionada de branches (Branches Coverage Booster)", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockStorageMap.clear();
  });

  describe("Tag (todas as variantes e branches)", () => {
    it("renderiza variantes canônicas em português e inglês com labels padrão", async () => {
      const variantes = {
        sale: "Venda", venda: "Venda", trade: "Troca", troca: "Troca",
        donation: "Doação", doacao: "Doação", reserved: "Reservado",
        reservado: "Reservado", completed: "Concluído", concluido: "Concluído",
        paused: "Pausado", pausado: "Pausado", available: "Disponível",
        disponivel: "Disponível", box: "Box",
      } as const;

      for (const [variant, label] of Object.entries(variantes) as Array<[keyof typeof variantes, string]>) {
        const tela = await render(<Tag variant={variant} />);
        expect(tela.getByRole("text", { name: label })).toBeDefined();
      }
    });

    it("usa fallback para venda quando a variante for desconhecida", async () => {
      // @ts-expect-error teste de fallback defensivo
      const tela = await render(<Tag variant="variante_inexistente" />);
      expect(tela.getByText("Venda")).toBeTruthy();
    });
  });

  describe("NotFound", () => {
    it("renderiza sem botão de explorar quando onExplore não for informado", async () => {
      const onHome = jest.fn();
      const tela = await render(<NotFound onGoHome={onHome} />);
      expect(tela.getByText("Página não encontrada")).toBeTruthy();
      expect(tela.queryByText("Explorar livros")).toBeNull();

      fireEvent.press(tela.getByText("Ir para o início"));
      expect(onHome).toHaveBeenCalled();
    });
  });

  describe("Checkbox", () => {
    it("renderiza desmarcado, com descrição e alterna ao pressionar", async () => {
      const onChange = jest.fn();
      const tela = await render(
        <Checkbox
          label="Aceito os termos"
          checked={false}
          onChange={onChange}
          description="Termos de uso da plataforma"
        />,
      );
      expect(tela.getByText("Aceito os termos")).toBeTruthy();
      expect(tela.getByText("Termos de uso da plataforma")).toBeTruthy();

      fireEvent.press(tela.getByText("Aceito os termos"));
      expect(onChange).toHaveBeenCalledWith(true);
    });

    it("renderiza com erro e estado desabilitado", async () => {
      const onChange = jest.fn();
      const tela = await render(
        <Checkbox
          label="Aceito termos"
          checked={true}
          disabled={true}
          onChange={onChange}
          error="Campo obrigatório"
          accessibilityLabel="Acessível termos"
        />,
      );
      expect(tela.getByText("Campo obrigatório")).toBeTruthy();
      const checkbox = tela.getByRole("checkbox", { name: "Acessível termos" });
      expect(checkbox.props.disabled).toBe(true);
      expect(checkbox.props.accessibilityState).toEqual({ checked: true, disabled: true });
    });
  });

  describe("usePwaViewModel", () => {
    it("assume autoRegister = true por padrão quando a opção for omitida e testa unregister com falha", async () => {
      const mockService = {
        isSupported: jest.fn().mockReturnValue(true),
        register: jest.fn().mockResolvedValue(true),
        unregister: jest.fn().mockResolvedValue(false),
      };

      let hookRes!: ReturnType<typeof usePwaViewModel>;
      function Probe() {
        hookRes = usePwaViewModel({ pwaService: mockService });
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(mockService.register).toHaveBeenCalled();
      expect(hookRes.isRegistered).toBe(true);

      // Testa unregister quando falha (retorna false)
      await React.act(async () => {
        const ok = await hookRes.unregister();
        expect(ok).toBe(false);
      });
      // Permanece true pois a desativação falhou
      expect(hookRes.isRegistered).toBe(true);
    });
  });

  describe("usePersistedSearchFilters", () => {
    it("carrega filtros válidos do storage e persiste novas preferências", async () => {
      await AsyncStorage.setItem(
        SEARCH_FILTERS_STORAGE_KEY,
        JSON.stringify({ filters: { category: "Ficção" }, sortBy: "title" }),
      );

      let hookRes!: ReturnType<typeof usePersistedSearchFilters>;
      function Probe() {
        hookRes = usePersistedSearchFilters();
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes.loaded).toBe(true);
      expect(hookRes.persisted?.sortBy).toBe("title");
      expect(hookRes.persisted?.filters.category).toBe("Ficção");

      // Testa persist
      await React.act(async () => {
        hookRes.persist(hookRes.persisted!.filters, "recent");
      });
      const salvo = await AsyncStorage.getItem(SEARCH_FILTERS_STORAGE_KEY);
      expect(salvo).toContain('"recent"');
    });

    it("trata storage corrompido ou vazio com tolerância a falhas", async () => {
      await AsyncStorage.setItem(SEARCH_FILTERS_STORAGE_KEY, "invalido{json");

      let hookRes!: ReturnType<typeof usePersistedSearchFilters>;
      function Probe() {
        hookRes = usePersistedSearchFilters();
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes.loaded).toBe(true);
      expect(hookRes.persisted).toBeNull();
    });
  });

  describe("useActiveNeighborhood", () => {
    it("migra bairro residencial legado para 'all'", async () => {
      await AsyncStorage.setItem(ACTIVE_NEIGHBORHOOD_STORAGE_KEY, "Centro");

      let hookRes!: ReturnType<typeof useActiveNeighborhood>;
      function Probe() {
        hookRes = useActiveNeighborhood("all");
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes.activeNeighborhood).toBe("all");
    });

    it("mantém bairro não legado e gerencia abertura/fechamento do seletor", async () => {
      await AsyncStorage.setItem(ACTIVE_NEIGHBORHOOD_STORAGE_KEY, "Floresta");

      let hookRes!: ReturnType<typeof useActiveNeighborhood>;
      function Probe() {
        hookRes = useActiveNeighborhood("all");
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes.activeNeighborhood).toBe("Floresta");
      expect(hookRes.isSelectorOpen).toBe(false);

      React.act(() => {
        hookRes.openSelector();
      });
      expect(hookRes.isSelectorOpen).toBe(true);

      React.act(() => {
        hookRes.closeSelector();
      });
      expect(hookRes.isSelectorOpen).toBe(false);

      await React.act(async () => {
        await hookRes.selectNeighborhood("Itacoatiara");
      });
      expect(hookRes.activeNeighborhood).toBe("Itacoatiara");
    });
  });

  describe("useNavigationBadgesViewModel", () => {
    it("retorna zeros quando sessionUserId for nulo", async () => {
      const mockDeps = {
        listReceivedRequests: jest.fn().mockResolvedValue([]),
      };

      let badges!: ReturnType<typeof useNavigationBadgesViewModel>;
      function Probe() {
        badges = useNavigationBadgesViewModel(null, "k1", mockDeps);
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(badges.conversations).toBe(0);
      expect(mockDeps.listReceivedRequests).not.toHaveBeenCalled();
    });

    it("calcula propostas pendentes e escuta alterações em tempo real", async () => {
      let listener!: () => void;
      const mockDeps = {
        listReceivedRequests: jest.fn().mockResolvedValue([
          { request: { status: "pending" } },
          { request: { status: "accepted" } },
        ] as never),
        subscribe: jest.fn().mockImplementation((_uid, onChange) => {
          listener = onChange;
          return () => {};
        }),
      };

      let badges!: ReturnType<typeof useNavigationBadgesViewModel>;
      function Probe() {
        badges = useNavigationBadgesViewModel("user_123", "k1", mockDeps);
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(badges.conversations).toBe(1);
      expect(mockDeps.subscribe).toHaveBeenCalled();

      // Dispara atualização em tempo real
      mockDeps.listReceivedRequests.mockResolvedValueOnce([
        { request: { status: "pending" } },
        { request: { status: "pending" } },
      ] as never);

      await React.act(async () => {
        listener();
      });

      expect(badges.conversations).toBe(2);
    });
  });

  describe("useNotificationPreferencesViewModel", () => {
    it("liga e desliga categorias de notificação tratando erros de persistência", async () => {
      const mockUseCases = {
        getPreferences: jest.fn().mockResolvedValue({
          mutedTypes: ["request_received"],
        }),
        updatePreferences: jest.fn().mockRejectedValue(new Error("falha")), // simula falha
      };

      let hookRes!: ReturnType<typeof useNotificationPreferencesViewModel>;
      function Probe() {
        hookRes = useNotificationPreferencesViewModel("u1", mockUseCases as never);
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      // Tenta ligar proposals e falha
      await React.act(async () => {
        await hookRes[1].setEnabled("proposals", true);
      });

      expect(hookRes[0].error).toBe("Não foi possível salvar suas preferências de notificação.");
    });
  });

  describe("useInviteFriendsViewModel", () => {
    it("compartilha convite com sucesso e trata cancelamento e erros", async () => {
      const mockShareUseCases = {
        buildInviteMessage: jest.fn().mockReturnValue("Convite para o app"),
        buildWhatsAppInviteUrl: jest.fn().mockReturnValue("https://wa.me/?text=convite"),
      };
      const mockShareImageFile = jest.fn().mockResolvedValue(true);

      let hookRes!: ReturnType<typeof useInviteFriendsViewModel>;
      function Probe() {
        hookRes = useInviteFriendsViewModel(mockShareUseCases as never, "https://app.local", mockShareImageFile);
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes[0].inviteMessage).toBe("Convite para o app");
      expect(hookRes[0].inviteUrl).toBe("https://app.local");

      // shareImage
      await React.act(async () => {
        await hookRes[1].shareImage(async () => "file://img.png");
      });
      expect(mockShareImageFile).toHaveBeenCalled();

      // shareToWhatsApp
      await React.act(async () => {
        await hookRes[1].shareToWhatsApp();
      });

      // copyLink
      await React.act(async () => {
        await hookRes[1].copyLink();
      });

      // dismissLinkCopied e dismissShared
      React.act(() => {
        hookRes[1].dismissLinkCopied();
        hookRes[1].dismissShared();
      });
      expect(hookRes[0].linkCopied).toBe(false);
      expect(hookRes[0].shared).toBe(false);
    });
  });

  describe("useDraftsViewModel", () => {
    it("carrega rascunhos, descarta com sucesso e trata erros de descarte", async () => {
      const mockBook = { id: "draft_1", title: "Livro Rascunho" };
      const mockBookUseCases = {
        listDrafts: jest.fn().mockResolvedValue([mockBook]),
        discardDraft: jest.fn().mockResolvedValue(undefined),
      };

      let hookRes!: ReturnType<typeof useDraftsViewModel>;
      function Probe() {
        hookRes = useDraftsViewModel("user_1", mockBookUseCases as never);
        return null;
      }

      await React.act(async () => {
        await render(<Probe />);
      });

      expect(hookRes[0].drafts).toHaveLength(1);

      // Descarte com sucesso
      await React.act(async () => {
        const ok = await hookRes[1].discardDraft("draft_1");
        expect(ok).toBe(true);
      });
      expect(hookRes[0].drafts).toHaveLength(0);

      // Descarte com erro DomainError
      mockBookUseCases.discardDraft.mockRejectedValueOnce(new DomainError("Rascunho não encontrado"));
      await React.act(async () => {
        const ok = await hookRes[1].discardDraft("draft_99");
        expect(ok).toBe(false);
      });
      expect(hookRes[0].discardError).toBe("Rascunho não encontrado");

      // Reload com erro genérico
      mockBookUseCases.listDrafts.mockRejectedValueOnce(new Error("Falha de rede"));
      await React.act(async () => {
        await hookRes[1].reload();
      });
      expect(hookRes[0].error).toContain("Não foi possível carregar seus rascunhos");
    });
  });

  describe("MemoryBlockedUserDataSource (branches de bloqueio e perfis)", () => {
    it("cobre listagem de bloqueios com e sem DataSource de perfil, dados incompletos e remoção", async () => {
      const mockProfileDs = {
        findById: jest.fn().mockImplementation(async (id: string) => {
          if (id === "u_com_tudo") return { name: "Alice", photoUrl: "https://pic.jpg" };
          if (id === "u_sem_foto") return { name: "Bob", photoUrl: undefined };
          return null;
        }),
      };

      const ds = new MemoryBlockedUserDataSource(
        [
          { blockerId: "b1", blockedId: "u_com_tudo" },
          { blockerId: "b1", blockedId: "u_sem_foto", createdAt: "2026-01-01T00:00:00Z" },
          { blockerId: "b1", blockedId: "u_desconhecido" },
        ],
        mockProfileDs as never,
      );

      const list = await ds.listBlocked("b1");
      expect(list).toHaveLength(3);
      expect(list[0].name).toBe("Alice");
      expect(list[0].photoUrl).toBe("https://pic.jpg");
      expect(list[1].name).toBe("Bob");
      expect(list[2].name).toBe("Membro da comunidade");

      // Teste sem profileDataSource
      const dsSemPerfil = new MemoryBlockedUserDataSource([{ blockerId: "b2", blockedId: "u1" }]);
      const listSemPerfil = await dsSemPerfil.listBlocked("b2");
      expect(listSemPerfil[0].name).toBe("Membro da comunidade");

      // block (idempotente)
      await ds.block("b1", "u_novo");
      await ds.block("b1", "u_novo"); // duplicate call
      expect(await ds.isBlocked("b1", "u_novo")).toBe(true);
      expect(await ds.isBlocked("u_novo", "b1")).toBe(true);
      expect(await ds.isBlocked("b1", "u_inexistente")).toBe(false);

      // unblock
      await ds.unblock("b1", "u_novo");
      await ds.unblock("b1", "u_novo"); // index === -1
      expect(await ds.isBlocked("b1", "u_novo")).toBe(false);
    });
  });

  describe("ShareUseCases (branches de montagem de mensagens e URLs)", () => {
    it("valida caminhos de compartilhamento, mensagens formatadas e variações de modalidade", () => {
      const share = new ShareUseCases();

      // buildListingSharePath
      expect(() => share.buildListingSharePath("")).toThrow(ValidationError);
      expect(() => share.buildListingSharePath("   ")).toThrow(ValidationError);
      expect(share.buildListingSharePath("  livro-123 ")).toBe("/livro/livro-123");

      // buildShareMessage variações
      const msgVendaSemPreco = share.buildShareMessage(
        { title: "Dom Casmurro", author: "Machado", modality: "sale", category: "Ficção" },
        "https://app/1",
      );
      expect(msgVendaSemPreco).toContain("Venda");

      const msgBoxComVolumesEBairro = share.buildShareMessage(
        {
          title: "Coleção HP",
          author: "Rowling",
          modality: "trade",
          isBox: true,
          boxVolumesCount: 7,
          condition: "good",
          neighborhood: "Floresta",
        },
        "https://app/2",
      );
      expect(msgBoxComVolumesEBairro).toContain("Box · 7 volumes");
      expect(msgBoxComVolumesEBairro).toContain("Floresta, Piripiri - PI");

      const msgBoxSemVolumesBairroAll = share.buildShareMessage(
        {
          title: "Box Especial",
          author: "Autor",
          modality: "donation",
          isBox: true,
          neighborhood: "all",
        },
        "https://app/3",
      );
      expect(msgBoxSemVolumesBairroAll).toContain("(Box)");
      expect(msgBoxSemVolumesBairroAll).not.toContain("Piripiri - PI");

      // buildWhatsAppShareMessage variações
      const waVendaComPreco = share.buildWhatsAppShareMessage(
        {
          title: "Livro 1",
          author: "Autor 1",
          modality: "sale",
          price: 25.5,
          isBox: true,
          boxVolumesCount: 3,
          neighborhood: "Centro",
          condition: "good",
          category: "Romance",
        },
        "https://app/wa1",
      );
      expect(waVendaComPreco).toContain("R$ 25,50");
      expect(waVendaComPreco).toContain("Box / Coleção (3 volumes)");
      expect(waVendaComPreco).toContain("Bairro Centro");

      const waDoacaoSemBairro = share.buildWhatsAppShareMessage(
        {
          title: "Livro 2",
          author: "Autor 2",
          modality: "donation",
          neighborhood: "Todos os bairros (Piripiri)",
        },
        "https://app/wa2",
      );
      expect(waDoacaoSemBairro).toContain("Doação gratuita");
      expect(waDoacaoSemBairro).toContain("📍 Piripiri · PI");

      // WhatsApp URLs (web vs native)
      expect(share.buildWhatsAppShareUrl("Oi", true)).toContain("https://api.whatsapp.com/send?text=Oi");
      expect(share.buildWhatsAppShareUrl("Oi", false)).toContain("whatsapp://send?text=Oi");

      // Invite message com url vazia
      expect(share.buildInviteMessage("")).toContain("https://ipebook.app");
      expect(share.buildWhatsAppInviteUrl("https://custom.app")).toContain("https%3A%2F%2Fcustom.app");
    });
  });

  describe("Cobertura adicional de branches (searchFilters)", () => {
    it("cobre branches de formatação e filtros de busca", async () => {
      const {
        filterBooks,
        sortBooks,
        describeResults,
        activeFilters,
        removeFilter,
        matchesPrice,
        matchesCategory,
        matchesCondition,
      } = await import("@/viewmodel/searchFilters");

      const books = [
        { id: "1", title: "Livro 1", author: "A", ownerId: "u1", modality: "sale" as const, status: "available" as const, price: 10, neighborhood: "Centro", category: "Didáticos & Concursos", condition: "new" as const },
        { id: "2", title: "Livro 2", author: "B", ownerId: "u2", modality: "trade" as const, status: "available" as const, price: 35, neighborhood: "Floresta", isBox: true, category: "Universitário & Técnico" },
        { id: "3", title: "Livro 3", author: "C", ownerId: "u3", modality: "donation" as const, status: "available" as const, neighborhood: "Centro", category: "Outros" },
      ];

      // matchesPrice branches
      expect(matchesPrice(books[0], "all")).toBe(true);
      expect(matchesPrice(books[0], "under20")).toBe(true);
      expect(matchesPrice(books[1], "under50")).toBe(true);
      expect(matchesPrice(books[2], "free")).toBe(true);

      // matchesCategory branches
      expect(matchesCategory("livro de cálculo universitário", "Universitário & Técnico")).toBe(true);
      expect(matchesCategory("romance ficção", "Literatura & Romance")).toBe(true);
      expect(matchesCategory("quadrinho gibi mangá", "Infantil & Quadrinhos")).toBe(true);
      expect(matchesCategory("autoajuda e espiritualidade", "Desenvolvimento & Espiritualidade")).toBe(true);
      expect(matchesCategory("biografia história", "Outros")).toBe(true);
      expect(matchesCategory(undefined, "Outros")).toBe(false);

      // matchesCondition branches
      expect(matchesCondition(books[0], "new")).toBe(true);
      expect(matchesCondition(books[1], "good")).toBe(true);
      expect(matchesCondition(books[0], "all")).toBe(true);

      // filterBooks com filtros diversos
      expect(filterBooks(books, { term: "Livro", filters: { modality: "sale", priceRange: "all", condition: "all", onlyBoxes: false, category: "all" }, neighborhood: "all" })).toHaveLength(1);
      expect(filterBooks(books, { term: "", filters: { modality: "all", priceRange: "free", condition: "all", onlyBoxes: false, category: "all" }, neighborhood: "all" })).toHaveLength(1);
      expect(filterBooks(books, { term: "", filters: { modality: "all", priceRange: "under20", condition: "all", onlyBoxes: false, category: "all" }, neighborhood: "all" })).toHaveLength(1);
      expect(filterBooks(books, { term: "", filters: { modality: "all", priceRange: "all", condition: "all", onlyBoxes: true, category: "all" }, neighborhood: "all" })).toHaveLength(1);
      expect(filterBooks(books, { term: "", filters: { modality: "all", priceRange: "all", condition: "all", onlyBoxes: false, category: "Didáticos & Concursos" }, neighborhood: "all" })).toHaveLength(1);

      // sortBooks
      expect(sortBooks(books, "price_asc", "all")[0].id).toBe("3");
      expect(sortBooks(books, "price_desc", "all")[0].id).toBe("2");
      expect(sortBooks(books, "title", "all")[0].id).toBe("1");
      expect(sortBooks(books, "recent", "all")).toHaveLength(3);

      // describeResults
      expect(describeResults(0, { modality: "all", priceRange: "all", condition: "all", onlyBoxes: false, category: "all" })).toBe("0 livros disponíveis");
      expect(describeResults(1, { modality: "sale", priceRange: "all", condition: "all", onlyBoxes: false, category: "all" })).toContain("1 livro à venda");
      expect(describeResults(2, { modality: "trade", priceRange: "all", condition: "all", onlyBoxes: false, category: "all" })).toContain("2 livros para troca");
      expect(describeResults(3, { modality: "donation", priceRange: "all", condition: "all", onlyBoxes: false, category: "all" })).toContain("3 livros para doação");

      // activeFilters & removeFilter
      const filtrosCheios = {
        modality: "sale" as const,
        priceRange: "under20" as const,
        condition: "good" as const,
        onlyBoxes: true,
        category: "Didáticos & Concursos",
      };
      const ativos = activeFilters(filtrosCheios);
      expect(ativos.length).toBeGreaterThanOrEqual(4);
      expect(removeFilter(filtrosCheios, "modality").modality).toBe("all");
      expect(removeFilter(filtrosCheios, "priceRange").priceRange).toBe("all");
      expect(removeFilter(filtrosCheios, "condition").condition).toBe("all");
      expect(removeFilter(filtrosCheios, "onlyBoxes").onlyBoxes).toBe(false);
      expect(removeFilter(filtrosCheios, "category").category).toBe("all");
    });
  });
});
