import { useCallback, useRef, useState } from "react";
import type { RequestWithListing } from "@/usecase/iBookRequestUseCases";

export type ChatWithUserDeps = {
  listSentRequests: (sessionUserId: string | null) => Promise<readonly RequestWithListing[]>;
  listReceivedRequests: (sessionUserId: string | null) => Promise<readonly RequestWithListing[]>;
};

export const NO_CONVERSATION_MESSAGE =
  "Não há conversa ativa com essa pessoa. Para começar outra, peça um livro disponível e aguarde a proposta ser aceita.";
const LOAD_ERROR = "Não foi possível abrir a conversa. Tente novamente.";

/** Negociação aceita e ainda reservada entre a pessoa logada e `userId`. */
export function findAcceptedRequestWith(
  userId: string,
  sent: readonly RequestWithListing[],
  received: readonly RequestWithListing[],
): string | null {
  const fromSent = sent.find((e) => e.request.status === "accepted" && e.listing.status === "reserved" && e.listing.ownerId === userId);
  if (fromSent) return fromSent.request.id;
  const fromReceived = received.find((e) => e.request.status === "accepted" && e.listing.status === "reserved" && e.request.requesterId === userId);
  return fromReceived?.request.id ?? null;
}

/**
 * "Conversar" no perfil público (Spec 091): abre uma negociação aceita e ainda em andamento,
 * ou explica como começar outra. Ignora toque repetido enquanto busca.
 */
export function useChatWithUser(
  sessionUserId: string | null,
  userId: string,
  onOpenChat: (requestId: string) => void,
  deps: ChatWithUserDeps,
): { busy: boolean; notice: string | null; start: () => Promise<void> } {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const running = useRef(false);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const [sent, received] = await Promise.all([deps.listSentRequests(sessionUserId), deps.listReceivedRequests(sessionUserId)]);
      const requestId = findAcceptedRequestWith(userId, sent, received);
      if (requestId) onOpenChat(requestId);
      else setNotice(NO_CONVERSATION_MESSAGE);
    } catch {
      setNotice(LOAD_ERROR);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [sessionUserId, userId, onOpenChat, deps]);

  return { busy, notice, start };
}
