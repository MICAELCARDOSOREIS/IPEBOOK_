import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { backOnce, pushOnce, replaceOnce } from "@/view/pushOnce";
import { RequireAuth } from "@/view/components/RequireAuth";
import RequestDetailScreen from "@/view/requests/requestDetail";

export default function NegociacaoDetalheRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Recarrega o encontro ao voltar de "Combinar encontro" ou "Reagendar".
  const [focusKey, setFocusKey] = useState(0);
  useFocusEffect(useCallback(() => { setFocusKey((value) => value + 1); }, []));

  return (
    <RequireAuth onRequireSignIn={() => replaceOnce("/entrar")}>
      <RequestDetailScreen
        requestId={id}
        focusKey={focusKey}
        onBack={() => backOnce("/meus-pedidos")}
        onCancelSuccess={(isOwner) => replaceOnce(isOwner ? "/meus-anuncios" : "/meus-pedidos")}
        onRequireSignIn={() => replaceOnce("/entrar")}
        onNavigateToBookDetail={(bookId) => pushOnce(`/livro/${bookId}`)}
        onScheduleMeeting={() => pushOnce(`/negociacao/${id}/encontro` as never)}
        onOpenDelivery={() => pushOnce(`/negociacao/${id}/entrega` as never)}
        onOpenChat={(requestId) => pushOnce(`/conversa/${requestId}` as never)}
      />
    </RequireAuth>
  );
}
