import type { IBookRequestDataSource } from "@/model/datasources/iBookRequestDataSource";
import type { BookRequest, RequestStatus } from "@/model/entities/bookRequest";
import { toDomainError } from "@/infra/supabaseErrors";
import { DataSourceError } from "@/model/errors";
import type { SupabaseAppClient } from "@/infra/supabaseClient";
import { subscribePostgresChanges } from "@/infra/supabaseRealtime";

type RequestRow = {
  id: string;
  listing_id: string;
  requester_id: string;
  status: RequestStatus;
  initial_message?: string | null;
  offered_book_id?: string | null;
};

function mapRequest(row: RequestRow): BookRequest {
  return {
    id: row.id,
    listingId: row.listing_id,
    requesterId: row.requester_id,
    status: row.status,
    initialMessage: row.initial_message ?? undefined,
    offeredBookId: row.offered_book_id ?? undefined,
  };
}

const columns = "id,listing_id,requester_id,status,initial_message,offered_book_id";

export class SupabaseBookRequestDataSource implements IBookRequestDataSource {
  constructor(private readonly client: SupabaseAppClient) {}

  async create(request: Omit<BookRequest, "id">): Promise<BookRequest> {
    const { data, error } = await this.client.from("v2_book_requests").insert({
      listing_id: request.listingId,
      requester_id: request.requesterId,
      status: request.status,
      initial_message: request.initialMessage ?? null,
      offered_book_id: request.offeredBookId ?? null,
    }).select(columns).single();
    if (error || !data) throw toDomainError(error, "Não foi possível solicitar a negociação.");
    return mapRequest(data as RequestRow);
  }

  async findById(id: string): Promise<BookRequest | null> {
    const { data, error } = await this.client.from("v2_book_requests").select(columns).eq("id", id).maybeSingle();
    if (error) throw new DataSourceError("Não foi possível consultar o pedido.");
    return data ? mapRequest(data as RequestRow) : null;
  }

  async listByListing(listingId: string): Promise<readonly BookRequest[]> {
    const { data, error } = await this.client.from("v2_book_requests").select(columns).eq("listing_id", listingId);
    if (error) throw new DataSourceError("Não foi possível carregar os pedidos.");
    return (data as RequestRow[]).map(mapRequest);
  }

  async listByRequester(requesterId: string): Promise<readonly BookRequest[]> {
    const { data, error } = await this.client.from("v2_book_requests").select(columns).eq("requester_id", requesterId);
    if (error) throw new DataSourceError("Não foi possível carregar os pedidos.");
    return (data as RequestRow[]).map(mapRequest);
  }

  async respond(id: string, status: RequestStatus): Promise<BookRequest> {
    if (status === "accepted") return this.acceptAtomically(id);
    const { data, error } = await this.client.from("v2_book_requests").update({ status }).eq("id", id).eq("status", "pending").select(columns).single();
    if (error || !data) throw new DataSourceError("Não foi possível responder ao pedido.");
    return mapRequest(data as RequestRow);
  }

  async acceptAtomically(id: string): Promise<BookRequest> {
    const { data, error } = await this.client.rpc("accept_book_request", { target_request_id: id });
    if (error || !data) throw new DataSourceError("Não foi possível aceitar o pedido.");
    return mapRequest(data as RequestRow);
  }

  async cancelAtomically(id: string): Promise<BookRequest> {
    const { data, error } = await this.client.rpc("cancel_book_request", { target_request_id: id });
    if (error || !data) {
      throw new DataSourceError(
        error?.message ? `Não foi possível cancelar a negociação: ${error.message}` : "Não foi possível cancelar a negociação.",
      );
    }
    return mapRequest(data as RequestRow);
  }

  subscribeToRequest(requestId: string, onChange: () => void): () => void {
    return subscribePostgresChanges(this.client, {
      channelPrefix: `book-requests:${requestId}`,
      event: "*",
      table: "v2_book_requests",
      filter: `id=eq.${requestId}`,
      onPayload: () => onChange(),
    });
  }

  subscribeToAll(onChange: () => void): () => void {
    return subscribePostgresChanges(this.client, {
      channelPrefix: "book-requests:all",
      event: "*",
      table: "v2_book_requests",
      onPayload: () => onChange(),
    });
  }
}
