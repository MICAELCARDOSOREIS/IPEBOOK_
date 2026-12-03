import { OPEN_GRAPH_BOOK_COLUMNS, onRequest } from "../../functions/livro/[id]";
import { OPEN_GRAPH_SEBO_COLUMNS, onRequest as onSeboRequest } from "../../functions/sebo/[slug]";
import { BOOK_COLUMNS } from "@/infra/datasources/supabaseBookDataSource";
import { PROFILE_COLUMNS } from "@/infra/datasources/supabaseProfileDataSource";

describe("Cloudflare Pages Function /livro/[id] (Spec 119 / Spec 143)", () => {
  const validBookId = "11111111-2222-4333-8444-555555555555";

  it("enriquece HTML com metadados do livro ao consultar Supabase com sucesso", async () => {
    const mockBook = {
      id: validBookId,
      title: "Torto Arado",
      author: "Itamar Vieira Junior",
      modality: "sale" as const,
      price: 32,
      photo_url: "https://imagens.exemplo.com/torto-arado.jpg",
      neighborhood: "Fonte dos Matos",
      is_box: false,
      box_volumes_count: null,
    };

    const originalHtml = `<!DOCTYPE html><html><head><title>IpêBook</title></head><body><div id="root"></div></body></html>`;

    const fakeNext = jest.fn().mockResolvedValue(
      new Response(originalHtml, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    // Mock global fetch para simular resposta do Supabase REST
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [mockBook],
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    try {
      const response = await onRequest({
        request: new Request(`https://ipebook.app/livro/${validBookId}`),
        params: { id: validBookId },
        env: {
          EXPO_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key",
        },
        next: fakeNext,
        functionPath: "/livro/[id]",
        waitUntil: () => {},
        data: {},
      });

      expect(response.status).toBe(200);
      const text = await response.text();
      expect(text).toContain("<title>Torto Arado · Itamar Vieira Junior | IpêBook Piripiri</title>");
      expect(text).toContain('<meta property="og:title" content="Torto Arado · Itamar Vieira Junior | IpêBook Piripiri" />');
      expect(text).toContain('<meta property="og:image" content="https://imagens.exemplo.com/torto-arado.jpg" />');
      expect(text).toContain("Fonte dos Matos");
      expect(text).toContain("Venda: R$ 32,00");

      const requestedUrl = new URL(String(fetchMock.mock.calls[0][0]));
      expect(requestedUrl.searchParams.get("select")).toBe(OPEN_GRAPH_BOOK_COLUMNS.join(","));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("retorna o HTML original sem chamar Supabase quando id não é um UUID válido (Spec 143 / M5)", async () => {
    const originalHtml = `<!DOCTYPE html><html><head><title>IpêBook</title></head><body></body></html>`;
    const fakeNext = jest.fn().mockImplementation(async () =>
      new Response(originalHtml, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock;

    try {
      for (const badId of ["inexistente", "123&or=(status.eq.draft)", "../etc/passwd"]) {
        const response = await onRequest({
          request: new Request(`https://ipebook.app/livro/${encodeURIComponent(badId)}`),
          params: { id: badId },
          env: {
            EXPO_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
            EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key",
          },
          next: fakeNext,
          functionPath: "/livro/[id]",
          waitUntil: () => {},
          data: {},
        });
        expect(await response.text()).toBe(originalHtml);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("retorna o HTML original caso o livro com UUID válido não seja encontrado no Supabase", async () => {
    const originalHtml = `<!DOCTYPE html><html><head><title>IpêBook</title></head><body></body></html>`;
    const fakeNext = jest.fn().mockResolvedValue(
      new Response(originalHtml, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    try {
      const response = await onRequest({
        request: new Request(`https://ipebook.app/livro/${validBookId}`),
        params: { id: validBookId },
        env: {
          EXPO_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key",
        },
        next: fakeNext,
        functionPath: "/livro/[id]",
        waitUntil: () => {},
        data: {},
      });

      const text = await response.text();
      expect(text).toBe(originalHtml);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("consulta apenas colunas que existem em v2_books (mesmas lidas pelo app)", () => {
    const realColumns = new Set(BOOK_COLUMNS.split(","));
    const unknown = OPEN_GRAPH_BOOK_COLUMNS.filter((column) => !realColumns.has(column));
    expect(unknown).toEqual([]);
  });
});

describe("Cloudflare Pages Function /sebo/[slug] (Spec 146)", () => {
  it("enriquece HTML com metadados do sebo parceiro ao consultar Supabase com sucesso", async () => {
    const mockSebo = {
      id: "sebo-uuid-1",
      name: "Milena Books",
      photo_url: "https://imagens.exemplo.com/milenabookss.jpg",
      social_handle: "@milenabookss",
      store_slug: "milenabookss",
      store_bio: "Acervo de literatura e acadêmicos em Piripiri.",
      store_address: "Centro, Piripiri - PI",
    };

    const originalHtml = `<!DOCTYPE html><html><head><title>IpêBook</title></head><body><div id="root"></div></body></html>`;
    const fakeNext = jest.fn().mockResolvedValue(
      new Response(originalHtml, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [mockSebo],
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    try {
      const response = await onSeboRequest({
        request: new Request("https://ipebook.app/sebo/milenabookss"),
        params: { slug: "milenabookss" },
        env: {
          EXPO_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key",
        },
        next: fakeNext,
        functionPath: "/sebo/[slug]",
        waitUntil: () => {},
        data: {},
      });

      const text = await response.text();
      expect(text).toContain("<title>Milena Books — Sebo Parceiro em Piripiri | IpêBook</title>");
      expect(text).toContain('<meta property="og:url" content="https://ipebook.app/sebo/milenabookss" />');
      expect(text).toContain("Centro, Piripiri - PI");

      const requestedUrl = new URL(String(fetchMock.mock.calls[0][0]));
      expect(requestedUrl.searchParams.get("select")).toBe(OPEN_GRAPH_SEBO_COLUMNS.join(","));
      expect(requestedUrl.searchParams.get("verified_partner")).toBe("eq.true");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("ignora slugs inválidos ou reservados sem consultar Supabase", async () => {
    const originalHtml = `<!DOCTYPE html><html><head><title>IpêBook</title></head><body></body></html>`;
    const fakeNext = jest.fn().mockImplementation(async () =>
      new Response(originalHtml, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }),
    );
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock;

    try {
      for (const badSlug of ["admin", "x", "../etc/passwd", "sebo&or=(id.eq.1)"]) {
        const res = await onSeboRequest({
          request: new Request("https://ipebook.app/sebo/invalid"),
          params: { slug: badSlug },
          env: {
            EXPO_PUBLIC_SUPABASE_URL: "https://fake.supabase.co",
            EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key",
          },
          next: fakeNext,
          functionPath: "/sebo/[slug]",
          waitUntil: () => {},
          data: {},
        });
        expect(await res.text()).toBe(originalHtml);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("consulta apenas colunas que existem em v2_profiles", () => {
    const realColumns = new Set(PROFILE_COLUMNS.split(","));
    const unknown = OPEN_GRAPH_SEBO_COLUMNS.filter((column) => !realColumns.has(column));
    expect(unknown).toEqual([]);
  });
});
