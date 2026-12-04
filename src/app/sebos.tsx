import { Platform } from "react-native";
import { RequireAuth } from "@/view/components/RequireAuth";
import { SeboDirectory } from "@/view/listings/seboDirectory";
import { backOnce, pushOnce, replaceOnce } from "@/view/pushOnce";

/** Diretório público de sebos parceiros verificados (`/sebos`, Spec 146). */
export default function SebosRoute() {
  const content = (
    <SeboDirectory
      onBack={() => backOnce("/pesquisa")}
      onOpenSebo={(slug) => pushOnce(`/sebo/${slug}` as never)}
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
