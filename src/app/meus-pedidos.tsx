import { useEffect } from "react";
import { replaceOnce } from "@/view/pushOnce";

/** Mantém links antigos funcionando sem duplicar a tela canônica de Conversas. */
export default function MeusPedidosRoute() {
  useEffect(() => {
    replaceOnce("/conversas");
  }, []);

  return null;
}
