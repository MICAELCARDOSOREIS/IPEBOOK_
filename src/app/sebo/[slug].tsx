import { useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";
import { RequireAuth } from "@/view/components/RequireAuth";
import { PublicProfile } from "@/view/listings/publicProfile";
import { backOnce, pushOnce, replaceOnce } from "@/view/pushOnce";

/** Rota amigável da vitrine pública de um sebo parceiro (/sebo/<slug>, Spec 146). */
export default function SeboPublico() {
  const { slug } = useLocalSearchParams<{ slug: string }>();

  const content = (
    <PublicProfile
      slug={slug}
      onBack={() => backOnce("/sebos")}
      onRequireSignIn={() =>
        pushOnce(
          slug
            ? { pathname: "/entrar", params: { returnTo: `/sebo/${slug}` } }
            : "/entrar",
        )
      }
      onReportUser={(id, nome) => pushOnce({ pathname: "/denunciar-pessoa/[userId]", params: { userId: id, nome } } as never)}
      onReportListing={(id) => pushOnce(`/denunciar/${id}` as never)}
      onOpenChat={(id) => pushOnce(`/conversa/${id}` as never)}
      onOpenBook={(id) => pushOnce(`/livro/${id}` as never)}
      onOpenProfile={(id) => replaceOnce(`/perfil/${id}` as never)}
      onOpenSebos={() => pushOnce("/sebos" as never)}
      onCreateListing={() => pushOnce("/anunciar" as never)}
      onEditProfile={() => pushOnce("/perfil/editar" as never)}
    />
  );

  if (Platform.OS === "web") {
    return content;
  }

  return (
    <RequireAuth onRequireSignIn={() => replaceOnce("/entrar")}>
      {content}
    </RequireAuth>
  );
}
