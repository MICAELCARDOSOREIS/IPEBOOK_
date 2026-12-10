import {
  validateBookPayload,
  validateDraftPayload,
} from "@/model/validators/bookValidator";

describe("validação unitária de livros (ISO/IEC 25010 - Adequação Funcional)", () => {
  describe("validateBookPayload", () => {
    it("rejeita títulos genéricos de teste em anúncios publicados", () => {
      for (const title of ["test", "testet", "Teste", "Livro Teste", "testet test"]) {
        const result = validateBookPayload({ id: "livro", title, author: "Autor válido", ownerId: "pessoa", modality: "donation" });
        expect(result.errors).toContain("Informe o título real do livro.");
      }
    });
    it("aprova livro com todos os campos válidos", () => {
      const result = validateBookPayload({
        id: "book-1",
        title: "Dom Casmurro",
        author: "Machado de Assis",
        ownerId: "owner-1",
        modality: "sale",
        price: 29.90,
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejeita categoria maior que o limite do anúncio", () => {
      const result = validateBookPayload({
        id: "book-category", title: "Livro válido", author: "Autora válida",
        ownerId: "owner-1", modality: "donation", category: "A".repeat(61),
      });
      expect(result.errors).toContain("Categoria deve ter no máximo 60 caracteres.");
    });

    it("aprova livro nos limites mínimos de caracteres (caso de borda)", () => {
      const result = validateBookPayload({
        id: "b1",
        title: "It",
        author: "Ed",
        ownerId: "owner-2",
        modality: "donation",
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("aprova livro nos limites máximos exatos de caracteres (caso de borda)", () => {
      const result = validateBookPayload({
        id: "b-max",
        title: "A".repeat(150),
        author: "B".repeat(100),
        ownerId: "owner-3",
        modality: "trade",
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejeita payload nulo, indefinido ou tipo não-objeto", () => {
      expect(validateBookPayload(null).isValid).toBe(false);
      expect(validateBookPayload(undefined).isValid).toBe(false);
      expect(validateBookPayload("livro em string").isValid).toBe(false);
      expect(validateBookPayload(42).isValid).toBe(false);
    });

    it("rejeita livro sem identificador ou com id vazio", () => {
      const result = validateBookPayload({
        id: "   ",
        title: "Grande Sertão: Veredas",
        author: "Guimarães Rosa",
      });

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Identificador do livro é obrigatório.");
    });

    it("rejeita livro com título curto demais (menos de 2 caracteres)", () => {
      const result = validateBookPayload({
        id: "b-short",
        title: "A",
        author: "Autor Conhecido",
      });

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Título deve conter no mínimo 2 caracteres.");
    });

    it("rejeita livro com título longo demais (mais de 150 caracteres)", () => {
      const result = validateBookPayload({
        id: "b-long",
        title: "A".repeat(151),
        author: "Autor Conhecido",
      });

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Título deve conter no máximo 150 caracteres.");
    });

    it("rejeita livro com autor curto demais ou longo demais", () => {
      const shortAuthor = validateBookPayload({
        id: "b-short-a",
        title: "Memórias Póstumas",
        author: "X",
      });
      expect(shortAuthor.isValid).toBe(false);
      expect(shortAuthor.errors).toContain("Autor deve conter no mínimo 2 caracteres.");

      const longAuthor = validateBookPayload({
        id: "b-long-a",
        title: "Memórias Póstumas",
        author: "X".repeat(101),
      });
      expect(longAuthor.isValid).toBe(false);
      expect(longAuthor.errors).toContain("Autor deve conter no máximo 100 caracteres.");
    });

    it("acumula múltiplos erros quando vários campos violam regras", () => {
      const result = validateBookPayload({
        id: "",
        title: "",
        author: "",
      });

      expect(result.isValid).toBe(false);
      expect(result.errors).toHaveLength(5);
      expect(result.errors).toEqual([
        "Identificador do livro é obrigatório.",
        "Título do livro é obrigatório.",
        "Autor do livro é obrigatório.",
        "Identificador do dono é obrigatório.",
        "Modalidade deve ser 'sale', 'trade' ou 'donation'.",
      ]);
    });

    it("aprova livro declarado explicitamente em Piripiri, PI com bairro", () => {
      const result = validateBookPayload({
        id: "book-piripiri",
        title: "Livro de Piripiri",
        author: "Autor Piauiense",
        ownerId: "owner-piripiri",
        modality: "donation",
        city: "Piripiri",
        state: "PI",
        neighborhood: "Centro",
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("aceita livro em Batalha, PI além de Piripiri, PI", () => {
      const result = validateBookPayload({
        id: "book-batalha",
        title: "Livro em Batalha",
        author: "Autora Local",
        ownerId: "owner-sebo",
        modality: "sale",
        price: 30,
        city: "Batalha",
        state: "PI",
        neighborhood: "Batalha",
      });

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejeita livro declarado fora de Piripiri e Batalha, PI", () => {
      const resultOutCity = validateBookPayload({
        id: "book-teresina",
        title: "Livro de Teresina",
        author: "Autor",
        ownerId: "owner-1",
        modality: "donation",
        city: "Teresina",
        state: "PI",
      });
      expect(resultOutCity.isValid).toBe(false);
      expect(resultOutCity.errors).toContain("O Ipebook está em fase beta exclusivamente em Piripiri e Batalha, PI.");

      const resultOutState = validateBookPayload({
        id: "book-fortaleza",
        title: "Livro de Fortaleza",
        author: "Autor",
        ownerId: "owner-1",
        modality: "donation",
        city: "Piripiri",
        state: "CE",
      });
      expect(resultOutState.isValid).toBe(false);
      expect(resultOutState.errors).toContain("O Ipebook está em fase beta exclusivamente em Piripiri e Batalha, PI.");
    });

    it("aprova livro com foto de capa e galeria válidas", () => {
      const result = validateBookPayload({
        id: "book-photo-1",
        title: "Livro Ilustrado",
        author: "Ilustrador",
        ownerId: "owner-1",
        modality: "donation",
        photoUrl: "https://imagens.ipebook.app/livros/capa.jpg",
        photos: [
          "https://imagens.ipebook.app/livros/foto1.jpg",
          "https://imagens.ipebook.app/livros/foto2.jpg",
        ],
      });
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejeita URL de foto de capa e galeria que não seja HTTPS (Spec 143 / M7)", () => {
      const ftpResult = validateBookPayload({
        id: "book-photo-bad",
        title: "Livro com URL Ruim",
        author: "Autor",
        ownerId: "owner-1",
        modality: "donation",
        photoUrl: "ftp://servidor/arquivo.png",
      });
      expect(ftpResult.isValid).toBe(false);
      expect(ftpResult.errors).toContain("URL da foto de capa deve ser um endereço HTTPS válido.");

      const httpResult = validateBookPayload({
        id: "book-photo-http",
        title: "Livro com HTTP",
        author: "Autor",
        ownerId: "owner-1",
        modality: "donation",
        photoUrl: "http://inseguro.example/capa.jpg",
        photos: ["https://seguro.example/1.jpg", "http://inseguro.example/2.jpg"],
      });
      expect(httpResult.isValid).toBe(false);
      expect(httpResult.errors).toContain("URL da foto de capa deve ser um endereço HTTPS válido.");
      expect(httpResult.errors).toContain("Cada foto da galeria deve ser um endereço HTTPS válido.");
    });

    it("rejeita galeria com mais de 5 fotos", () => {
      const result = validateBookPayload({
        id: "book-photo-limit",
        title: "Livro com Muitas Fotos",
        author: "Autor",
        ownerId: "owner-1",
        modality: "donation",
        photos: [
          "https://exemplo.com/1.jpg",
          "https://exemplo.com/2.jpg",
          "https://exemplo.com/3.jpg",
          "https://exemplo.com/4.jpg",
          "https://exemplo.com/5.jpg",
          "https://exemplo.com/6.jpg",
        ],
      });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("O anúncio pode conter no máximo 5 fotos.");
    });
  });
});

describe("Spec 030 — conservação e descrição", () => {
  const base = {
    id: "book-1",
    title: "Dom Casmurro",
    author: "Machado de Assis",
    ownerId: "user-1",
    modality: "donation" as const,
  };

  it("aprova conservação dentro da lista e descrição no limite", () => {
    for (const condition of ["new", "good", "marked", "worn"]) {
      expect(validateBookPayload({ ...base, condition }).isValid).toBe(true);
    }
    expect(validateBookPayload({ ...base, description: "a".repeat(280) }).isValid).toBe(true);
  });

  it("recusa conservação fora da lista", () => {
    const result = validateBookPayload({ ...base, condition: "novo" });
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain("Estado de conservação deve ser 'new', 'good', 'marked' ou 'worn'.");
  });

  it("recusa descrição acima de 280 caracteres ou que não seja texto", () => {
    const longa = validateBookPayload({ ...base, description: "a".repeat(281) });
    expect(longa.errors).toContain("Descrição deve conter no máximo 280 caracteres.");

    const invalida = validateBookPayload({ ...base, description: 42 });
    expect(invalida.errors).toContain("Descrição deve ser um texto válido.");
  });

  it("aceita conservação e descrição ausentes ou nulas", () => {
    expect(validateBookPayload({ ...base, condition: null, description: null }).isValid).toBe(true);
    expect(validateBookPayload(base).isValid).toBe(true);
  });
});

describe("Spec 112 — suporte a box e coleções de livros", () => {
  const base = {
    id: "book-box-1",
    title: "Trilogia O Senhor dos Anéis",
    author: "J.R.R. Tolkien",
    ownerId: "user-box",
    modality: "sale" as const,
    price: 150,
  };

  it("aprova anúncio marcado como box sem quantidade explícita de volumes", () => {
    const result = validateBookPayload({
      ...base,
      isBox: true,
    });
    expect(result.isValid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("aprova anúncio marcado como box com quantidade válida de volumes nos limites", () => {
    expect(validateBookPayload({ ...base, isBox: true, boxVolumesCount: 2 }).isValid).toBe(true);
    expect(validateBookPayload({ ...base, isBox: true, boxVolumesCount: 3 }).isValid).toBe(true);
    expect(validateBookPayload({ ...base, isBox: true, boxVolumesCount: 100 }).isValid).toBe(true);
  });

  it("rejeita quantidade de volumes quando anúncio não é box", () => {
    const result = validateBookPayload({
      ...base,
      isBox: false,
      boxVolumesCount: 3,
    });
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain(
      "Quantidade de volumes só pode ser informada para boxes ou coleções.",
    );
  });

  it("rejeita quantidade de volumes abaixo de 2 ou acima de 100", () => {
    const abaixo = validateBookPayload({
      ...base,
      isBox: true,
      boxVolumesCount: 1,
    });
    expect(abaixo.isValid).toBe(false);
    expect(abaixo.errors).toContain(
      "Quantidade de volumes deve ser um número inteiro entre 2 e 100.",
    );

    const acima = validateBookPayload({
      ...base,
      isBox: true,
      boxVolumesCount: 101,
    });
    expect(acima.isValid).toBe(false);
    expect(acima.errors).toContain(
      "Quantidade de volumes deve ser um número inteiro entre 2 e 100.",
    );
  });

  it("rejeita quantidade de volumes não inteira ou de tipo inválido", () => {
    const fracionario = validateBookPayload({
      ...base,
      isBox: true,
      boxVolumesCount: 3.5,
    });
    expect(fracionario.isValid).toBe(false);
    expect(fracionario.errors).toContain(
      "Quantidade de volumes deve ser um número inteiro entre 2 e 100.",
    );

    const texto = validateBookPayload({
      ...base,
      isBox: true,
      boxVolumesCount: "tres" as unknown as number,
    });
    expect(texto.isValid).toBe(false);
    expect(texto.errors).toContain(
      "Quantidade de volumes deve ser um número inteiro entre 2 e 100.",
    );
  });

  it("valida volumes em rascunhos com tolerância e regras de integridade (validateDraftPayload)", () => {
    const draftBase = {
      ownerId: "user-box",
      modality: "trade",
    };

    expect(validateDraftPayload(draftBase).isValid).toBe(true);
    expect(validateDraftPayload({ ...draftBase, boxVolumesCount: null }).isValid).toBe(true);
    expect(validateDraftPayload({ ...draftBase, boxVolumesCount: 3 }).isValid).toBe(true);

    const invalido = validateDraftPayload({ ...draftBase, boxVolumesCount: 1 });
    expect(invalido.isValid).toBe(false);
    expect(invalido.errors).toContain(
      "Quantidade de volumes deve ser um número inteiro entre 2 e 100.",
    );
  });
});
