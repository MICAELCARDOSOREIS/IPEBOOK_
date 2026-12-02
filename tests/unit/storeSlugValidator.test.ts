import {
  isVerifiedSeboProfile,
  normalizeStoreSlug,
} from "@/model/validators/storeSlugValidator";

describe("storeSlugValidator (Spec 146)", () => {
  it("normaliza slugs válidos de sebo parceiro", () => {
    expect(normalizeStoreSlug("MilenaBookss")).toBe("milenabookss");
    expect(normalizeStoreSlug("  @milenabookss  ")).toBe("milenabookss");
    expect(normalizeStoreSlug("sebo-piripiri-01")).toBe("sebo-piripiri-01");
  });

  it("rejeita slugs vazios, curtos, reservados ou com caracteres inválidos", () => {
    const invalidos = [
      "",
      "   ",
      null,
      undefined,
      "abc",
      "-sebo",
      "sebo-",
      "sebo_piripiri",
      "sebo/piripiri",
      "sebo?x=1",
      "admin",
      "api",
      "perfil",
      "sebo",
      "a".repeat(41),
    ];
    for (const candidato of invalidos) {
      expect(normalizeStoreSlug(candidato)).toBeNull();
    }
  });

  it("identifica corretamente se o perfil é de sebo parceiro verificado", () => {
    expect(isVerifiedSeboProfile({ accountType: "sebo", verifiedPartner: true })).toBe(true);
    expect(isVerifiedSeboProfile({ accountType: "sebo", verifiedPartner: false })).toBe(false);
    expect(isVerifiedSeboProfile({ accountType: "reader", verifiedPartner: true })).toBe(false);
    expect(isVerifiedSeboProfile(null)).toBe(false);
  });
});
