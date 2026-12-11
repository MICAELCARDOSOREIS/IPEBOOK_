import type { BookMetadata } from "@/model/entities/bookMetadata";
import { mapSubjectsToBookCategory } from "@/model/bookCategoryMapper";
import { isValidIsbn, normalizeIsbn } from "@/model/isbn";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import { bindFetch } from "@/infra/services/bindFetch";

const TIMEOUT_MS = 6000;

type BrasilApiIsbn = {
  title?: unknown;
  authors?: unknown;
  publisher?: unknown;
  year?: unknown;
  page_count?: unknown;
  synopsis?: unknown;
  cover_url?: unknown;
  subjects?: unknown;
};

const text = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  // A sinopse às vezes vem com quebras de linha e espaços repetidos.
  const clean = value.replace(/\s+/g, " ").trim();
  return clean || undefined;
};

const positiveInt = (value: unknown, max: number): number | undefined => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : undefined;
};

/**
 * Base brasileira de ISBN (Câmara Brasileira do Livro, pela BrasilAPI): acha edições nacionais que a Open Library
 * não tem e traz editora, ano, páginas e sinopse (Spec 097, ADR 0073). Não traz capa. A lista de autores às vezes
 * inclui tradutores; só o primeiro nome é usado.
 */
export class BrasilApiBookMetadataService implements IBookMetadataService {
  private readonly fetchFn: typeof fetch;

  constructor(fetchFn?: typeof fetch) {
    this.fetchFn = bindFetch(fetchFn);
  }

  private parseResponse(clean: string, data: BrasilApiIsbn): BookMetadata | null {
    const title = text(data.title);
    if (!title) return null;

    const firstAuthor = Array.isArray(data.authors) ? text(data.authors[0]) : undefined;
    const synopsis = text(data.synopsis);
    const publisher = text(data.publisher);
    const pageCount = positiveInt(data.page_count, 20000);
    const publicationYear = positiveInt(data.year, 2100);
    const coverUrl = text(data.cover_url)?.replace(/^http:\/\//i, "https://");
    const category = mapSubjectsToBookCategory(Array.isArray(data.subjects) ? data.subjects : undefined);

    return {
      isbn: clean,
      title,
      author: firstAuthor ?? "Autor desconhecido",
      ...(coverUrl ? { coverUrl } : {}),
      ...(category ? { category } : {}),
      ...(synopsis ? { synopsis } : {}),
      ...(publisher ? { publisher } : {}),
      ...(pageCount ? { pageCount } : {}),
      ...(publicationYear ? { publicationYear } : {}),
    };
  }

  private async fetchProvider(url: string, clean: string): Promise<BookMetadata | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await this.fetchFn(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return null;
      const data = (await response.json()) as BrasilApiIsbn;
      return this.parseResponse(clean, data);
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async lookupByIsbn(rawIsbn: string): Promise<BookMetadata | null> {
    const clean = normalizeIsbn(rawIsbn);
    if (!isValidIsbn(clean)) return null;

    const primary = await this.fetchProvider(`https://brasilapi.com.br/api/isbn/v1/${clean}`, clean);
    if (primary?.coverUrl && primary?.synopsis) {
      return primary;
    }

    // A CBL costuma responder primeiro sem capa/sinopse; consultar o Mercado Editorial traz ambos para livros nacionais.
    const mercado = await this.fetchProvider(
      `https://brasilapi.com.br/api/isbn/v1/${clean}?providers=mercado-editorial`,
      clean,
    );

    if (!primary) return mercado;
    if (!mercado) return primary;

    return {
      isbn: clean,
      title: primary.title,
      author: primary.author !== "Autor desconhecido" ? primary.author : mercado.author,
      ...((primary.coverUrl ?? mercado.coverUrl) ? { coverUrl: primary.coverUrl ?? mercado.coverUrl } : {}),
      ...((primary.category ?? mercado.category) ? { category: primary.category ?? mercado.category } : {}),
      ...((primary.synopsis ?? mercado.synopsis) ? { synopsis: primary.synopsis ?? mercado.synopsis } : {}),
      ...((primary.publisher ?? mercado.publisher) ? { publisher: primary.publisher ?? mercado.publisher } : {}),
      ...((primary.pageCount ?? mercado.pageCount) ? { pageCount: primary.pageCount ?? mercado.pageCount } : {}),
      ...((primary.publicationYear ?? mercado.publicationYear)
        ? { publicationYear: primary.publicationYear ?? mercado.publicationYear }
        : {}),
    };
  }
}
