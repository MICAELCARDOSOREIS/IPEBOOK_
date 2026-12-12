import { Platform } from "react-native";
import type { BookMetadata } from "@/model/entities/bookMetadata";
import { mapSubjectsToBookCategory } from "@/model/bookCategoryMapper";
import { isBrazilianIsbn, isValidIsbn, normalizeIsbn } from "@/model/isbn";
import { isLikelyEnglishText } from "@/model/validators/bookEdition";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import { bindFetch } from "@/infra/services/bindFetch";

const TIMEOUT_MS = 5000;

/** Capas `http://` são bloqueadas no Android e na web; troca por `https://`. */
export function toHttps(url: string | undefined): string | undefined {
  return url ? url.replace(/^http:\/\//i, "https://") : undefined;
}

export class OpenLibraryBookMetadataService implements IBookMetadataService {
  private readonly fetchFn: typeof fetch;

  constructor(fetchFn?: typeof fetch) {
    this.fetchFn = bindFetch(fetchFn);
  }

  async lookupByIsbn(rawIsbn: string): Promise<BookMetadata | null> {
    const clean = normalizeIsbn(rawIsbn);
    if (!isValidIsbn(clean)) return null;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const bibkey = `ISBN:${clean}`;
      const url = `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(
        bibkey,
      )}&format=json&jscmd=data`;

      const response = await this.fetchFn(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      const json = response.ok ? await response.json() : null;
      const bookData = json?.[bibkey];

      // Prefere a capa grande: a média tinha cerca de 180 px e ficava pixelada no detalhe do livro.
      const large = typeof bookData?.cover?.large === "string" ? bookData.cover.large : undefined;
      let coverUrl = toHttps(large ?? bookData?.cover?.medium ?? undefined);
      let coverIsLarge = Boolean(large);

      let rawSynopsis =
        typeof bookData?.notes === "string" && bookData.notes.trim().length > 0
          ? bookData.notes.trim()
          : Array.isArray(bookData?.excerpts) && typeof bookData.excerpts[0]?.text === "string" && bookData.excerpts[0].text.trim().length > 0
            ? bookData.excerpts[0].text.trim()
            : undefined;

      let editionData: { title?: unknown; works?: Array<{ key?: string }>; publishers?: unknown[]; number_of_pages?: unknown; publish_date?: unknown } | null = null;
      if (!bookData?.title || !rawSynopsis) {
        try {
          const edRes = await this.fetchFn(`https://openlibrary.org/isbn/${encodeURIComponent(clean)}.json`, {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          });
          if (edRes.ok) {
            editionData = await edRes.json();
          }
        } catch {
          editionData = null;
        }
      }

      const title =
        typeof bookData?.title === "string" && bookData.title.trim()
          ? bookData.title.trim()
          : typeof editionData?.title === "string" && editionData.title.trim()
            ? editionData.title.trim()
            : undefined;
      if (!title) return null;

      if (!rawSynopsis && Array.isArray(editionData?.works) && typeof editionData.works[0]?.key === "string") {
        try {
          const workRes = await this.fetchFn(`https://openlibrary.org${editionData.works[0].key}.json`, {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          });
          if (workRes.ok) {
            const workJson = await workRes.json();
            const desc = workJson?.description;
            const descText = typeof desc === "string" ? desc : typeof desc?.value === "string" ? desc.value : undefined;
            if (descText && descText.trim()) {
              rawSynopsis = descText.trim();
            }
          }
        } catch {
          // Segue sem sinopse se o work falhar.
        }
      }

      if (!coverUrl && Platform.OS !== "web") {
        const directCover = `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(clean)}-L.jpg?default=false`;
        try {
          const headRes = await this.fetchFn(directCover, { method: "HEAD", signal: controller.signal });
          if (headRes.ok) {
            coverUrl = directCover;
            coverIsLarge = true;
          }
        } catch {
          // Sem capa direta por ISBN na Open Library.
        }
      }

      const author = Array.isArray(bookData?.authors) && bookData.authors.length > 0
        ? bookData.authors[0].name
        : "Autor desconhecido";

      const publisher =
        Array.isArray(bookData?.publishers) && typeof bookData.publishers[0]?.name === "string" && bookData.publishers[0].name.trim().length > 0
          ? bookData.publishers[0].name.trim()
          : Array.isArray(editionData?.publishers) && typeof editionData.publishers[0] === "string" && editionData.publishers[0].trim().length > 0
            ? editionData.publishers[0].trim()
            : undefined;
      const pageCount =
        typeof bookData?.number_of_pages === "number" && bookData.number_of_pages > 0
          ? bookData.number_of_pages
          : typeof editionData?.number_of_pages === "number" && editionData.number_of_pages > 0
            ? editionData.number_of_pages
            : undefined;
      const rawPublishDate =
        typeof bookData?.publish_date === "string"
          ? bookData.publish_date
          : typeof editionData?.publish_date === "string"
            ? editionData.publish_date
            : undefined;
      let publicationYear: number | undefined;
      if (rawPublishDate) {
        const match = rawPublishDate.match(/(\d{4})/);
        if (match) {
          const parsed = Number.parseInt(match[1], 10);
          if (parsed >= 1000 && parsed <= 2100) publicationYear = parsed;
        }
      }

      const rawSubjects = Array.isArray(bookData?.subjects)
        ? bookData.subjects.map((subject: unknown) =>
            typeof subject === "string"
              ? subject
              : typeof (subject as { name?: unknown })?.name === "string"
                ? (subject as { name: string }).name
                : undefined,
          )
        : undefined;
      const category = mapSubjectsToBookCategory(rawSubjects);

      const filteredSynopsis =
        rawSynopsis && isBrazilianIsbn(clean) && isLikelyEnglishText(rawSynopsis)
          ? undefined
          : rawSynopsis;

      return {
        isbn: clean,
        title,
        author: String(author).trim(),
        coverUrl,
        ...(coverIsLarge ? { coverIsLarge: true } : {}),
        ...(category ? { category } : {}),
        ...(filteredSynopsis ? { synopsis: filteredSynopsis } : {}),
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
}
