import { useCallback, useEffect, useRef, useState } from "react";
import { Clipboard, Platform, Share } from "react-native";
import * as Linking from "expo-linking";
import { DomainError } from "@/model/errors";
import type { IShareUseCases, ShareableListing } from "@/usecase/iShareUseCases";
import { defaultShareImageFile, type ShareImageFile } from "@/viewmodel/shareImageFile";

export type ShareListingState = {
  sharing: boolean;
  linkCopied: boolean;
  error: string | null;
  manualShareLink?: string;
};

export type ShareSeboTarget = {
  userId: string;
  slug?: string;
  name: string;
  storeAddress?: string;
};

export type ShareListingActions = {
  share: (bookId: string, listing?: ShareableListing, capture?: () => Promise<string>) => Promise<void>;
  /** Captura a imagem do anúncio (`capture` devolve o PNG) e abre a folha de compartilhamento (Spec 092). */
  shareImage: (bookId: string, listing: ShareableListing, capture: () => Promise<string>) => Promise<void>;
  /** Atalho do WhatsApp (Spec 118 / ADR 0110): abre o aplicativo com a mensagem formatada, sem a folha do sistema. */
  shareToWhatsApp: (bookId: string, listing: ShareableListing) => Promise<void>;
  /** Atalho do WhatsApp para compartilhar a vitrine pública de um sebo parceiro (Spec 146). */
  shareSeboToWhatsApp?: (sebo: ShareSeboTarget) => Promise<void>;
  /** Copia o link canônico da vitrine pública do sebo parceiro (Spec 146). */
  copySeboLink?: (sebo: Pick<ShareSeboTarget, "userId" | "slug">) => Promise<void>;
  /** Copia apenas o link canônico do anúncio (fallback em folha selecionável quando o navegador bloquear). */
  copyLink?: (bookId: string) => Promise<void>;
  dismissLinkCopied: () => void;
  /** Fecha o aviso de falha exibido na tela; a próxima tentativa também limpa o erro sozinha. */
  dismissError: () => void;
};

const GENERIC_ERROR = "Não foi possível compartilhar o anúncio. Tente novamente.";

/**
 * Endereço público do app. `Linking.createURL` devolvia `exp://` no Expo Go e `ipebook://` nos aplicativos,
 * que o WhatsApp não abre como link: o convite do anúncio precisa de um `https://`.
 */
export const SHARE_BASE_URL = "https://ipebook.app";

type WebNavigatorWithShare = Navigator & { share?: (data: { text?: string; url?: string }) => Promise<void> };

