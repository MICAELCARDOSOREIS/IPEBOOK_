import type { BookMetadata } from "@/model/entities/bookMetadata";
import type { IBookMetadataService } from "@/model/services/iBookMetadataService";
import { toIsbn13 } from "@/model/isbn";

const UNKNOWN_AUTHOR = "Autor desconhecido";

/**
 * Consulta as duas fontes ao mesmo tempo e junta o melhor de cada uma (Spec 092): título e autor reais
 * (a Open Library às vezes devolve "Autor desconhecido") e a capa de maior resolução.
 */
export class CompositeBookMetadataService implements IBookMetadataService {
  constructor(private readonly sources: readonly IBookMetadataService[]) {}

  async lookupByIsbn(isbn: string): Promise<BookMetadata | null> {
    const canonicalIsbn = toIsbn13(isbn);
    if (!canonicalIsbn) return null;
    const results = (await Promise.all(this.sources.map((source) => source.lookupByIsbn(canonicalIsbn).catch(() => null)))).filter(
      (item): item is BookMetadata => item !== null,
    );
    if (results.length === 0) return null;

    const [first] = results;
    const knownAuthor = results.find((item) => item.author && item.author !== UNKNOWN_AUTHOR);
    // Capa grande da primeira fonte que tiver; senão a pequena de quem tiver alguma.
    let cover = results.find((item) => item.coverUrl && item.coverIsLarge) ?? results.find((item) => item.coverUrl);

    // Dados da edição (Spec 097): pega de quem tiver, na ordem das fontes.
    const edition = <K extends "synopsis" | "publisher" | "pageCount" | "publicationYear">(key: K) =>
      results.find((item) => item[key] !== undefined)?.[key];
    let category = results.find((item) => item.category)?.category;
    let synopsis = edition("synopsis");
    let publisher = edition("publisher");
    let pageCount = edition("pageCount");
    let publicationYear = edition("publicationYear");

    // Se o ISBN retornou título/autor mas faltou capa ou sinopse, busca edição equivalente por título + autor.
    if ((!cover?.coverUrl || !synopsis) && first.title) {
      const fallbackSources = this.sources.filter(
        (source): source is IBookMetadataService & Required<Pick<IBookMetadataService, "lookupByTitleAuthor">> =>
          typeof source.lookupByTitleAuthor === "function",
      );
      if (fallbackSources.length > 0) {
        const fallbackResults = (
          await Promise.all(
            fallbackSources.map((source) =>
              source.lookupByTitleAuthor(first.title, knownAuthor?.author, first.isbn).catch(() => null),
            ),
          )
        ).filter((item): item is BookMetadata => item !== null);

        if (!cover?.coverUrl) {
          cover =
            fallbackResults.find((item) => item.coverUrl && item.coverIsLarge) ??
            fallbackResults.find((item) => item.coverUrl) ??
            cover;
        }
        if (!category) {
          category = fallbackResults.find((item) => item.category)?.category;
        }
        if (!synopsis) {
          synopsis = fallbackResults.find((item) => item.synopsis)?.synopsis;
        }
        if (!publisher) {
          publisher = fallbackResults.find((item) => item.publisher)?.publisher;
        }
        if (!pageCount) {
          pageCount = fallbackResults.find((item) => item.pageCount)?.pageCount;
        }
        if (!publicationYear) {
          publicationYear = fallbackResults.find((item) => item.publicationYear)?.publicationYear;
        }
      }
    }

    return {
      isbn: first.isbn,
      title: first.title,
      author: knownAuthor?.author ?? first.author,
      coverUrl: cover?.coverUrl,
      ...(cover?.coverIsLarge ? { coverIsLarge: true } : {}),
      ...(category ? { category } : {}),
      ...(synopsis ? { synopsis } : {}),
      ...(publisher ? { publisher } : {}),
      ...(pageCount ? { pageCount } : {}),
      ...(publicationYear ? { publicationYear } : {}),
    };
  }
}
