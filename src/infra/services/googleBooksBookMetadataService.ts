import { Platform } from "react-native";
import type { BookCategory } from "@/model/entities/book";
import type { BookMetadata } from "@/model/entities/bookMetadata";
import { mapSubjectsToBookCategory } from "@/model/bookCategoryMapper";
import { isBrazilianIsbn, isValidIsbn, normalizeIsbn } from "@/model/isbn";
import { isLikelyEnglishText } from "@/model/validators/bookEdition";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import { bindFetch } from "@/infra/services/bindFetch";
import { toHttps } from "@/infra/services/openLibraryBookMetadataService";

const TIMEOUT_MS = 5000;
const MIN_HD_COVER_BYTES = 5000;

/** Força HTTPS e remove a dobra de página (`edge=curl`), preservando o `zoom` original para evitar o placeholder "image not available" do Google Books. */
export function largeGoogleCover(url: string | undefined): string | undefined {
  const https = toHttps(url);
  if (!https) return undefined;
  return https.replace(/&edge=curl/, "");
}

/** Remove subtítulo ou nome de coleção após separadores comuns quando o título principal tem pelo menos 3 caracteres. */
function simplifyTitle(title: string): string {
  const match = title.match(/^(.{3,}?)\s+(?:-|–|—|:)\s+.+$/);
  return match ? match[1].trim() : title.trim();
}

/** Normaliza texto (sem acentos, minúsculas, espaços simples) para validar correspondência de título no fallback. */
function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Segunda fonte de dados do ISBN (Spec 092): a Open Library conhece poucos títulos brasileiros e quase
 * nenhuma capa deles; o Google Books costuma ter ambos.
 */
export class GoogleBooksBookMetadataService implements IBookMetadataService {
  private readonly fetchFn: typeof fetch;

  constructor(
    fetchFn?: typeof fetch,
    private readonly apiKey: string | undefined = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY?.trim(),
  ) {
    this.fetchFn = bindFetch(fetchFn);
  }

  private async probeHighResCover(volumeId: string, signal: AbortSignal): Promise<string | undefined> {
    if (Platform.OS === "web") return undefined;
    const url = `https://books.google.com/books/publisher/content/images/frontcover/${encodeURIComponent(volumeId)}?fife=w480-h720`;
    try {
      const response = await this.fetchFn(url, { method: "HEAD", signal });
      if (!response.ok) return undefined;
      const contentType = (response.headers?.get("content-type") ?? "").toLowerCase();
      const contentLength = Number.parseInt(response.headers?.get("content-length") ?? "", 10);
      const isValidHd =
        contentType.includes("image/jpeg") ||
        contentType.includes("image/webp") ||
        (contentType.includes("image/") && Number.isFinite(contentLength) && contentLength >= MIN_HD_COVER_BYTES);
      return isValidHd ? url : undefined;
    } catch {
      return undefined;
    }
  }

