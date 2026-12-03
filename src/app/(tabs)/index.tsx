import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import { MainTabsPager } from "@/view/components/MainTabsPager";
import { RequireAuth } from "@/view/components/RequireAuth";
import Home from "@/view/home";
import MyListingsScreen from "@/view/listings/myListings";
import { useMainTabsState } from "@/view/mainTabsState";
import { pushOnce, replaceOnce } from "@/view/pushOnce";
import Search from "@/view/search/search";

export default function Index() {
  const [focusKey, setFocusKey] = useState(0);
  const { scrollToTopTicks } = useMainTabsState();
  useFocusEffect(
    useCallback(() => {
      setFocusKey((key) => key + 1);
    }, []),
  );

  const homeContent = (
    <Home
      focusKey={focusKey}
      scrollToTopTick={scrollToTopTicks.home}
      onNavigateToSignIn={() => pushOnce("/entrar")}
      onNavigateToBookDetail={(bookId) => pushOnce(`/livro/${bookId}`)}
      onNavigateToNotifications={() => pushOnce("/notificacoes")}
      onNavigateToConversations={() => pushOnce("/meus-pedidos")}
      onNavigateToCreateListing={() => pushOnce("/anunciar")}
      onNavigateToProfile={() => pushOnce("/perfil")}
      onNavigateToHelp={() => pushOnce("/ajuda")}
      onNavigateToTerms={() => pushOnce("/termos")}
      onNavigateToSearch={(filter) => {
        const params: Record<string, string> = {};
        if (filter?.modality) params.modalidade = filter.modality;
        if (filter?.neighborhood) params.bairro = filter.neighborhood;
        pushOnce(
          Object.keys(params).length > 0
            ? { pathname: "/pesquisa", params }
            : "/pesquisa",
        );
      }}
    />
  );

  // Na Web e no iOS (`NativeTabs` em `src/app/(tabs)/_layout.tsx`), a Home em `/` exige sessão;
  // sem conta ativa, leva para `/bem-vindo`, de onde é possível entrar, criar conta ou explorar `/pesquisa`.
  if (Platform.OS === "web" || Platform.OS === "ios") {
    return (
      <RequireAuth onRequireSignIn={() => replaceOnce("/bem-vindo")}>
        {homeContent}
      </RequireAuth>
    );
  }

  const searchContent = (
    <Search
      focusKey={focusKey}
      scrollToTopTick={scrollToTopTicks.search}
      onNavigateToBookDetail={(bookId) => pushOnce(`/livro/${bookId}`)}
      onNavigateToFavorites={() => pushOnce("/favoritos")}
      onNavigateToSebos={() => pushOnce("/sebos" as never)}
    />
  );

  const shelfContent = (
    <MyListingsScreen
      focusKey={focusKey}
      scrollToTopTick={scrollToTopTicks.shelf}
      onRequireSignIn={() => replaceOnce("/entrar")}
      onNavigateToCreateListing={() => pushOnce("/anunciar")}
      onNavigateToDrafts={() => pushOnce("/rascunhos" as never)}
      onNavigateToHelp={() => pushOnce("/ajuda")}
      onNavigateToManageListing={(bookId) => pushOnce(`/gerenciar-anuncio/${bookId}` as never)}
      onNavigateToReceivedRequests={() => pushOnce("/pedidos-recebidos")}
      onNavigateToNegotiationDetail={(requestId) => pushOnce(`/conversa/${requestId}` as never)}
    />
  );

  return (
    <RequireAuth onRequireSignIn={() => replaceOnce("/bem-vindo")}>
      <MainTabsPager
        homeContent={homeContent}
        searchContent={searchContent}
        shelfContent={shelfContent}
      />
    </RequireAuth>
  );
}