export function useShareListingViewModel(
  useCases: IShareUseCases,
  shareImageFile: ShareImageFile = defaultShareImageFile,
): [ShareListingState, ShareListingActions] {
  const [state, setState] = useState<ShareListingState>({
    sharing: false,
    linkCopied: false,
    error: null,
  });
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const share = useCallback(
    async (bookId: string, listing?: ShareableListing, capture?: () => Promise<string>) => {
      setState({ sharing: true, linkCopied: false, error: null });
      try {
        const path = useCases.buildListingSharePath(bookId);
        const url = `${SHARE_BASE_URL}${path}`;
        const message = listing
          ? useCases.buildWhatsAppShareMessage
            ? useCases.buildWhatsAppShareMessage(listing, url)
            : useCases.buildShareMessage(listing, url)
          : url;

        if (Platform.OS === "web") {
          const webNavigator = navigator as WebNavigatorWithShare;
          if (listing && typeof webNavigator?.share === "function") {
            try {
              // A mensagem já termina com o link: passar `url` também duplicaria o endereço no destino.
              await webNavigator.share({ text: message });
              // A folha do sistema é o próprio retorno; nada foi copiado para a área de transferência.
              if (active.current) setState({ sharing: false, linkCopied: false, error: null });
              return;
            } catch (shareError) {
              const name = (shareError as { name?: string } | null)?.name;
              if (name === "AbortError") {
                if (active.current) setState({ sharing: false, linkCopied: false, error: null });
                return;
              }
            }
          }
          try {
            if (webNavigator.clipboard) {
              await webNavigator.clipboard.writeText(message);
              if (active.current) setState({ sharing: false, linkCopied: true, error: null });
              return;
            }
          } catch {
            // O navegador bloqueou a cópia automática. A tela pode oferecer o link para cópia manual.
          }
          if (active.current) {
            setState({ sharing: false, linkCopied: false, error: GENERIC_ERROR, manualShareLink: url });
          }
        } else {
          if (listing && capture) {
            try {
              const imageUri = await capture();
              const sharedWithFile = await shareImageFile(imageUri, message, "Compartilhar anúncio");
              if (sharedWithFile) {
                if (active.current) setState({ sharing: false, linkCopied: false, error: null });
                return;
              }
            } catch {
              // Prossegue para o compartilhamento nativo do texto com link se a captura falhar
            }
          }
          await Share.share({ message });
          if (active.current) setState({ sharing: false, linkCopied: false, error: null });
        }
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [useCases, shareImageFile],
  );

  const deliverWhatsAppMessage = useCallback(
    async (message: string) => {
      if (Platform.OS === "web") {
        const webNavigator = navigator as WebNavigatorWithShare;
        let shared = false;
        if (typeof webNavigator.share === "function") {
          try {
            await webNavigator.share({ text: message });
            shared = true;
          } catch (shareError) {
            const name = (shareError as { name?: string } | null)?.name;
            // Fechar o menu do navegador não é falha; nada foi compartilhado nem copiado.
            if (name === "AbortError") {
              if (active.current) setState({ sharing: false, linkCopied: false, error: null });
              return;
            }
            // Sem permissão (iframe, falta de gesto do usuário): recorre à área de transferência.
            if (name !== "NotAllowedError") throw shareError;
          }
        }
        if (!shared) {
          const webUrl = useCases.buildWhatsAppShareUrl(message, true);
          let opened = false;
          try {
            if (typeof window !== "undefined" && typeof window.open === "function") {
              const win = window.open(webUrl, "_blank", "noopener,noreferrer");
              opened = Boolean(win);
            }
          } catch {
            opened = false;
          }
          if (!opened) {
            await Linking.openURL(webUrl).catch(() => null);
          }
          if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(message).catch(() => null);
          }
        }
        // Só houve cópia quando a folha do sistema não foi usada com sucesso.
        if (active.current) setState({ sharing: false, linkCopied: !shared, error: null });
        return;
      }

      // Mobile: abre o WhatsApp direto com a mensagem formatada (ADR 0110).
      const whatsappUrl = useCases.buildWhatsAppShareUrl(message, false);
      try {
        await Linking.openURL(whatsappUrl);
      } catch {
        await Share.share({ message });
      }
      if (active.current) setState({ sharing: false, linkCopied: false, error: null });
    },
    [useCases],
  );

  const shareToWhatsApp = useCallback(
    async (bookId: string, listing: ShareableListing) => {
      setState((prev) => ({ ...prev, sharing: true, error: null }));
      try {
        const path = useCases.buildListingSharePath(bookId);
        const url = `${SHARE_BASE_URL}${path}`;
        const message = useCases.buildWhatsAppShareMessage
          ? useCases.buildWhatsAppShareMessage(listing, url)
          : useCases.buildShareMessage(listing, url);
        await deliverWhatsAppMessage(message);
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [useCases, deliverWhatsAppMessage],
  );

  const resolveSeboPath = useCallback(
    (sebo: Pick<ShareSeboTarget, "userId" | "slug">) =>
      useCases.buildSeboSharePath
        ? useCases.buildSeboSharePath({ slug: sebo.slug, userId: sebo.userId })
        : sebo.slug
          ? `/sebo/${sebo.slug}`
          : `/perfil/${sebo.userId}`,
    [useCases],
  );

  const shareSeboToWhatsApp = useCallback(
    async (sebo: ShareSeboTarget) => {
      setState((prev) => ({ ...prev, sharing: true, error: null }));
      try {
        const path = resolveSeboPath(sebo);
        const url = `${SHARE_BASE_URL}${path}`;
        const message = useCases.buildSeboWhatsAppMessage
          ? useCases.buildSeboWhatsAppMessage({ name: sebo.name, storeAddress: sebo.storeAddress }, url)
          : `Confira os livros de ${sebo.name} no IpêBook: ${url}`;
        await deliverWhatsAppMessage(message);
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [useCases, resolveSeboPath, deliverWhatsAppMessage],
  );

  const shareImage = useCallback(
    async (bookId: string, listing: ShareableListing, capture: () => Promise<string>) => {
      setState((prev) => ({ ...prev, sharing: true, error: null }));
      try {
        const url = `${SHARE_BASE_URL}${useCases.buildListingSharePath(bookId)}`;
        const message = useCases.buildShareMessage(listing, url);
        if (Platform.OS === "web") {
          // Na web não há arquivo para a folha do sistema: copia o texto com o link.
          await navigator.clipboard.writeText(message);
          if (active.current) setState({ sharing: false, linkCopied: true, error: null });
          return;
        }
        const shared = await shareImageFile(await capture(), message, "Compartilhar anúncio");
        if (!shared) await Share.share({ message });
        if (active.current) setState({ sharing: false, linkCopied: false, error: null });
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [useCases, shareImageFile],
  );

  const copyUrlToClipboard = useCallback(async (url: string) => {
    if (Platform.OS === "web") {
      const webNavigator = typeof navigator !== "undefined" ? (navigator as WebNavigatorWithShare) : undefined;
      try {
        if (webNavigator?.clipboard?.writeText) {
          await webNavigator.clipboard.writeText(url);
          if (active.current) setState({ sharing: false, linkCopied: true, error: null });
          return;
        }
      } catch {
        // Navegador bloqueou a cópia automática: oferece o campo selecionável.
      }
      if (active.current) {
        setState({ sharing: false, linkCopied: false, error: null, manualShareLink: url });
      }
      return;
    }

    if (typeof Clipboard?.setString === "function") {
      Clipboard.setString(url);
      if (active.current) setState({ sharing: false, linkCopied: true, error: null });
      return;
    }
    await Share.share({ message: url });
    if (active.current) setState({ sharing: false, linkCopied: false, error: null });
  }, []);

  const copyLink = useCallback(
    async (bookId: string) => {
      setState((prev) => ({ ...prev, sharing: true, error: null, manualShareLink: undefined }));
      try {
        const url = `${SHARE_BASE_URL}${useCases.buildListingSharePath(bookId)}`;
        await copyUrlToClipboard(url);
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [useCases, copyUrlToClipboard],
  );

  const copySeboLink = useCallback(
    async (sebo: Pick<ShareSeboTarget, "userId" | "slug">) => {
      setState((prev) => ({ ...prev, sharing: true, error: null, manualShareLink: undefined }));
      try {
        const url = `${SHARE_BASE_URL}${resolveSeboPath(sebo)}`;
        await copyUrlToClipboard(url);
      } catch (error) {
        if (active.current) {
          setState({
            sharing: false,
            linkCopied: false,
            error: error instanceof DomainError ? error.message : GENERIC_ERROR,
          });
        }
      }
    },
    [resolveSeboPath, copyUrlToClipboard],
  );

  const dismissLinkCopied = useCallback(() => {
    setState((prev) => ({ ...prev, linkCopied: false }));
  }, []);

  const dismissError = useCallback(() => {
    setState((prev) => (prev.error || prev.manualShareLink
      ? { sharing: prev.sharing, linkCopied: prev.linkCopied, error: null }
      : prev));
  }, []);

  return [
    state,
    {
      share,
      shareImage,
      shareToWhatsApp,
      shareSeboToWhatsApp,
      copySeboLink,
      copyLink,
      dismissLinkCopied,
      dismissError,
    },
  ];
}
