import type { BookMetadata } from "@/model/entities/bookMetadata";

export interface IBookMetadataService {
  /**
   * Consulta os metadados públicos de um livro a partir de seu código ISBN.
   * Retorna null se não encontrado ou se o ISBN for inválido.
   */
  lookupByIsbn(isbn: string): Promise<BookMetadata | null>;
  /**
   * Busca de contingência por título e autor quando a consulta por ISBN retorna sem capa ou sinopse.
   */
  lookupByTitleAuthor?(title: string, author?: string, isbn?: string): Promise<BookMetadata | null>;
}
