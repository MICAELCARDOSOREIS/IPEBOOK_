import type {
  IMessageDataSource,
  CreateNegotiationMessageDTO,
  MessageSubscriptionCallback,
  MessageSubscriptionStatusCallback,
} from "@/model/datasources/iMessageDataSource";
import type { NegotiationMessage } from "@/model/entities/negotiationMessage";
import { toDomainError } from "@/infra/supabaseErrors";
import { DataSourceError } from "@/model/errors";
import type { SupabaseAppClient } from "@/infra/supabaseClient";
import { subscribePostgresChanges } from "@/infra/supabaseRealtime";

type MessageRow = {
  id: string;
  request_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

const columns = "id,request_id,sender_id,content,created_at";

function mapMessage(row: MessageRow): NegotiationMessage {
  return {
    id: row.id,
    requestId: row.request_id,
    senderId: row.sender_id,
    content: row.content,
    createdAt: row.created_at,
  };
}

/**
 * Persistência de mensagens de negociação em `v2_negotiation_messages` (Spec 061 / ADR 0044).
 */
export class SupabaseMessageDataSource implements IMessageDataSource {
  constructor(private readonly client: SupabaseAppClient) {}

  async getMessagesByRequestId(requestId: string): Promise<NegotiationMessage[]> {
    const { data, error } = await this.client
      .from("v2_negotiation_messages")
      .select(columns)
      .eq("request_id", requestId)
      .order("created_at", { ascending: true });

    if (error) {
      throw new DataSourceError("Não foi possível carregar as mensagens da negociação.");
    }

    return (data ?? []).map((row) => mapMessage(row as MessageRow));
  }

  async getLatestMessagesByRequestIds(requestIds: readonly string[]): Promise<ReadonlyMap<string, NegotiationMessage>> {
    if (requestIds.length === 0) return new Map();
    const { data, error } = await this.client
      .from("v2_negotiation_messages")
      .select(columns)
      .in("request_id", [...requestIds])
      .order("created_at", { ascending: false });
    if (error) throw new DataSourceError("Não foi possível carregar as prévias das conversas.");
    const latest = new Map<string, NegotiationMessage>();
    for (const row of data ?? []) {
      const message = mapMessage(row as MessageRow);
      if (!latest.has(message.requestId)) latest.set(message.requestId, message);
    }
    return latest;
  }

  async sendMessage(dto: CreateNegotiationMessageDTO): Promise<NegotiationMessage> {
    const { data, error } = await this.client
      .from("v2_negotiation_messages")
      .insert({
        request_id: dto.requestId,
        sender_id: dto.senderId,
        content: dto.content,
      })
      .select(columns)
      .single();

    if (error || !data) {
      throw toDomainError(error, "Não foi possível enviar a mensagem. Tente novamente.");
    }

    return mapMessage(data as MessageRow);
  }

  async hideConversation(requestId: string, userId: string): Promise<void> {
    const { error } = await this.client
      .from("v2_hidden_conversations")
      .upsert({ user_id: userId, request_id: requestId, hidden_at: new Date().toISOString() });
    if (error) {
      throw new DataSourceError("Não foi possível apagar a conversa. Tente novamente.");
    }
  }

  async listHiddenConversations(userId: string): Promise<Record<string, string>> {
    const { data, error } = await this.client
      .from("v2_hidden_conversations")
      .select("request_id,hidden_at")
      .eq("user_id", userId);
    if (error) {
      throw new DataSourceError("Não foi possível carregar as conversas.");
    }
    return Object.fromEntries((data ?? []).map((row) => [row.request_id as string, row.hidden_at as string]));
  }

  subscribeToMessages(
    requestId: string,
    onMessage: MessageSubscriptionCallback,
    onStatus?: MessageSubscriptionStatusCallback,
  ): () => void {
    return subscribePostgresChanges<MessageRow>(this.client, {
      channelPrefix: `negotiation-messages:${requestId}`,
      event: "INSERT",
      table: "v2_negotiation_messages",
      filter: `request_id=eq.${requestId}`,
      onPayload: (payload) => {
        if (payload?.new) {
          onMessage(mapMessage(payload.new));
        }
      },
      onStatus,
    });
  }

  subscribeToAllMessages(
    onMessage: MessageSubscriptionCallback,
    onStatus?: MessageSubscriptionStatusCallback,
  ): () => void {
    return subscribePostgresChanges<MessageRow>(this.client, {
      channelPrefix: "negotiation-messages:all",
      event: "INSERT",
      table: "v2_negotiation_messages",
      onPayload: (payload) => {
        if (payload?.new) {
          onMessage(mapMessage(payload.new));
        }
      },
      onStatus,
    });
  }
}
