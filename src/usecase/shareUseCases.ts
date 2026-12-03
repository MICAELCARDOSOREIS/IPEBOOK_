import { ValidationError } from "@/model/errors";
import { BOOK_CONDITION_LABELS, type BookModality } from "@/model/entities/book";
import type { IShareUseCases, ShareableListing } from "@/usecase/iShareUseCases";

const MODALITY_LABELS: Record<BookModality, string> = {
  sale: "Venda",
  trade: "Troca",
  donation: "Doação",
};

export class ShareUseCases implements IShareUseCases {
  buildListingSharePath(bookId: string): string {
    if (!bookId?.trim()) throw new ValidationError("Anúncio inválido.");
    return `/livro/${bookId.trim()}`;
  }

  buildSeboSharePath(target: { slug?: string; userId: string }): string {
    const cleanSlug = target.slug?.trim().toLowerCase();
    if (cleanSlug) return `/sebo/${cleanSlug}`;
    const cleanUserId = target.userId?.trim();
    if (!cleanUserId) throw new ValidationError("Perfil inválido.");
    return `/perfil/${cleanUserId}`;
  }

  buildSeboWhatsAppMessage(sebo: { name: string; storeAddress?: string }, url: string): string {
    const lines = [
      `📚 *${sebo.name.trim()}* no IpêBook`,
      sebo.storeAddress?.trim()
        ? `📍 ${sebo.storeAddress.trim()} · Piripiri, PI`
        : "📍 Piripiri · PI",
      "🌿 Confira o acervo disponível para compra, troca e doação:",
      url.trim(),
    ];
    return lines.join("\n");
  }

  buildShareMessage(listing: ShareableListing, url: string): string {
    const priceText =
      listing.modality === "sale" && listing.price ? ` por R$ ${listing.price.toFixed(2)}` : "";
    const boxText = listing.isBox
      ? ` (Box${listing.boxVolumesCount ? ` · ${listing.boxVolumesCount} volumes` : ""})`
      : "";
    const conditionLabel = listing.condition ? BOOK_CONDITION_LABELS[listing.condition] : null;
    const hasNeighborhood =
      listing.neighborhood &&
      listing.neighborhood !== "Todos os bairros (Piripiri)" &&
      listing.neighborhood !== "all";
    const extras = [
      listing.category,
      conditionLabel,
      hasNeighborhood ? `${listing.neighborhood}, Piripiri - PI` : null,
    ].filter(Boolean);

    const detailsLine = extras.length > 0 ? `\n${extras.join(" · ")}` : "";
    return `"${listing.title}"${boxText} de ${listing.author} — ${MODALITY_LABELS[listing.modality]}${priceText}.${detailsLine}\nConfira no IpêBook: ${url}`;
  }

  buildWhatsAppShareMessage(listing: ShareableListing, url: string): string {
    const boxText = listing.isBox
      ? ` 📦 Box / Coleção${listing.boxVolumesCount ? ` (${listing.boxVolumesCount} volumes)` : ""}`
      : "";

    let modalityText = "";
    if (listing.modality === "sale") {
      const priceFormatted = listing.price ? `R$ ${listing.price.toFixed(2).replace(".", ",")}` : "";
      modalityText = priceFormatted ? `💰 Venda: ${priceFormatted}` : "💰 Venda";
    } else if (listing.modality === "trade") {
      modalityText = "🔄 Disponível para troca";
    } else {
      modalityText = "🎁 Doação gratuita para quem vai ler";
    }

    const conditionLabel = listing.condition ? BOOK_CONDITION_LABELS[listing.condition] : null;
    const detailsText = [listing.category, conditionLabel].filter(Boolean).join(" · ");

    const hasNeighborhood =
      listing.neighborhood &&
      listing.neighborhood !== "Todos os bairros (Piripiri)" &&
      listing.neighborhood !== "all";

    const neighborhoodText = hasNeighborhood
      ? `📍 Bairro ${listing.neighborhood}, Piripiri · PI`
      : "📍 Piripiri · PI";

    const lines = [
      `📚 *${listing.title.trim()}*${boxText}`,
      `✍️ Autor(a): ${listing.author.trim()}`,
      `🌿 ${modalityText}`,
      ...(detailsText ? [`📖 ${detailsText}`] : []),
      neighborhoodText,
      `🤝 Combine a retirada em um ponto recomendado da cidade!`,
      ``,
      `👉 Veja fotos e combine a entrega no IpêBook:`,
      url.trim(),
    ];

    return lines.join("\n");
  }

  buildWhatsAppShareUrl(message: string, isWeb: boolean = false): string {
    const encoded = encodeURIComponent(message);
    if (isWeb) {
      return `https://api.whatsapp.com/send?text=${encoded}`;
    }
    return `whatsapp://send?text=${encoded}`;
  }

  buildInviteMessage(url: string = "https://ipebook.app"): string {
    const targetUrl = url.trim() || "https://ipebook.app";
    return `Oi! Estou usando o IpêBook para trocar, vender e doar livros em Piripiri. Dá uma olhada e participa também da nossa comunidade de leitores:\n${targetUrl}`;
  }

  buildWhatsAppInviteUrl(url?: string): string {
    const message = this.buildInviteMessage(url);
    return this.buildWhatsAppShareUrl(message);
  }
}
