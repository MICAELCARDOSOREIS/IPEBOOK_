import type { BookMetadata } from "@/model/entities/bookMetadata";
import { CompositeBookMetadataService } from "@/infra/services/compositeBookMetadataService";
import { GoogleBooksBookMetadataService, largeGoogleCover } from "@/infra/services/googleBooksBookMetadataService";
import { OpenLibraryBookMetadataService, toHttps } from "@/infra/services/openLibraryBookMetadataService";

const ISBN = "9788535914849";
const ok = (body: unknown) => jest.fn().mockResolvedValue({ ok: true, json: async () => body });

describe("capas do ISBN (Spec 092)", () => {
  it("Open Library prefere a capa grande e força https", async () => {
    const fetchFn = ok({ [`ISBN:${ISBN}`]: { title: "Dom Casmurro", authors: [{ name: "Machado" }], cover: { medium: "http://c/m.jpg", large: "http://c/l.jpg" } } });
    const result = await new OpenLibraryBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(result).toMatchObject({ coverUrl: "https://c/l.jpg", coverIsLarge: true });
    const onlyMedium = ok({ [`ISBN:${ISBN}`]: { title: "X", cover: { medium: "http://c/m.jpg" } } });
    const medium = await new OpenLibraryBookMetadataService(onlyMedium as never).lookupByIsbn(ISBN);
    expect(medium?.coverUrl).toBe("https://c/m.jpg");
    expect(medium?.coverIsLarge).toBeUndefined();
    expect(toHttps(undefined)).toBeUndefined();
  });

  it("Google Books devolve título, autor e capa preservando o zoom original sem a dobra de página", async () => {
    const thumb = "http://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api";
    const fetchFn = ok({
      items: [
        {
          volumeInfo: {
            title: " Capitães da Areia ",
            authors: ["Jorge Amado"],
            description: "História dos meninos de Salvador.",
            publisher: "Companhia das Letras",
            pageCount: 280,
            publishedDate: "2008-05-12",
            categories: ["Fiction"],
            imageLinks: { thumbnail: thumb },
          },
        },
      ],
    });
    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(result).toMatchObject({
      title: "Capitães da Areia",
      author: "Jorge Amado",
      category: "Literatura & Romance",
      synopsis: "História dos meninos de Salvador.",
      publisher: "Companhia das Letras",
      pageCount: 280,
      publicationYear: 2008,
    });
    expect(result?.coverIsLarge).toBeUndefined();
    expect(result?.coverUrl).toBe("https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api");
    expect(largeGoogleCover(undefined)).toBeUndefined();
  });

  it("Google Books marca coverIsLarge apenas quando há imagem de alta resolução", async () => {
    const fetchFn = ok({
      items: [
        {
          volumeInfo: {
            title: "Dom Casmurro",
            authors: ["Machado de Assis"],
            imageLinks: {
              thumbnail: "http://books.google.com/books/content?id=abc&zoom=1&edge=curl",
              large: "http://books.google.com/books/content?id=abc&zoom=2&edge=curl",
            },
          },
        },
      ],
    });
    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(result?.coverUrl).toBe("https://books.google.com/books/content?id=abc&zoom=2");
    expect(result?.coverIsLarge).toBe(true);
  });

  it("Google Books simplifica sufixo de coleção e faz fallback só por título filtrando itens não relacionados", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              volumeInfo: {
                title: "O Conde de Monte Cristo",
                authors: ["Alexandre Dumas"],
                description: "Sinopse errada de outro livro.",
                imageLinks: { thumbnail: "http://books.google.com/books/content?id=wrong&zoom=1" },
              },
            },
            {
              volumeInfo: {
                title: "Noites Brancas",
                authors: ["Fiódor Dostoiévski"],
                description: "Jovem sonhador em São Petersburgo.",
                imageLinks: { thumbnail: "http://books.google.com/books/content?id=right&zoom=1&edge=curl" },
              },
            },
          ],
        }),
      });

    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByTitleAuthor(
      "Noites Brancas - Série Ouro",
      "Garnier Editora",
      "9786584956933",
    );

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(decodeURIComponent(String(fetchFn.mock.calls[0][0]))).toContain('q=intitle:"Noites Brancas" inauthor:"Garnier Editora"');
    expect(decodeURIComponent(String(fetchFn.mock.calls[1][0]))).toContain('q=intitle:"Noites Brancas"');
    expect(result).toMatchObject({
      isbn: "9786584956933",
      title: "Noites Brancas",
      author: "Fiódor Dostoiévski",
      synopsis: "Jovem sonhador em São Petersburgo.",
      coverUrl: "https://books.google.com/books/content?id=right&zoom=1",
    });
  });

  it("Google Books promove capa para HD (480x720) quando HEAD confirma imagem real", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: "V6nMEQAAQBAJ",
              volumeInfo: {
                title: "Noites Brancas",
                authors: ["Fiódor Dostoiévski"],
                imageLinks: { thumbnail: "http://books.google.com/books/content?id=V6nMEQAAQBAJ&zoom=1&edge=curl" },
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "image/jpeg", "content-length": "61221" }),
      });

    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result?.coverUrl).toBe(
      "https://books.google.com/books/publisher/content/images/frontcover/V6nMEQAAQBAJ?fife=w480-h720",
    );
    expect(result?.coverIsLarge).toBe(true);
  });

  it("Google Books rejeita placeholder PNG na checagem HD e preserva thumbnail segura", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: "P8IrAAAAYAAJ",
              volumeInfo: {
                title: "A ditadura envergonhada",
                authors: ["Elio Gaspari"],
                imageLinks: { thumbnail: "http://books.google.com/books/content?id=P8IrAAAAYAAJ&zoom=1" },
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "image/png", "content-length": "2488" }),
      });

    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(result?.coverUrl).toBe("https://books.google.com/books/content?id=P8IrAAAAYAAJ&zoom=1");
    expect(result?.coverIsLarge).toBeUndefined();
  });

  it("Google Books mantém thumbnail quando HEAD falha por rede ou CORS", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: "V6nMEQAAQBAJ",
              volumeInfo: {
                title: "Noites Brancas",
                authors: ["Fiódor Dostoiévski"],
                imageLinks: { thumbnail: "http://books.google.com/books/content?id=V6nMEQAAQBAJ&zoom=1" },
              },
            },
          ],
        }),
      })
      .mockRejectedValueOnce(new Error("CORS blocked"));

    const result = await new GoogleBooksBookMetadataService(fetchFn as never).lookupByIsbn(ISBN);
    expect(result?.coverUrl).toBe("https://books.google.com/books/content?id=V6nMEQAAQBAJ&zoom=1");
    expect(result?.coverIsLarge).toBeUndefined();
  });

  it("Google Books trata ISBN inválido, resposta vazia, sem capa, sem autor e falha de rede", async () => {
    const never = jest.fn();
    expect(await new GoogleBooksBookMetadataService(never as never).lookupByIsbn("abc")).toBeNull();
    expect(never).not.toHaveBeenCalled();
    expect(await new GoogleBooksBookMetadataService(ok({ totalItems: 0 }) as never).lookupByIsbn(ISBN)).toBeNull();
    expect(await new GoogleBooksBookMetadataService(jest.fn().mockResolvedValue({ ok: false }) as never).lookupByIsbn(ISBN)).toBeNull();
    expect(await new GoogleBooksBookMetadataService(jest.fn().mockRejectedValue(new Error("rede")) as never).lookupByIsbn(ISBN)).toBeNull();
    const bare = await new GoogleBooksBookMetadataService(ok({ items: [{ volumeInfo: { title: "Sem capa" } }] }) as never).lookupByIsbn(ISBN);
    expect(bare).toMatchObject({ title: "Sem capa", author: "Autor desconhecido", coverUrl: undefined });
    expect(bare?.coverIsLarge).toBeUndefined();
  });

  const source = (value: BookMetadata | null | Error) => ({
    lookupByIsbn: value instanceof Error ? jest.fn().mockRejectedValue(value) : jest.fn().mockResolvedValue(value),
  });

  it("composto junta autor real e a capa de maior resolução", async () => {
    const ol: BookMetadata = { isbn: ISBN, title: "Dom Casmurro", author: "Autor desconhecido", coverUrl: "https://ol/m.jpg" };
    const gb: BookMetadata = { isbn: ISBN, title: "Dom Casmurro (GB)", author: "Machado de Assis", coverUrl: "https://gb/z3.jpg", coverIsLarge: true };
    const result = await new CompositeBookMetadataService([source(ol), source(gb)]).lookupByIsbn(ISBN);
    expect(result).toEqual({ isbn: ISBN, title: "Dom Casmurro", author: "Machado de Assis", coverUrl: "https://gb/z3.jpg", coverIsLarge: true });
  });

  it("composto usa a capa pequena quando é a única, e a única fonte que respondeu", async () => {
    const ol: BookMetadata = { isbn: ISBN, title: "A", author: "B", coverUrl: "https://ol/m.jpg" };
    expect((await new CompositeBookMetadataService([source(ol), source(null)]).lookupByIsbn(ISBN))?.coverUrl).toBe("https://ol/m.jpg");
    expect((await new CompositeBookMetadataService([source(new Error("x")), source(ol)]).lookupByIsbn(ISBN))?.title).toBe("A");
    expect(await new CompositeBookMetadataService([source(null), source(new Error("y"))]).lookupByIsbn(ISBN)).toBeNull();
  });
});