  private async fetchVolumes(
    query: string,
    isbn: string,
    requiredTitleMatch?: string,
    langRestrict?: string,
  ): Promise<BookMetadata | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const keyParam = this.apiKey ? `&key=${encodeURIComponent(this.apiKey)}` : "";
      const langParam = langRestrict ? `&langRestrict=${encodeURIComponent(langRestrict)}` : "";
      const response = await this.fetchFn(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10${langParam}${keyParam}`,
        { signal: controller.signal, headers: { Accept: "application/json" } },
      );
      if (!response.ok) return null;

      const json = await response.json();
      const items = Array.isArray(json?.items) ? json.items : [];
      let titledItems = items.filter((entry: { volumeInfo?: { title?: unknown } }) => Boolean(entry?.volumeInfo?.title));
      if (requiredTitleMatch) {
        const needle = normalizeForMatch(requiredTitleMatch);
        if (needle) {
          titledItems = titledItems.filter((entry: { volumeInfo?: { title?: unknown } }) => {
            const candidate = normalizeForMatch(String(entry.volumeInfo?.title ?? ""));
            return Boolean(candidate && (candidate.includes(needle) || needle.includes(candidate)));
          });
        }
      }
      if (titledItems.length === 0) return null;

      titledItems.sort((a: { volumeInfo?: { language?: unknown } }, b: { volumeInfo?: { language?: unknown } }) => {
        const aPt = typeof a?.volumeInfo?.language === "string" && a.volumeInfo.language.toLowerCase().startsWith("pt") ? 0 : 1;
        const bPt = typeof b?.volumeInfo?.language === "string" && b.volumeInfo.language.toLowerCase().startsWith("pt") ? 0 : 1;
        return aPt - bPt;
      });

      const brazilianIsbn = isBrazilianIsbn(isbn);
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
      let coverVolumeId: string | undefined;
      for (const entry of titledItems) {
        const links = entry?.volumeInfo?.imageLinks;
        if (!links) continue;
        const hiRes = largeGoogleCover(links.extraLarge ?? links.large ?? links.medium);
        const fallbackCover = largeGoogleCover(links.small ?? links.thumbnail ?? links.smallThumbnail);
        if (hiRes || fallbackCover) {
          coverUrl = hiRes ?? fallbackCover;
          coverIsLarge = Boolean(hiRes);
          if (!hiRes && typeof entry?.id === "string" && entry.id.trim()) {
            coverVolumeId = entry.id.trim();
          }
          break;
        }
      }
      if (!coverIsLarge && coverVolumeId) {
        const verifiedHd = await this.probeHighResCover(coverVolumeId, controller.signal);
        if (verifiedHd) {
          coverUrl = verifiedHd;
          coverIsLarge = true;
        }
      }

      let synopsis: string | undefined;
      for (const entry of titledItems) {
        const lang = typeof entry?.volumeInfo?.language === "string" ? entry.volumeInfo.language.toLowerCase() : "";
        if (brazilianIsbn && lang && !lang.startsWith("pt")) continue;

        const desc = entry?.volumeInfo?.description;
        if (typeof desc === "string" && desc.trim().length > 0) {
          const cleanDesc = desc.trim();
          if (!brazilianIsbn || !isLikelyEnglishText(cleanDesc)) {
            synopsis = cleanDesc;
            break;
          }
        }
        const snippet = entry?.searchInfo?.textSnippet;
        if (typeof snippet === "string" && snippet.trim().length > 0) {
          const cleanSnippet = snippet.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          if (cleanSnippet && (!brazilianIsbn || !isLikelyEnglishText(cleanSnippet))) {
            synopsis = cleanSnippet;
            break;
          }
        }
      }

      let publisher: string | undefined;
      let pageCount: number | undefined;
      let publicationYear: number | undefined;
      let category: BookCategory | undefined;
      for (const entry of titledItems) {
        const info = entry?.volumeInfo;
        if (!category && Array.isArray(info?.categories)) {
          category = mapSubjectsToBookCategory(info.categories);
        }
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
        ...(category ? { category } : {}),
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
    const baseTitle = simplifyTitle(cleanTitle);
    const cleanAuthor = author?.trim();
    const hasKnownAuthor = Boolean(cleanAuthor && cleanAuthor !== "Autor desconhecido");

    let best: BookMetadata | null = null;
    if (hasKnownAuthor) {
      const exactResult = await this.fetchVolumes(`intitle:"${baseTitle}" inauthor:"${cleanAuthor}"`, isbn);
      if (exactResult?.coverUrl || exactResult?.synopsis) {
        best = exactResult;
      } else {
        best = (await this.fetchVolumes(`intitle:"${baseTitle}"`, isbn, baseTitle)) ?? exactResult;
      }
    } else {
      best = await this.fetchVolumes(`intitle:"${baseTitle}"`, isbn, baseTitle);
    }

    // Para ISBN brasileiro cujo fallback só trouxe edições estrangeiras (sem sinopse PT), tenta busca restrita a português.
    if (isBrazilianIsbn(isbn) && !best?.synopsis) {
      const ptResult = await this.fetchVolumes(`intitle:"${baseTitle}"`, isbn, baseTitle, "pt");
      if (ptResult?.synopsis || ptResult?.coverUrl) {
        return {
          ...(best ?? ptResult),
          ...(ptResult.synopsis ? { synopsis: ptResult.synopsis } : {}),
          ...(!best?.coverUrl && ptResult.coverUrl
            ? { coverUrl: ptResult.coverUrl, ...(ptResult.coverIsLarge ? { coverIsLarge: true } : {}) }
            : {}),
        };
      }
    }

    return best;
  }
}
