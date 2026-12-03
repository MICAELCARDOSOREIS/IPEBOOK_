import type { BookMetadata } from "@/model/entities/bookMetadata";
import { isValidIsbn, normalizeIsbn } from "@/model/isbn";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import { toHttps } from "@/infra/services/openLibraryBookMetadataService";

const TIMEOUT_MS = 5000;

/** A miniatura padrão do Google Books é pequena; `zoom=3` pede a capa maior e sem a dobra de página (`edge=curl`). */
export function largeGoogleCover(url: string | undefined): string | undefined {
  const https = toHttps(url);
  if (!https) return undefined;
  return https.replace(/([?&])zoom=\d/, "$1zoom=3").replace(/&edge=curl/, "");
}

/**
 * Segunda fonte de dados do ISBN (Spec 092): a Open Library conhece poucos títulos brasileiros e quase
 * nenhuma capa deles; o Google Books costuma ter ambos.
 */
export class GoogleBooksBookMetadataService implements IBookMetadataService {
  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly apiKey: string | undefined = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY?.trim(),
  ) {}

  private async fetchVolumes(query: string, isbn: string): Promise<BookMetadata | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const keyParam = this.apiKey ? `&key=${encodeURIComponent(this.apiKey)}` : "";
      const response = await this.fetchFn(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=5${keyParam}`,
        { signal: controller.signal, headers: { Accept: "application/json" } },
      );
      if (!response.ok) return null;

      const json = await response.json();
      const items = Array.isArray(json?.items) ? json.items : [];
      const titledItems = items.filter((entry: { volumeInfo?: { title?: unknown } }) => Boolean(entry?.volumeInfo?.title));
      if (titledItems.length === 0) return null;

      const primaryInfo = titledItems[0].volumeInfo;
      let author = "Autor desconhecido";
      for (const entry of titledItems) {
        const authors = entry?.volumeInfo?.authors;
        if (Array.isArray(authors) && authors.length > 0 && String(authors[0]).trim()) {
          author = String(authors[0]).trim();
          break;
        }
      }

      let coverUrl: string | undefined;
      let coverIsLarge = false;
      for (const entry of titledItems) {
        const links = entry?.volumeInfo?.imageLinks;
        if (!links) continue;
        const hiRes = toHttps(links.extraLarge ?? links.large ?? links.medium);
        const fallbackCover = toHttps(links.small) ?? largeGoogleCover(links.thumbnail ?? links.smallThumbnail);
        if (hiRes || fallbackCover) {
          coverUrl = hiRes ?? fallbackCover;
          coverIsLarge = Boolean(coverUrl);
          break;
        }
      }

      let synopsis: string | undefined;
      for (const entry of titledItems) {
        const desc = entry?.volumeInfo?.description;
        if (typeof desc === "string" && desc.trim().length > 0) {
          synopsis = desc.trim();
          break;
        }
        const snippet = entry?.searchInfo?.textSnippet;
        if (typeof snippet === "string" && snippet.trim().length > 0) {
          const cleanSnippet = snippet.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          if (cleanSnippet) {
            synopsis = cleanSnippet;
            break;
          }
        }
      }

      let publisher: string | undefined;
      let pageCount: number | undefined;
      let publicationYear: number | undefined;
      for (const entry of titledItems) {
        const info = entry?.volumeInfo;
        if (!publisher && typeof info?.publisher === "string" && info.publisher.trim().length > 0) {
          publisher = info.publisher.trim();
        }
        if (!pageCount && typeof info?.pageCount === "number" && info.pageCount > 0) {
          pageCount = info.pageCount;
        }
        if (!publicationYear && typeof info?.publishedDate === "string") {
          const match = info.publishedDate.match(/^(\d{4})/);
          if (match) {
            const parsed = Number.parseInt(match[1], 10);
            if (parsed >= 1000 && parsed <= 2100) publicationYear = parsed;
          }
        }
      }

      return {
        isbn,
        title: String(primaryInfo.title).trim(),
        author,
        coverUrl,
        ...(coverIsLarge ? { coverIsLarge: true } : {}),
        ...(synopsis ? { synopsis } : {}),
        ...(publisher ? { publisher } : {}),
        ...(pageCount ? { pageCount } : {}),
        ...(publicationYear ? { publicationYear } : {}),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async lookupByIsbn(rawIsbn: string): Promise<BookMetadata | null> {
    const clean = normalizeIsbn(rawIsbn);
    if (!isValidIsbn(clean)) return null;
    return this.fetchVolumes(`isbn:${clean}`, clean);
  }

  async lookupByTitleAuthor(title: string, author?: string, isbn = ""): Promise<BookMetadata | null> {
    const cleanTitle = title.trim();
    if (!cleanTitle) return null;
    const cleanAuthor = author?.trim();
    const hasKnownAuthor = Boolean(cleanAuthor && cleanAuthor !== "Autor desconhecido");
    const query = hasKnownAuthor
      ? `intitle:${cleanTitle} inauthor:${cleanAuthor}`
      : `intitle:${cleanTitle}`;
    return this.fetchVolumes(query, isbn);
  }
}
