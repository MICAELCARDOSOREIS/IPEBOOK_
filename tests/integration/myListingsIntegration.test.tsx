
import { MemoryAuthDataSource } from "@/infra/datasources/memoryAuthDataSource";
import { MemoryBookDataSource } from "@/infra/datasources/memoryBookDataSource";
import { AuthUseCases } from "@/usecase/authUseCases";
import { BookUseCases } from "@/usecase/bookUseCases";

describe("Integração: Meus Anúncios (Spec 008)", () => {
  it("isola anúncios entre usuários pelas camadas reais (model → usecase → infra)", async () => {
    const auth = new AuthUseCases(new MemoryAuthDataSource());
    const books = new BookUseCases(new MemoryBookDataSource());

    const userA = await auth.signUp("usera@exemplo.com", "senha12345", "Leitora Teste");
    const userB = await auth.signUp("userb@exemplo.com", "senha67890", "Leitora Teste");

    const livroA1 = await books.createListing(
      { title: "Dom Casmurro", author: "Machado de Assis", modality: "sale", price: 25 },
      userA.id,
    );
    const livroA2 = await books.createListing(
      { title: "Memórias Póstumas", author: "Machado de Assis", modality: "donation" },
      userA.id,
    );

    const livroB1 = await books.createListing(
      { title: "O Alquimista", author: "Paulo Coelho", modality: "trade" },
      userB.id,
    );

    const meusAnunciosA = await books.listMyListings(userA.id);
    expect(meusAnunciosA).toHaveLength(2);
    expect(meusAnunciosA.map((b) => b.id)).toEqual([livroA1.id, livroA2.id]);

    const meusAnunciosB = await books.listMyListings(userB.id);
    expect(meusAnunciosB).toHaveLength(1);
    expect(meusAnunciosB[0].id).toBe(livroB1.id);
  });

});
