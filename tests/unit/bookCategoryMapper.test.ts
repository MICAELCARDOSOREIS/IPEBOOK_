import { mapSubjectsToBookCategory } from "@/model/bookCategoryMapper";

describe("mapSubjectsToBookCategory", () => {
  it("mapeia categorias em inglês e português para as 5 macro-áreas específicas", () => {
    expect(mapSubjectsToBookCategory(["Juvenile Fiction"])).toBe("Infantil & Quadrinhos");
    expect(mapSubjectsToBookCategory(["Comics & Graphic Novels", "Mangá"])).toBe("Infantil & Quadrinhos");
    expect(mapSubjectsToBookCategory(["Study Aids", "Concursos Públicos"])).toBe("Didáticos & Concursos");
    expect(mapSubjectsToBookCategory(["Self-Help", "Personal Growth"])).toBe("Desenvolvimento & Espiritualidade");
    expect(mapSubjectsToBookCategory(["Body, Mind & Spirit"])).toBe("Desenvolvimento & Espiritualidade");
    expect(mapSubjectsToBookCategory(["Computers", "Software Engineering"])).toBe("Universitário & Técnico");
    expect(mapSubjectsToBookCategory(["Direito Constitucional"])).toBe("Universitário & Técnico");
    expect(mapSubjectsToBookCategory(["Fiction", "Literary"])).toBe("Literatura & Romance");
    expect(mapSubjectsToBookCategory(["Poesia brasileira"])).toBe("Literatura & Romance");
  });

  it("prioriza Infantil & Quadrinhos sobre Literatura quando aparece Juvenile Fiction", () => {
    expect(mapSubjectsToBookCategory(["Fiction", "Juvenile Fiction"])).toBe("Infantil & Quadrinhos");
  });

  it("retorna undefined quando não há assuntos ou nenhum termo corresponde", () => {
    expect(mapSubjectsToBookCategory(undefined)).toBeUndefined();
    expect(mapSubjectsToBookCategory([])).toBeUndefined();
    expect(mapSubjectsToBookCategory(["Assunto desconhecido", 123, null])).toBeUndefined();
  });
});
