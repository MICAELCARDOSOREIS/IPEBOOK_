import type { IBookDataSource } from "@/model/datasources/iBookDataSource";
import type { IBookRequestDataSource } from "@/model/datasources/iBookRequestDataSource";
import type { IProfileDataSource } from "@/model/datasources/iProfileDataSource";
import type { Book } from "@/model/entities/book";
import type { BookRequest } from "@/model/entities/bookRequest";
import { ALL_MEETING_POINTS, type MeetingPoint } from "@/model/entities/meetingPoint";
import { AuthError, ValidationError } from "@/model/errors";
import { sanitizeTextInput } from "@/model/validators/textSanitizer";
import type {
  IBookRequestUseCases,
  NegotiationDetail,
  RequestResponse,
  RequestWithListing,
} from "@/usecase/iBookRequestUseCases";

function requireSession(sessionUserId: string | null): string {
  if (!sessionUserId) {
    throw new AuthError("Sessão obrigatória para negociar.");
  }
  return sessionUserId;
}

type Counterpart = { name: string | null; photoUrl: string | null };

export class BookRequestUseCases implements IBookRequestUseCases {
  constructor(
    private readonly books: IBookDataSource,
    private readonly requests: IBookRequestDataSource,
    private readonly profiles?: IProfileDataSource,
  ) {}

  async requestNegotiation(
    listingId: string,
    sessionUserId: string | null,
    options?: { initialMessage?: string; offeredBookId?: string },
  ): Promise<BookRequest> {
    const userId = requireSession(sessionUserId);
    const listing = await this.books.findById(listingId);
    if (!listing) {
      throw new ValidationError("Anúncio não encontrado.");
    }
    // FR-001
    if (listing.ownerId === userId) {
      throw new ValidationError("Você não pode negociar o próprio anúncio.");
    }
    // FR-003
    if (listing.status === "reserved" || listing.status === "delivered") {
      throw new ValidationError("Este anúncio não está mais disponível.");
    }
    // FR-002
    const existing = await this.requests.listByListing(listingId);
    if (existing.some((r) => r.requesterId === userId && r.status === "pending")) {
      throw new ValidationError("Você já tem um pedido pendente para este anúncio.");
    }

    let trimmedMessage: string | undefined;
    if (options?.initialMessage !== undefined && options?.initialMessage !== null) {
      const msg = sanitizeTextInput(options.initialMessage, { allowNewlines: true });
      if (msg.length > 500) {
        throw new ValidationError("A mensagem inicial não pode ultrapassar 500 caracteres.");
      }
      if (msg.length > 0) {
        trimmedMessage = msg;
      }
    }

    let validOfferedBookId: string | undefined;
    if (options?.offeredBookId) {
      const offered = await this.books.findById(options.offeredBookId);
      if (!offered) {
        throw new ValidationError("Livro de troca não encontrado.");
      }
      if (offered.ownerId !== userId) {
        throw new ValidationError("O livro oferecido para troca deve ser de sua propriedade.");
      }
      if (offered.status !== "available") {
        throw new ValidationError("O livro oferecido para troca não está disponível.");
      }
      validOfferedBookId = offered.id;
    }

    return this.requests.create({
      listingId,
      requesterId: userId,
      status: "pending",
      initialMessage: trimmedMessage,
      offeredBookId: validOfferedBookId,
    });
  }

  async listReceivedRequests(sessionUserId: string | null): Promise<readonly RequestWithListing[]> {
    const userId = requireSession(sessionUserId);
    const myListings = await this.books.listByOwner(userId);
    if (myListings.length === 0) return [];

    // Busca os pedidos de todos os anúncios em paralelo (evita cascata N+1 em Conversas/Estante).
    const requestsPerListing = await Promise.all(
      myListings.map((listing) => this.requests.listByListing(listing.id)),
    );

    const requesterIds = new Set<string>();
    const offeredBookIds = new Set<string>();
    for (const requests of requestsPerListing) {
      for (const request of requests) {
        requesterIds.add(request.requesterId);
        if (request.offeredBookId) offeredBookIds.add(request.offeredBookId);
      }
    }

    const [counterpartEntries, offeredBookEntries] = await Promise.all([
      Promise.all(
        [...requesterIds].map(async (id) => [id, await this.findCounterpart(id)] as const),
      ),
      Promise.all(
        [...offeredBookIds].map(async (id) => [id, await this.books.findById(id)] as const),
      ),
    ]);
    const people = new Map<string, Counterpart>(counterpartEntries);
    const offeredBooks = new Map<string, Book | null>(offeredBookEntries);

    const result: RequestWithListing[] = [];
    for (let i = 0; i < myListings.length; i += 1) {
      const listing = myListings[i];
      for (const request of requestsPerListing[i]) {
        const person = people.get(request.requesterId);
        const offeredBook = request.offeredBookId
          ? (offeredBooks.get(request.offeredBookId) ?? null)
          : null;
        result.push({
          request,
          listing,
          requesterName: person?.name ?? null,
          requesterPhotoUrl: person?.photoUrl ?? null,
          offeredBook,
        });
      }
    }
    return result;
  }

