import { MemoryBookDataSource } from "@/infra/datasources/memoryBookDataSource";
import { MemoryBookRequestDataSource } from "@/infra/datasources/memoryBookRequestDataSource";
import { MemoryProfileDataSource } from "@/infra/datasources/memoryProfileDataSource";
import type { Book } from "@/model/entities/book";
import { AuthError, DataSourceError, ValidationError } from "@/model/errors";
import { BookRequestUseCases } from "@/usecase/bookRequestUseCases";

const listing: Book = {
  id: "listing-1",
  title: "Quarto de Despejo",
  author: "Carolina Maria de Jesus",
  ownerId: "owner",
  modality: "donation",
  status: "available",
};

describe("negociação simples (spec 004)", () => {
  let books: MemoryBookDataSource;
  let requests: MemoryBookRequestDataSource;
  let useCases: BookRequestUseCases;

  beforeEach(() => {
    books = new MemoryBookDataSource([
      listing,
      { ...listing, id: "listing-2", ownerId: "other-owner" },
    ]);
    requests = new MemoryBookRequestDataSource();
    useCases = new BookRequestUseCases(books, requests);
  });

  describe("requestNegotiation", () => {
    it("cria pedido pendente para anúncio de outra pessoa", async () => {
      const created = await useCases.requestNegotiation("listing-1", "alice");
      expect(created).toMatchObject({ listingId: "listing-1", requesterId: "alice", status: "pending" });
      expect(created.id).toBeTruthy();
    });

    it("exige sessão", async () => {
      await expect(useCases.requestNegotiation("listing-1", null)).rejects.toBeInstanceOf(AuthError);
    });

    it("bloqueia anúncio inexistente", async () => {
      await expect(useCases.requestNegotiation("nope", "alice")).rejects.toBeInstanceOf(ValidationError);
    });

    it("FR-001: bloqueia o dono", async () => {
      await expect(useCases.requestNegotiation("listing-1", "owner")).rejects.toThrow(/próprio anúncio/);
    });

    it("FR-002: bloqueia pedido pendente duplicado", async () => {
      await useCases.requestNegotiation("listing-1", "alice");
      await expect(useCases.requestNegotiation("listing-1", "alice")).rejects.toThrow(/pendente/);
    });

    it("FR-002: permite novo pedido depois de recusado", async () => {
      const first = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(first.id, "reject", "owner");
      await expect(useCases.requestNegotiation("listing-1", "alice")).resolves.toMatchObject({ status: "pending" });
    });

    it("bloqueia anúncio já entregue (Spec 095)", async () => {
      await books.updateStatus("listing-1", "delivered");
      await expect(useCases.requestNegotiation("listing-1", "alice")).rejects.toThrow(/não está mais disponível/);
    });

    it("FR-003: bloqueia anúncio reservado", async () => {
      await books.updateStatus("listing-1", "reserved");
      await expect(useCases.requestNegotiation("listing-1", "alice")).rejects.toThrow(/não está mais disponível/);
    });

    it("getActiveRequest: localiza pedido pendente ou aceito do usuário para o anúncio", async () => {
      expect(await useCases.getActiveRequest("listing-1", "alice")).toBeNull();
      const created = await useCases.requestNegotiation("listing-1", "alice");
      const active = await useCases.getActiveRequest("listing-1", "alice");
      expect(active?.id).toBe(created.id);
      expect(active?.status).toBe("pending");
      expect(await useCases.getActiveRequest("listing-1", "bob")).toBeNull();
      expect(await useCases.getActiveRequest("listing-1", null)).toBeNull();
    });
  });

  describe("listagens", () => {
    it("lista recebidos só dos meus anúncios, com o anúncio relacionado", async () => {
      await useCases.requestNegotiation("listing-1", "alice");
      await useCases.requestNegotiation("listing-2", "alice");
      const received = await useCases.listReceivedRequests("owner");
      expect(received).toHaveLength(1);
      expect(received[0].listing.id).toBe("listing-1");
      expect(received[0].request.requesterId).toBe("alice");
    });

    it("Spec 043 RN-02: recebidos trazem o nome público de quem pediu", async () => {
      const profiles = new MemoryProfileDataSource();
      await profiles.ensure("alice", "Alice Souza");
      const withProfiles = new BookRequestUseCases(books, requests, profiles);
      await withProfiles.requestNegotiation("listing-1", "alice");
      await withProfiles.requestNegotiation("listing-1", "bob");
      const received = await withProfiles.listReceivedRequests("owner");
      expect(received.map((r) => [r.request.requesterId, r.requesterName])).toEqual([
        ["alice", "Alice Souza"],
        ["bob", null],
      ]);
    });

    it("traz a foto de perfil de quem pediu e da outra pessoa no detalhe (Spec 084)", async () => {
      const profiles = new MemoryProfileDataSource();
      await profiles.ensure("alice", "Alice Souza");
      await profiles.update("alice", { name: "Alice Souza", photoUrl: "https://cdn/alice.jpg" });
      await profiles.ensure("owner", "Dono");
      await profiles.update("owner", { name: "Dono", photoUrl: "https://cdn/dono.jpg" });
      const withProfiles = new BookRequestUseCases(books, requests, profiles);
      const req = await withProfiles.requestNegotiation("listing-1", "alice");

      const received = await withProfiles.listReceivedRequests("owner");
      expect(received[0].requesterPhotoUrl).toBe("https://cdn/alice.jpg");

      const asOwner = await withProfiles.getRequestDetail(req.id, "owner");
      expect(asOwner.counterpartPhotoUrl).toBe("https://cdn/alice.jpg");
      const asRequester = await withProfiles.getRequestDetail(req.id, "alice");
      expect(asRequester.counterpartPhotoUrl).toBe("https://cdn/dono.jpg");
    });

    it("lista enviados com status atual", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req.id, "reject", "owner");
      const sent = await useCases.listSentRequests("alice");
      expect(sent.map((s) => s.request.status)).toEqual(["rejected"]);
      expect(await useCases.listSentRequests("bob")).toEqual([]);
    });

    it("exige sessão nas listagens", async () => {
      await expect(useCases.listReceivedRequests(null)).rejects.toBeInstanceOf(AuthError);
      await expect(useCases.listSentRequests(null)).rejects.toBeInstanceOf(AuthError);
    });
  });

  describe("respondToRequest", () => {
    it("recusar mantém o anúncio disponível", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await expect(useCases.respondToRequest(req.id, "reject", "owner")).resolves.toMatchObject({ status: "rejected" });
      expect((await books.findById("listing-1"))?.status).toBe("available");
    });

    it("SC-002/FR-004: aceitar reserva o anúncio e recusa concorrentes pendentes", async () => {
      const a = await useCases.requestNegotiation("listing-1", "alice");
      const b = await useCases.requestNegotiation("listing-1", "bob");
      const c = await useCases.requestNegotiation("listing-1", "carol");
      const otherListing = await useCases.requestNegotiation("listing-2", "dave");

      await expect(useCases.respondToRequest(b.id, "accept", "owner")).resolves.toMatchObject({ status: "accepted" });

      expect((await requests.findById(a.id))?.status).toBe("rejected");
      expect((await requests.findById(c.id))?.status).toBe("rejected");
      expect((await requests.findById(otherListing.id))?.status).toBe("pending");
      expect((await books.findById("listing-1"))?.status).toBe("reserved");
      expect((await books.findById("listing-2"))?.status).toBe("available");
    });

    it("usa o aceite atômico quando o adaptador o oferece", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      const accept = jest.fn().mockResolvedValue({ ...req, status: "accepted" });
      Object.assign(requests, { acceptAtomically: accept });
      const respond = jest.spyOn(requests, "respond");
      await expect(useCases.respondToRequest(req.id, "accept", "owner")).resolves.toMatchObject({ status: "accepted" });
      expect(accept).toHaveBeenCalledWith(req.id);
      expect(respond).not.toHaveBeenCalled();
    });

    it("FR-005: bloqueia responder pedido já respondido", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req.id, "reject", "owner");
      await expect(useCases.respondToRequest(req.id, "accept", "owner")).rejects.toThrow(/já foi respondido/);
    });

    it("bloqueia quem não é dono do anúncio", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await expect(useCases.respondToRequest(req.id, "accept", "alice")).rejects.toBeInstanceOf(AuthError);
      expect((await requests.findById(req.id))?.status).toBe("pending");
    });

    it("exige sessão e pedido existente", async () => {
      await expect(useCases.respondToRequest("x", "accept", null)).rejects.toBeInstanceOf(AuthError);
      await expect(useCases.respondToRequest("x", "accept", "owner")).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe("cancelRequest (Spec 101)", () => {
    it("quem pediu cancela o próprio pedido pendente e pode pedir de novo", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await expect(useCases.cancelRequest(req.id, "alice")).resolves.toMatchObject({ status: "cancelled" });
      await expect(useCases.requestNegotiation("listing-1", "alice")).resolves.toMatchObject({ status: "pending" });
    });

    it("comprador e vendedor podem cancelar negociação aceita, liberando o livro reservado", async () => {
      const req1 = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req1.id, "accept", "owner");
      expect((await books.findById("listing-1"))?.status).toBe("reserved");

      await expect(useCases.cancelRequest(req1.id, "alice")).resolves.toMatchObject({ status: "cancelled" });
      expect((await books.findById("listing-1"))?.status).toBe("available");

      const req2 = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req2.id, "accept", "owner");
      expect((await books.findById("listing-1"))?.status).toBe("reserved");

      await expect(useCases.cancelRequest(req2.id, "owner")).resolves.toMatchObject({ status: "cancelled" });
      expect((await books.findById("listing-1"))?.status).toBe("available");
    });

    it("bloqueia quem não participa da negociação", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await expect(useCases.cancelRequest(req.id, "terceiro")).rejects.toBeInstanceOf(AuthError);
      expect((await requests.findById(req.id))?.status).toBe("pending");
    });

    it("não cancela negociação já encerrada ou já entregue", async () => {
      const req = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req.id, "reject", "owner");
      await expect(useCases.cancelRequest(req.id, "alice")).rejects.toThrow(/já foi encerrada/);

      const req2 = await useCases.requestNegotiation("listing-1", "alice");
      await useCases.respondToRequest(req2.id, "accept", "owner");
      await books.updateStatus("listing-1", "delivered");
      await expect(useCases.cancelRequest(req2.id, "owner")).rejects.toThrow(/após a entrega/);
    });

    it("exige sessão e pedido existente", async () => {
      await expect(useCases.cancelRequest("x", null)).rejects.toBeInstanceOf(AuthError);
      await expect(useCases.cancelRequest("x", "alice")).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe("melhorias na proposta de negociação (Spec 113)", () => {
    it("permite enviar mensagem inicial válida", async () => {
      const created = await useCases.requestNegotiation("listing-1", "alice", {
        initialMessage: "Olá! Gostaria muito de ler esse livro, estudo perto da Praça da Bandeira.",
      });
      expect(created.initialMessage).toBe(
        "Olá! Gostaria muito de ler esse livro, estudo perto da Praça da Bandeira.",
      );
    });

    it("sanitiza tags HTML, scripts e caracteres de controle em initialMessage (Spec 143 / M4)", async () => {
      const created = await useCases.requestNegotiation("listing-1", "alice", {
        initialMessage: "  <b>Olá!</b><script>alert(1)</script>\x07 Posso retirar hoje?  ",
      });
      expect(created.initialMessage).toBe("Olá! Posso retirar hoje?");
    });

    it("rejeita mensagem inicial com mais de 500 caracteres", async () => {
      const longMessage = "a".repeat(501);
      await expect(
        useCases.requestNegotiation("listing-1", "alice", { initialMessage: longMessage }),
      ).rejects.toThrow(/não pode ultrapassar 500 caracteres/);
    });

    it("permite anexar livro de troca próprio e disponível", async () => {
      const aliceBook = await books.create({
        title: "Dom Casmurro",
        author: "Machado de Assis",
        ownerId: "alice",
        modality: "trade",
        status: "available",
      });

      const created = await useCases.requestNegotiation("listing-1", "alice", {
        initialMessage: "Troco pelo meu Dom Casmurro!",
        offeredBookId: aliceBook.id,
      });

      expect(created.offeredBookId).toBe(aliceBook.id);

      const detail = await useCases.getRequestDetail(created.id, "alice");
      expect(detail.offeredBook?.title).toBe("Dom Casmurro");

      const received = await useCases.listReceivedRequests("owner");
      expect(received[0].offeredBook?.id).toBe(aliceBook.id);

      const sent = await useCases.listSentRequests("alice");
      expect(sent[0].offeredBook?.id).toBe(aliceBook.id);
    });

    it("rejeita livro de troca inexistente", async () => {
      await expect(
        useCases.requestNegotiation("listing-1", "alice", { offeredBookId: "inexistente" }),
      ).rejects.toThrow(/Livro de troca não encontrado/);
    });

    it("rejeita livro de troca que não pertence ao solicitante", async () => {
      await expect(
        useCases.requestNegotiation("listing-1", "alice", { offeredBookId: "listing-2" }),
      ).rejects.toThrow(/deve ser de sua propriedade/);
    });

    it("rejeita livro de troca que não está disponível", async () => {
      const unavailableBook = await books.create({
        title: "Vidas Secas",
        author: "Graciliano Ramos",
        ownerId: "alice",
        modality: "trade",
        status: "reserved",
      });

      await expect(
        useCases.requestNegotiation("listing-1", "alice", { offeredBookId: unavailableBook.id }),
      ).rejects.toThrow(/não está disponível/);
    });

    it("deduplica consultas de anúncios e perfis em listReceivedRequests e listSentRequests", async () => {
      const ownerBook2 = await books.create({
        title: "Grande Sertão: Veredas",
        author: "Guimarães Rosa",
        ownerId: "owner",
        modality: "donation",
        status: "available",
      });
      const profiles = new MemoryProfileDataSource();
      await profiles.ensure("alice", "Alice");
      const withProfiles = new BookRequestUseCases(books, requests, profiles);

      await withProfiles.requestNegotiation("listing-1", "alice");
      await withProfiles.requestNegotiation(ownerBook2.id, "alice");

      const findProfileSpy = jest.spyOn(profiles, "findById");
      const received = await withProfiles.listReceivedRequests("owner");
      expect(received).toHaveLength(2);
      expect(received.map((r) => r.listing.id)).toEqual(["listing-1", ownerBook2.id]);
      expect(findProfileSpy).toHaveBeenCalledTimes(1);

      const findBookSpy = jest.spyOn(books, "findById");
      const sent = await withProfiles.listSentRequests("alice");
      expect(sent).toHaveLength(2);
      expect(findBookSpy).toHaveBeenCalledTimes(2);
    });
  });
});

