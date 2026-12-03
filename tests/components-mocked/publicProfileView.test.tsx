import { act, fireEvent, render } from "@testing-library/react-native";
import type React from "react";
import { Platform, StyleSheet } from "react-native";
import type { PublicProfile } from "@/model/entities/publicProfile";
import { PublicProfile as PublicProfileView } from "@/view/listings/publicProfile";

jest.mock("@/viewmodel/usePublicProfileViewModel", () => ({ usePublicProfileViewModel: jest.fn() }));
jest.mock("@/viewmodel/useAuthViewModel", () => ({ useAuthViewModel: jest.fn() }));
jest.mock("@/viewmodel/useProfileSafetyViewModel", () => ({ useProfileSafetyViewModel: jest.fn() }));
jest.mock("@/viewmodel/useChatWithUser", () => ({
  ...jest.requireActual<typeof import("@/viewmodel/useChatWithUser")>("@/viewmodel/useChatWithUser"),
  useChatWithUser: jest.fn(),
}));

import * as Linking from "expo-linking";
import { useAuthViewModel } from "@/viewmodel/useAuthViewModel";
import { useChatWithUser } from "@/viewmodel/useChatWithUser";
import { useProfileSafetyViewModel } from "@/viewmodel/useProfileSafetyViewModel";
import { usePublicProfileViewModel } from "@/viewmodel/usePublicProfileViewModel";

const profile = (over: Partial<PublicProfile> = {}): PublicProfile => ({
  userId: "ana",
  name: "Ana Paula",
  joinedAt: "2026-01-10T00:00:00.000Z",
  averageRating: null,
  ratingCount: 0,
  completedNegotiations: 0,
  ...over,
});

const start = jest.fn().mockResolvedValue(undefined);
const loadListings = jest.fn().mockResolvedValue(undefined);
const block = jest.fn().mockResolvedValue(true);
const listingA = { id: "l1", title: "Dom Casmurro", author: "Machado", ownerId: "ana", modality: "trade", status: "available" } as const;

function setup(
  profileValue: PublicProfile | null,
  options: { loading?: boolean; error?: string | null; viewerId?: string } = {},
) {
  jest.mocked(useAuthViewModel).mockReturnValue([
    { user: options.viewerId ? { id: options.viewerId, email: "x@exemplo.com" } : null, loading: false, error: null },
    {} as ReturnType<typeof useAuthViewModel>[1],
  ]);
  const reload = jest.fn().mockResolvedValue(undefined);
  jest.mocked(useChatWithUser).mockImplementation(() => ({ busy: false, notice: null, start }));
  jest.mocked(useProfileSafetyViewModel).mockReturnValue([
    { listings: [listingA], loadingListings: false, blocking: false, blocked: false, error: null },
    { loadListings, block, clearError: jest.fn() },
  ]);
  jest.mocked(usePublicProfileViewModel).mockReturnValue([
    { profile: profileValue, loading: options.loading ?? false, error: options.error ?? null },
    { reload },
  ]);
  return reload;
}

async function renderView(props: Partial<React.ComponentProps<typeof PublicProfileView>> = {}) {
  return render(<PublicProfileView userId="ana" {...props} />);
}