  async listSentRequests(sessionUserId: string | null): Promise<readonly RequestWithListing[]> {
    const userId = requireSession(sessionUserId);
    const requests = await this.requests.listByRequester(userId);
    if (requests.length === 0) return [];

    // Deduplica e busca todos os anúncios e livros oferecidos em paralelo.
    const bookIds = new Set<string>();
    for (const request of requests) {
      bookIds.add(request.listingId);
      if (request.offeredBookId) bookIds.add(request.offeredBookId);
    }
    const bookEntries = await Promise.all(
      [...bookIds].map(async (id) => [id, await this.books.findById(id)] as const),
    );
    const booksById = new Map<string, Book | null>(bookEntries);

    const result: RequestWithListing[] = [];
    for (const request of requests) {
      const listing = booksById.get(request.listingId) ?? null;
      if (listing) {
        const offeredBook = request.offeredBookId
          ? (booksById.get(request.offeredBookId) ?? null)
          : null;
        result.push({ request, listing, offeredBook });
      }
    }
    return result;
  }

  async respondToRequest(
    requestId: string,
    response: RequestResponse,
    sessionUserId: string | null,
  ): Promise<BookRequest> {
    const userId = requireSession(sessionUserId);
    const request = await this.requests.findById(requestId);
    if (!request) {
      throw new ValidationError("Pedido não encontrado.");
    }
    const listing: Book | null = await this.books.findById(request.listingId);
    if (!listing || listing.ownerId !== userId) {
      throw new AuthError("Somente quem anunciou pode responder a este pedido.");
    }
    // FR-005
    if (request.status !== "pending") {
      throw new ValidationError("Este pedido já foi respondido.");
    }

    if (response === "reject") {
      return this.requests.respond(request.id, "rejected");
    }

    if (this.requests.acceptAtomically) {
      return this.requests.acceptAtomically(request.id);
    }

    // FR-004
    const accepted = await this.requests.respond(request.id, "accepted");
    const competitors = await this.requests.listByListing(listing.id);
    for (const other of competitors) {
      if (other.id !== request.id && other.status === "pending") {
        await this.requests.respond(other.id, "rejected");
      }
    }
    await this.books.updateStatus(listing.id, "reserved");
    return accepted;
  }

  async cancelRequest(requestId: string, sessionUserId: string | null): Promise<BookRequest> {
    const userId = requireSession(sessionUserId);
    const request = await this.requests.findById(requestId);
    if (!request) {
      throw new ValidationError("Pedido não encontrado.");
    }
    const listing = await this.books.findById(request.listingId);
    const isOwner = listing?.ownerId === userId;
    const isRequester = request.requesterId === userId;
    if (!isRequester && !isOwner) {
      throw new AuthError("Somente os participantes da negociação podem cancelá-la.");
    }
    if (request.status === "rejected" || request.status === "cancelled") {
      throw new ValidationError("Esta negociação já foi encerrada.");
    }
    if (listing?.status === "delivered") {
      throw new ValidationError("Não é possível cancelar após a entrega do livro.");
    }
    if (this.requests.cancelAtomically) {
      return this.requests.cancelAtomically(request.id);
    }
    const cancelled = await this.requests.respond(request.id, "cancelled");
    if (request.status === "accepted" && listing && listing.status === "reserved") {
      await this.books.updateStatus(listing.id, "available");
    }
    return cancelled;
  }

  async getRequestDetail(
    requestId: string,
    sessionUserId: string | null,
  ): Promise<NegotiationDetail> {
    const userId = requireSession(sessionUserId);
    const request = await this.requests.findById(requestId);
    if (!request) {
      throw new ValidationError("Pedido não encontrado.");
    }
    const book = await this.books.findById(request.listingId);
    if (!book) {
      throw new ValidationError("Anúncio não encontrado.");
    }

    const isOwner = book.ownerId === userId;
    const isRequester = request.requesterId === userId;

    if (!isOwner && !isRequester) {
      throw new AuthError("Você não tem permissão para acessar esta negociação.");
    }

    const safeMeetingPoints: readonly MeetingPoint[] = ALL_MEETING_POINTS;

    const counterpartId = isOwner ? request.requesterId : book.ownerId;
    const offeredBook = request.offeredBookId ? await this.books.findById(request.offeredBookId) : null;

    return {
      request,
      book,
      isOwner,
      counterpartId,
      ...(await this.findCounterpart(counterpartId).then((person) => ({
        counterpartName: person.name,
        counterpartPhotoUrl: person.photoUrl,
      }))),
      safeMeetingPoints,
      offeredBook,
    };
  }

  async getActiveRequest(listingId: string, sessionUserId: string | null): Promise<BookRequest | null> {
    if (!sessionUserId) return null;
    try {
      const requests = await this.requests.listByListing(listingId);
      const found = requests.find((r) => r.requesterId === sessionUserId && (r.status === "pending" || r.status === "accepted"));
      if (found) return found;
    } catch {
      // continua para buscar pelos pedidos do solicitante
    }
    try {
      const myRequests = await this.requests.listByRequester(sessionUserId);
      return myRequests.find((r) => r.listingId === listingId && (r.status === "pending" || r.status === "accepted")) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * O encontro de `06.05` identifica a pessoa pelo nome. Uma falha ao ler o perfil não impede
   * acompanhar a negociação: a tela recorre ao identificador. A foto vai junto para o avatar (Spec 084).
   */
  private async findCounterpart(counterpartId: string): Promise<Counterpart> {
    if (!this.profiles) return { name: null, photoUrl: null };
    try {
      const profile = await this.profiles.findById(counterpartId);
      return { name: profile?.name ?? null, photoUrl: profile?.photoUrl ?? null };
    } catch {
      return { name: null, photoUrl: null };
    }
  }
}