describe("MemoryBookRequestDataSource", () => {
  it("cria, busca, filtra e responde com cópias isoladas", async () => {
    const source = new MemoryBookRequestDataSource();
    const created = await source.create({ listingId: "l1", requesterId: "u1", status: "pending" });
    await source.create({ listingId: "l2", requesterId: "u2", status: "pending" });

    Object.assign(created, { status: "accepted" });
    expect((await source.findById(created.id))?.status).toBe("pending");
    expect(await source.findById("nope")).toBeNull();
    expect((await source.listByListing("l1")).map((r) => r.requesterId)).toEqual(["u1"]);
    expect((await source.listByRequester("u2")).map((r) => r.listingId)).toEqual(["l2"]);
    expect((await source.respond(created.id, "rejected")).status).toBe("rejected");
    expect((await source.findById(created.id))?.status).toBe("rejected");
  });

  it("falha ao responder pedido inexistente", async () => {
    await expect(new MemoryBookRequestDataSource().respond("x", "accepted")).rejects.toBeInstanceOf(DataSourceError);
  });
});

describe("MemoryBookDataSource (negociação)", () => {
  it("busca por id e atualiza status", async () => {
    const source = new MemoryBookDataSource([listing]);
    expect(await source.findById("nope")).toBeNull();
    expect((await source.updateStatus("listing-1", "reserved")).status).toBe("reserved");
    expect((await source.findById("listing-1"))?.status).toBe("reserved");
    await expect(source.updateStatus("nope", "reserved")).rejects.toBeInstanceOf(DataSourceError);
  });
});