describe("PublicProfile (spec 018 / issue #73)", () => {
  it("mostra indicador de carregamento", async () => {
    setup(null, { loading: true });
    const screen = await renderView();
    expect(screen.getByLabelText("Carregando perfil")).toBeDefined();
  });

  it("mostra nome e data de entrada na comunidade", async () => {
    setup(profile({ name: "Ana Paula" }));
    const screen = await renderView();
    expect(screen.getByText("Ana Paula")).toBeDefined();
    expect(screen.getByText(/Na comunidade desde/)).toBeDefined();
  });

  it("mostra estado claro quando não há avaliações ainda", async () => {
    setup(profile({ ratingCount: 0, averageRating: null }));
    const screen = await renderView();
    expect(screen.getByText("Sem avaliações ainda")).toBeDefined();
  });

  it("mostra média e contagem de avaliações quando existem (plural)", async () => {
    setup(profile({ ratingCount: 2, averageRating: 4.5 }));
    const screen = await renderView();
    expect(screen.getByText("4.5")).toBeDefined();
    expect(screen.getByText("Avaliação média (2 avaliações)")).toBeDefined();
  });

  it("usa singular quando há apenas uma avaliação", async () => {
    setup(profile({ ratingCount: 1, averageRating: 5 }));
    const screen = await renderView();
    expect(screen.getByText("Avaliação média (1 avaliação)")).toBeDefined();
  });

  it("mostra a quantidade de negociações concluídas (plural)", async () => {
    setup(profile({ completedNegotiations: 3 }));
    const screen = await renderView();
    expect(screen.getByText("3")).toBeDefined();
    expect(screen.getByText("Negociações concluídas")).toBeDefined();
  });

  it("usa singular quando há apenas uma negociação concluída", async () => {
    setup(profile({ completedNegotiations: 1 }));
    const screen = await renderView();
    expect(screen.getByText("Negociação concluída")).toBeDefined();
  });

  it("não quebra com data de entrada inválida", async () => {
    setup(profile({ joinedAt: "data-invalida" }));
    const screen = await renderView();
    expect(screen.getByText(/Na comunidade desde/)).toBeDefined();
  });

  it("mostra erro de domínio e permite tentar novamente", async () => {
    const reload = setup(null, { error: "Usuário não encontrado." });
    const screen = await renderView();
    expect(screen.getByRole("alert").props.children).toBe("Usuário não encontrado.");
    await fireEvent.press(screen.getByText("Tentar novamente"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("mostra a rede social quando informada (Spec 006 / Issue #55)", async () => {
    setup(profile({ socialHandle: "@anapaula" }));
    const screen = await renderView();
    expect(screen.getByText("@anapaula")).toBeDefined();
  });

  it("abre o Instagram ao tocar no @ (sem @ duplicado na URL)", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    setup(profile({ socialHandle: "@anapaula" }));
    const screen = await renderView();
    await fireEvent.press(screen.getByLabelText("Abrir Instagram @anapaula"));
    expect(openURL).toHaveBeenCalledWith("https://instagram.com/anapaula");
    openURL.mockRestore();
  });

  it("esconde conversar e denunciar no próprio perfil", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }), { viewerId: "ana" });
    const screen = await renderView();
    expect(screen.queryByLabelText("Conversar com Ana Paula")).toBeNull();
    expect(screen.queryByLabelText("Denunciar ou bloquear")).toBeNull();
  });

  it("não mostra rede social quando ausente", async () => {
    setup(profile({ socialHandle: undefined }));
    const screen = await renderView();
    expect(screen.queryByText(/^@/)).toBeNull();
  });

  it("mostra o avatar com o nome como rótulo acessível", async () => {
    setup(profile({ name: "Ana Paula" }));
    const screen = await renderView();
    expect(screen.getByLabelText("Ana Paula")).toBeDefined();
  });

  it("aciona onBack ao tocar no botão voltar da barra superior", async () => {
    setup(profile());
    const onBack = jest.fn();
    const screen = await renderView({ onBack });
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("inicia a busca da conversa ao tocar no botão de conversa (Spec 091)", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }));
    start.mockClear();
    const screen = await renderView();
    await fireEvent.press(screen.getByText("Conversar com Ana Paula"));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("explica como começar quando ainda não há conversa (Spec 091)", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }));
    jest.mocked(useChatWithUser).mockImplementation(() => ({ busy: false, notice: "Ainda não há conversa com essa pessoa.", start }));
    const screen = await renderView();
    expect(screen.getByText("Ainda não há conversa com essa pessoa.")).toBeDefined();
  });

  it("abre a folha de segurança e bloqueia a pessoa depois de confirmar (Spec 091)", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }), { viewerId: "me" });
    block.mockClear();
    const onBack = jest.fn();
    const screen = await renderView({ onBack });
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar ou bloquear")); });
    expect(screen.getByText("Denunciar um anúncio")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByLabelText("Bloquear Ana Paula")); });
    expect(screen.getByText("Bloquear esta pessoa?")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByText("Bloquear")); });
    expect(block).toHaveBeenCalledTimes(1);
    await act(async () => {});
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("leva à denúncia da pessoa (Spec 091)", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }), { viewerId: "me" });
    const onReportUser = jest.fn();
    const screen = await renderView({ onReportUser });
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar ou bloquear")); });
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar Ana Paula")); });
    expect(onReportUser).toHaveBeenCalledWith("ana", "Ana Paula");
  });

  it("leva à denúncia do anúncio escolhido (Spec 091)", async () => {
    setup(profile({ userId: "ana", name: "Ana Paula" }), { viewerId: "me" });
    loadListings.mockClear();
    const onReportListing = jest.fn();
    const screen = await renderView({ onReportListing });
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar ou bloquear")); });
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar um anúncio de Ana Paula")); });
    expect(screen.getByText("Qual anúncio denunciar?")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByLabelText("Denunciar o anúncio Dom Casmurro")); });
    expect(onReportListing).toHaveBeenCalledWith("l1");
  });

  it("resume o rótulo do botão de conversa mantendo acessibilidade completa para nomes longos", async () => {
    setup(profile({ name: "Biblioteca Comunitária de Piripiri" }));
    const screen = await renderView();
    expect(screen.getByText("Conversar com Biblioteca")).toBeDefined();
    expect(screen.getByLabelText("Conversar com Biblioteca Comunitária de Piripiri")).toBeDefined();
  });

  it("exibe selo, bio, endereço e horário quando é Sebo Parceiro verificado (Spec 146)", async () => {
    setup(
      profile({
        name: "Milena Books",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
        storeBio: "Acervo de literatura e acadêmicos.",
        storeAddress: "Centro, Piripiri - PI",
        storeHours: "Seg a Sáb, 08h às 18h",
        socialHandle: "@milenabookss",
      }),
    );
    const screen = await renderView({ slug: "milenabookss" });
    expect(screen.getByTestId("sebo-partner-badge")).toBeDefined();
    expect(screen.getByTestId("sebo-storefront-info")).toBeDefined();
    expect(screen.getByText("Acervo de literatura e acadêmicos.")).toBeDefined();
    expect(screen.getByText(/Centro, Piripiri - PI/)).toBeDefined();
    expect(screen.getByText(/Seg a Sáb, 08h às 18h/)).toBeDefined();
    expect(screen.getByLabelText("Compartilhar vitrine de Milena Books no WhatsApp")).toBeDefined();
  });

  it("exibe o endereço de Batalha na vitrine sem duplicar Batalha, PI no cabeçalho", async () => {
    setup(
      profile({
        userId: "sebo-batalha",
        name: "Milena Books",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
        storeAddress: "Centro, Batalha - PI",
      }),
    );
    const screen = await renderView({ slug: "milenabookss", onOpenSebos: jest.fn() });
    expect(screen.getByText("Centro, Batalha - PI")).toBeDefined();
    expect(screen.queryByText("Batalha, PI")).toBeNull();
    expect(screen.queryByText("Piripiri, PI")).toBeNull();
  });

  it("encaminha visitante deslogado para entrar ao clicar em Conversar ou Denunciar quando onRequireSignIn existe", async () => {
    setup(profile({ userId: "sebo-1", name: "Milena Books" }));
    start.mockClear();
    const onRequireSignIn = jest.fn();
    const screen = await renderView({ onRequireSignIn });

    await fireEvent.press(screen.getByLabelText("Conversar com Milena Books"));
    await fireEvent.press(screen.getByLabelText("Denunciar ou bloquear"));

    expect(onRequireSignIn).toHaveBeenCalledTimes(2);
    expect(start).not.toHaveBeenCalled();
  });

  it("garante título nível 1, alvo tátil Web >= 48 dp no Instagram, cópia do link e atalhos da loja para o titular", async () => {
    const prevOS = Platform.OS;
    const prevClipboard = (globalThis as { navigator?: { clipboard?: unknown } }).navigator?.clipboard;
    const writeText = jest.fn().mockResolvedValue(undefined);
    Platform.OS = "web";
    Object.defineProperty(globalThis, "navigator", {
      value: { ...(globalThis.navigator ?? {}), clipboard: { writeText } },
      configurable: true,
    });
    const onCreateListing = jest.fn();
    const onEditProfile = jest.fn();

    try {
      setup(
        profile({
          userId: "sebo-1",
          name: "Milena Books",
          accountType: "sebo",
          verifiedPartner: true,
          storeSlug: "milenabookss",
          socialHandle: "@milenabookss",
        }),
        { viewerId: "sebo-1" },
      );

      const screen = await renderView({ slug: "milenabookss", onCreateListing, onEditProfile });
      expect(screen.getByText("Milena Books").props["aria-level"]).toBe(1);

      const socialLink = screen.getByLabelText("Abrir Instagram @milenabookss");
      const socialStyle = StyleSheet.flatten(socialLink.props.style as never) as { minHeight?: number };
      expect(socialStyle.minHeight).toBeGreaterThanOrEqual(48);

      await fireEvent.press(screen.getByLabelText("Copiar link da vitrine de Milena Books"));
      expect(writeText).toHaveBeenCalledWith("https://ipebook.app/sebo/milenabookss");
      expect(screen.getByText("Link copiado!")).toBeDefined();
      expect(screen.getByText("Link da vitrine copiado para compartilhar.").props.accessibilityLiveRegion).toBe("polite");

      expect(screen.getByLabelText("Anunciar livro no seu sebo")).toBeDefined();
      expect(screen.getByTestId("sebo-owner-banner")).toBeDefined();
      expect(screen.getByText("ipebook.app/sebo/milenabookss")).toBeDefined();
      await fireEvent.press(screen.getByLabelText("Anunciar livro no seu sebo"));
      await fireEvent.press(screen.getByLabelText("Editar dados do sebo"));
      expect(onCreateListing).toHaveBeenCalledTimes(1);
      expect(onEditProfile).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = prevOS;
      Object.defineProperty(globalThis, "navigator", {
        value: { ...(globalThis.navigator ?? {}), clipboard: prevClipboard },
        configurable: true,
      });
    }
  });

  it("remove métricas sociais e denúncia da vitrine /sebo/[slug] e leva ao perfil ao tocar em Ver perfil", async () => {
    const onOpenProfile = jest.fn();
    setup(
      profile({
        userId: "sebo-1",
        name: "Milena Books",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
      }),
    );

    const screen = await renderView({ slug: "milenabookss", onOpenProfile });

    expect(screen.getByTestId("sebo-showcase-header")).toBeDefined();
    expect(screen.getByTestId("sebo-showcase-actions")).toBeDefined();
    expect(screen.queryByTestId("sebo-owner-banner")).toBeNull();
    expect(screen.queryByText("WhatsApp")).toBeNull();
    expect(screen.getByLabelText("Compartilhar vitrine de Milena Books no WhatsApp")).toBeDefined();
    expect(screen.queryByText("Sem avaliações ainda")).toBeNull();
    expect(screen.queryByText("Negociações concluídas")).toBeNull();
    expect(screen.queryByText(/Na comunidade desde/)).toBeNull();
    expect(screen.queryByLabelText("Denunciar ou bloquear")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Ver perfil de Milena Books"));
    expect(onOpenProfile).toHaveBeenCalledWith("sebo-1");
  });

  it("exibe métricas, entrada na comunidade, denúncia e atalho para a vitrine ao abrir o perfil do sebo em /perfil/[userId]", async () => {
    const onOpenSebo = jest.fn();
    setup(
      profile({
        userId: "sebo-1",
        name: "Milena Books",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
      }),
    );

    const screen = await renderView({ userId: "sebo-1", onOpenSebo });

    expect(screen.getByText("Sem avaliações ainda")).toBeDefined();
    expect(screen.getByText("Negociações concluídas")).toBeDefined();
    expect(screen.getByText(/Na comunidade desde/)).toBeDefined();
    expect(screen.getByLabelText("Denunciar ou bloquear")).toBeDefined();
    expect(screen.queryByTestId("owner-listings")).toBeNull();
    expect(screen.queryByText(/Acervo de/)).toBeNull();

    await fireEvent.press(screen.getByLabelText("Abrir vitrine do sebo Milena Books"));
    expect(onOpenSebo).toHaveBeenCalledWith("milenabookss");
  });

  it("organiza /perfil/[userId] em duas colunas equilibradas na Web larga", async () => {
    const useIsWideWebModule = await import("@/view/useIsWideWeb");
    const wideSpy = jest.spyOn(useIsWideWebModule, "useIsWideWeb").mockReturnValue(true);

    try {
      setup(
        profile({
          userId: "sebo-1",
          name: "Milena Books",
          accountType: "sebo",
          verifiedPartner: true,
          storeSlug: "milenabookss",
        }),
      );

      const screen = await renderView({ userId: "sebo-1", onOpenSebo: jest.fn() });
      expect(screen.getByTestId("profile-wide-columns")).toBeDefined();
      expect(screen.getByTestId("profile-wide-left")).toBeDefined();
      expect(screen.getByTestId("profile-wide-right")).toBeDefined();
    } finally {
      wideSpy.mockRestore();
    }
  });
});
