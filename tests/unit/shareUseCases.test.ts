import { ShareUseCases } from "@/usecase/shareUseCases";
import { ValidationError } from "@/model/errors";

describe("ShareUseCases (Spec 019)", () => {
  const useCases = new ShareUseCases();

  it("monta o caminho de compartilhamento do anúncio", () => {
    expect(useCases.buildListingSharePath("b1")).toBe("/livro/b1");
  });

  it("remove espaços nas bordas do identificador", () => {
    expect(useCases.buildListingSharePath("  b1  ")).toBe("/livro/b1");
  });

  it("rejeita identificador vazio", () => {
    expect(() => useCases.buildListingSharePath("")).toThrow(ValidationError);
    expect(() => useCases.buildListingSharePath("   ")).toThrow(ValidationError);
  });

  it("monta mensagem formatada para troca, sem preço (Issue #145)", () => {
    const message = useCases.buildShareMessage(
      { title: "Dom Casmurro", author: "Machado de Assis", modality: "trade" },
      "https://ipebook.app/livro/b1",
    );
    expect(message).toBe(
      '"Dom Casmurro" de Machado de Assis — Troca.\nConfira no IpêBook: https://ipebook.app/livro/b1',
    );
  });

  it("monta mensagem formatada para venda, com preço (Issue #145)", () => {
    const message = useCases.buildShareMessage(
      { title: "O Cortiço", author: "Aluísio Azevedo", modality: "sale", price: 25 },
      "https://ipebook.app/livro/b2",
    );
    expect(message).toBe(
      '"O Cortiço" de Aluísio Azevedo — Venda por R$ 25.00.\nConfira no IpêBook: https://ipebook.app/livro/b2',
    );
  });

  it("monta mensagem formatada para doação", () => {
    const message = useCases.buildShareMessage(
      { title: "A Hora da Estrela", author: "Clarice Lispector", modality: "donation" },
      "https://ipebook.app/livro/b3",
    );
    expect(message).toContain("— Doação.");
  });

  it("monta a URL de compartilhamento do WhatsApp com o texto codificado", () => {
    const url = useCases.buildWhatsAppShareUrl('"Dom Casmurro" de Machado de Assis');
    expect(url).toBe(
      `whatsapp://send?text=${encodeURIComponent('"Dom Casmurro" de Machado de Assis')}`,
    );
  });

  it("monta a URL do WhatsApp Web quando isWeb for verdadeiro (Spec 118)", () => {
    const url = useCases.buildWhatsAppShareUrl("Oi Piripiri", true);
    expect(url).toBe(`https://api.whatsapp.com/send?text=${encodeURIComponent("Oi Piripiri")}`);
  });

  it("monta mensagem rica para WhatsApp com negritos, emojis e Piripiri (Spec 118)", () => {
    const message = useCases.buildWhatsAppShareMessage(
      {
        title: "O Povo Brasileiro",
        author: "Darcy Ribeiro",
        modality: "sale",
        price: 35.5,
        neighborhood: "Centro",
      },
      "https://ipebook.app/livro/b10",
    );

    expect(message).toContain("📚 *O Povo Brasileiro*");
    expect(message).toContain("✍️ Autor(a): Darcy Ribeiro");
    expect(message).toContain("💰 Venda: R$ 35,50");
    expect(message).toContain("📍 Bairro Centro, Piripiri · PI");
    expect(message).toContain("https://ipebook.app/livro/b10");
  });

  it("monta mensagem rica para WhatsApp para troca com box de livros (Spec 118)", () => {
    const message = useCases.buildWhatsAppShareMessage(
      {
        title: "Harry Potter",
        author: "J. K. Rowling",
        modality: "trade",
        isBox: true,
        boxVolumesCount: 7,
      },
      "https://ipebook.app/livro/b11",
    );

    expect(message).toContain("📚 *Harry Potter* 📦 Box / Coleção (7 volumes)");
    expect(message).toContain("🔄 Disponível para troca");
    expect(message).toContain("📍 Piripiri · PI");
  });

  it("monta mensagem rica para WhatsApp para doação com categoria e conservação (Spec 118)", () => {
    const message = useCases.buildWhatsAppShareMessage(
      {
        title: "Quarto de Despejo",
        author: "Carolina Maria de Jesus",
        modality: "donation",
        category: "Literatura",
        condition: "good",
      },
      "https://ipebook.app/livro/b12",
    );

    expect(message).toContain("🎁 Doação gratuita para quem vai ler");
    expect(message).toContain("📖 Literatura · Bom estado");
  });

  it("monta caminho e mensagem de WhatsApp para vitrine de Sebo Parceiro (Spec 146)", () => {
    expect(useCases.buildSeboSharePath({ slug: "MilenaBookss", userId: "u1" })).toBe("/sebo/milenabookss");
    expect(useCases.buildSeboSharePath({ userId: "u1" })).toBe("/perfil/u1");
    expect(() => useCases.buildSeboSharePath({ userId: "" })).toThrow(ValidationError);

    const msg = useCases.buildSeboWhatsAppMessage(
      { name: "Milena Books", storeAddress: "Centro" },
      "https://ipebook.app/sebo/milenabookss",
    );
    expect(msg).toContain("📚 *Milena Books* no IpêBook");
    expect(msg).toContain("📍 Centro · Piripiri, PI");
    expect(msg).toContain("https://ipebook.app/sebo/milenabookss");
  });
});
