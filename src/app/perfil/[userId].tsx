import { useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";
import { RequireAuth } from "@/view/components/RequireAuth";
import { PublicProfile } from "@/view/listings/publicProfile";
import { backOnce, pushOnce, replaceOnce } from "@/view/pushOnce";

export default function PerfilPublico() {
  const { userId } = useLocalSearchParams<{ userId: string }>();

  const content = (
    <PublicProfile
      userId={userId}
      onBack={() => backOnce("/pesquisa")}
      onRequireSignIn={() =>
        pushOnce(
          userId
            ? { pathname: "/entrar", params: { returnTo: `/perfil/${userId}` } }
            : "/entrar",
        )
      }
      onReportUser={(id, nome) => pushOnce({ pathname: "/denunciar-pessoa/[userId]", params: { userId: id, nome } } as never)}
      onReportListing={(id) => pushOnce(`/denunciar/${id}` as never)}
      onOpenChat={(id) => pushOnce(`/conversa/${id}` as never)}
      onOpenBook={(id) => pushOnce(`/livro/${id}` as never)}
      onOpenSebo={(storeSlug) => replaceOnce(`/sebo/${storeSlug}` as never)}
      onOpenSebos={() => pushOnce("/sebos" as never)}
      onCreateListing={() => pushOnce("/anunciar" as never)}
      onEditProfile={() => pushOnce("/perfil/editar" as never)}
    />
  );

  // Na Web, a vitrine do anunciante ou sebo pode ser consultada sem login (Spec 146).
  if (Platform.OS === "web") {
    return content;
  }

  return (
    <RequireAuth onRequireSignIn={() => replaceOnce("/entrar")}>
      {content}
    </RequireAuth>
  );
}
