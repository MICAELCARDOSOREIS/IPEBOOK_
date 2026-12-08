import { MemoryBookDataSource } from "@/infra/datasources/memoryBookDataSource";
import { MemoryBookRequestDataSource } from "@/infra/datasources/memoryBookRequestDataSource";
import { MemoryProfileDataSource } from "@/infra/datasources/memoryProfileDataSource";
import { MemoryRatingDataSource } from "@/infra/datasources/memoryRatingDataSource";
import type { Book } from "@/model/entities/book";
import { DataSourceError, ValidationError } from "@/model/errors";
import { PublicProfileUseCases } from "@/usecase/publicProfileUseCases";

const listing: Book = {
  id: "listing-1",
  title: "Quarto de Despejo",
  author: "Carolina Maria de Jesus",
  ownerId: "ana",
  modality: "donation",
  status: "available",
};

describe("perfil público do anunciante (spec 018)", () => {
  let books: MemoryBookDataSource;
  let requests: MemoryBookRequestDataSource;
  let profiles: MemoryProfileDataSource;
  let ratings: MemoryRatingDataSource;
  let useCases: PublicProfileUseCases;

  beforeEach(() => {
    books = new MemoryBookDataSource([listing]);
    requests = new MemoryBookRequestDataSource();
    profiles = new MemoryProfileDataSource();
    ratings = new MemoryRatingDataSource();
    useCases = new PublicProfileUseCases(profiles, ratings, books, requests);
  });

  it("exige um userId", async () => {
    await expect(useCases.getPublicProfile("")).rejects.toBeInstanceOf(ValidationError);
  });

  it("cria perfil com nome padrão e sem avaliações na primeira consulta", async () => {
    const profile = await useCases.getPublicProfile("ana");
    expect(profile.userId).toBe("ana");
    expect(profile.name).toBeTruthy();
    expect(profile.joinedAt).toBeTruthy();
    expect(profile.averageRating).toBeNull();
    expect(profile.ratingCount).toBe(0);
    expect(profile.completedNegotiations).toBe(0);
  });

  it("mantém o mesmo nome e data de entrada em consultas seguintes", async () => {
    const first = await useCases.getPublicProfile("ana");
    const second = await useCases.getPublicProfile("ana");
    expect(second.name).toBe(first.name);
    expect(second.joinedAt).toBe(first.joinedAt);
  });

  it("agrega a média e a contagem de avaliações recebidas", async () => {
    await ratings.create({ raterId: "bob", ratedUserId: "ana", requestId: "r1", score: 4 });
    await ratings.create({ raterId: "carol", ratedUserId: "ana", requestId: "r2", score: 5 });
    const profile = await useCases.getPublicProfile("ana");
    expect(profile.averageRating).toBeCloseTo(4.5);
    expect(profile.ratingCount).toBe(2);
  });

  it("ignora autoavaliações na média e na contagem", async () => {
    await ratings.create({ raterId: "ana", ratedUserId: "ana", requestId: "r1", score: 1 });
    await ratings.create({ raterId: "bob", ratedUserId: "ana", requestId: "r2", score: 5 });
    const profile = await useCases.getPublicProfile("ana");
    expect(profile.averageRating).toBe(5);
    expect(profile.ratingCount).toBe(1);
  });

  it("conta negociações concluídas (aceitas) como dono e como solicitante", async () => {
    const asOwner = await requests.create({ listingId: "listing-1", requesterId: "bob", status: "pending" });
    await requests.respond(asOwner.id, "accepted");

    const { id: _unusedId, ...listingWithoutId } = listing;
    const { id: otherListingId } = await books.create({ ...listingWithoutId, ownerId: "carol" });
    const asRequester = await requests.create({ listingId: otherListingId, requesterId: "ana", status: "pending" });
    await requests.respond(asRequester.id, "accepted");

    await requests.create({ listingId: "listing-1", requesterId: "dave", status: "pending" });

    const profile = await useCases.getPublicProfile("ana");
    expect(profile.completedNegotiations).toBe(2);
  });

  describe("edição do perfil próprio (spec 006 / issue #55)", () => {
    it("exige um userId", async () => {
      await expect(useCases.updateProfile("", { name: "Ana" })).rejects.toBeInstanceOf(ValidationError);
    });

    it("exige um nome não vazio", async () => {
      await expect(useCases.updateProfile("ana", { name: "   " })).rejects.toBeInstanceOf(ValidationError);
    });

    it("rejeita nome maior que o limite", async () => {
      await expect(useCases.updateProfile("ana", { name: "a".repeat(61) })).rejects.toBeInstanceOf(ValidationError);
    });

    it("rejeita link de foto que não é https", async () => {
      await expect(
        useCases.updateProfile("ana", { name: "Ana", photoUrl: "ftp://exemplo.com/foto.png" }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        useCases.updateProfile("ana", { name: "Ana", photoUrl: "http://exemplo.com/foto.png" }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it("remove tags e scripts do nome público antes de salvar", async () => {
      const updated = await useCases.updateProfile("ana", {
        name: "  <script>alert(1)</script>Ana   Silva<b>  </b> ",
      });
      expect(updated.name).toBe("Ana Silva");
    });

    it("rejeita nome que só contém tags", async () => {
      await expect(useCases.updateProfile("ana", { name: "<b></b>" })).rejects.toBeInstanceOf(ValidationError);
    });

    it("atualiza nome, foto e rede social, e persiste em consultas seguintes", async () => {
      const updated = await useCases.updateProfile("ana", {
        name: "Ana Paula",
        photoUrl: "https://exemplo.com/foto.png",
        socialHandle: "@anapaula",
      });
      expect(updated.name).toBe("Ana Paula");
      expect(updated.photoUrl).toBe("https://exemplo.com/foto.png");
      expect(updated.socialHandle).toBe("@anapaula");

      const reloaded = await useCases.getPublicProfile("ana");
      expect(reloaded.name).toBe("Ana Paula");
      expect(reloaded.photoUrl).toBe("https://exemplo.com/foto.png");
    });

    it("permite limpar foto e rede social com valores vazios", async () => {
      await useCases.updateProfile("ana", { name: "Ana", photoUrl: "https://exemplo.com/foto.png", socialHandle: "@ana" });
      const cleared = await useCases.updateProfile("ana", { name: "Ana", photoUrl: "", socialHandle: "" });
      expect(cleared.photoUrl).toBeUndefined();
      expect(cleared.socialHandle).toBeUndefined();
    });

    it("normaliza @perfil sem arroba ao salvar", async () => {
      const updated = await useCases.updateProfile("ana", { name: "Ana", socialHandle: " anapaula " });
      expect(updated.socialHandle).toBe("@anapaula");
    });

    it("rejeita rede social com link ou caracteres fora do padrão do Instagram", async () => {
      // Regressão de segurança: o valor vira trecho de URL externa nas telas de perfil.
      const invalidos = ["https://instagram.com/ana", "ana?u=evil.example", "ana/x", "ana;rm", "a".repeat(31), "ana$&"];
      for (const socialHandle of invalidos) {
        await expect(useCases.updateProfile("ana", { name: "Ana", socialHandle })).rejects.toBeInstanceOf(ValidationError);
      }
    });

    it("cria o perfil antes de atualizar quando ainda não existe", async () => {
      const updated = await useCases.updateProfile("nova-usuaria", { name: "Nova" });
      expect(updated.userId).toBe("nova-usuaria");
      expect(updated.name).toBe("Nova");
    });
  });

  describe("vitrine de sebo parceiro e leitura pública (Spec 146)", () => {
    it("retorna Perfil não encontrado se ensure falhar por RLS para visitante anônimo", async () => {
      jest.spyOn(profiles, "ensure").mockRejectedValueOnce(new DataSourceError("Não foi possível criar o perfil público."));
      await expect(useCases.getPublicProfile("desconhecido")).rejects.toThrow("Perfil não encontrado.");
    });

    it("busca sebo verificado pelo slug e rejeita conta comum ou não verificada", async () => {
      profiles.seed({
        userId: "sebo-1",
        name: "Milena Books",
        joinedAt: "2026-12-01T00:00:00.000Z",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
        storeBio: "Acervo variado em Piripiri.",
        storeAddress: "Centro",
        storeHours: "08h às 18h",
      });
      profiles.seed({
        userId: "comum-1",
        name: "Leitor",
        joinedAt: "2026-12-01T00:00:00.000Z",
        accountType: "reader",
        verifiedPartner: false,
        storeSlug: "nao-sebo",
      });

      const sebo = await useCases.getPublicProfileBySlug("@MilenaBookss");
      expect(sebo.userId).toBe("sebo-1");
      expect(sebo.verifiedPartner).toBe(true);
      expect(sebo.storeSlug).toBe("milenabookss");

      await expect(useCases.getPublicProfileBySlug("nao-sebo")).rejects.toThrow("Sebo não encontrado.");
      await expect(useCases.getPublicProfileBySlug("admin")).rejects.toThrow("Sebo não encontrado.");
    });

    it("usa countCompletedNegotiations do datasource quando disponível (sem N+1)", async () => {
      profiles.seed({
        userId: "sebo-rpc",
        name: "Sebo RPC",
        joinedAt: "2026-12-01T00:00:00.000Z",
      });
      const countMock = jest.fn().mockResolvedValue(14);
      (profiles as unknown as { countCompletedNegotiations?: (id: string) => Promise<number> }).countCompletedNegotiations = countMock;
      const listByListingSpy = jest.spyOn(requests, "listByListing");

      const loaded = await useCases.getPublicProfile("sebo-rpc");
      expect(loaded.completedNegotiations).toBe(14);
      expect(countMock).toHaveBeenCalledWith("sebo-rpc");
      expect(listByListingSpy).not.toHaveBeenCalled();
    });

    it("permite ao sebo verificado atualizar campos comerciais e ignora esses campos em leitor comum", async () => {
      profiles.seed({
        userId: "sebo-edit",
        name: "Milena Books",
        joinedAt: "2026-12-01T00:00:00.000Z",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
      });

      const updatedSebo = await useCases.updateProfile("sebo-edit", {
        name: "Milena Books",
        storeBio: "<b>Literatura</b> e usados",
        storeAddress: "Centro, Piripiri",
        storeHours: "Seg a Sáb",
      });
      expect(updatedSebo.storeBio).toBe("Literatura e usados");
      expect(updatedSebo.storeAddress).toBe("Centro, Piripiri");
      expect(updatedSebo.storeHours).toBe("Seg a Sáb");

      const updatedReader = await useCases.updateProfile("leitor-comum", {
        name: "Carlos",
        storeBio: "Tentando virar loja",
      });
      expect(updatedReader.storeBio).toBeUndefined();
    });

    it("lista apenas sebos parceiros verificados com slug e conta os livros disponíveis sem N+1", async () => {
      profiles.seed({
        userId: "sebo-batalha",
        name: "Milena Books",
        joinedAt: "2026-12-01T00:00:00.000Z",
        accountType: "sebo",
        verifiedPartner: true,
        storeSlug: "milenabookss",
        storeAddress: "Centro, Batalha - PI",
      });
      profiles.seed({
        userId: "sebo-nao-verificado",
        name: "Sebo Pendente",
        joinedAt: "2026-12-01T00:00:00.000Z",
        accountType: "sebo",
        verifiedPartner: false,
        storeSlug: "pendente",
      });
      await books.create({
        title: "Livro Disponível 1",
        author: "Autor A",
        ownerId: "sebo-batalha",
        modality: "sale",
        price: 20,
        status: "available",
        city: "Batalha",
        state: "PI",
      });
      await books.create({
        title: "Livro Pausado",
        author: "Autor B",
        ownerId: "sebo-batalha",
        modality: "sale",
        price: 20,
        status: "paused",
        city: "Batalha",
        state: "PI",
      });

      const listSpy = jest.spyOn(books, "listByOwner");
      const result = await useCases.listVerifiedSebos();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        userId: "sebo-batalha",
        name: "Milena Books",
        storeSlug: "milenabookss",
        storeAddress: "Centro, Batalha - PI",
        availableListingsCount: 1,
      });
      expect(listSpy).not.toHaveBeenCalled();
    });
  });
});
