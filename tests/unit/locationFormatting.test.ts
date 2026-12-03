import {
  formatBookLocation,
  formatProfileLocation,
  formatRegionalCityState,
  resolveRegionalCityLabel,
} from "@/model/entities/location";

describe("formatação de localização regional (Piripiri e Batalha, PI)", () => {
  it("resolve Batalha quando endereço, bio ou bairro cita Batalha", () => {
    expect(resolveRegionalCityLabel("Centro, Batalha - PI")).toBe("Batalha");
    expect(formatRegionalCityState("Sebo parceiro em Batalha, PI.")).toBe("Batalha, PI");
    expect(formatProfileLocation("Batalha")).toBe("Batalha, PI");
    expect(formatProfileLocation("Centro", "Batalha - PI")).toBe("Batalha, PI");
    expect(formatBookLocation("Centro", "Batalha")).toBe("Batalha");
    expect(formatBookLocation(undefined, "Batalha")).toBe("Batalha");
    expect(formatBookLocation("Praça da Matriz", "Batalha")).toBe("Praça da Matriz");
  });

  it("mantém ponto de encontro em Piripiri quando informado sem endereço de loja", () => {
    expect(formatProfileLocation("Centro")).toBe("Centro, Piripiri");
    expect(formatProfileLocation(undefined, undefined)).toBe("Piripiri, PI");
    expect(formatRegionalCityState("Centro, Piripiri - PI")).toBe("Piripiri, PI");
  });
});
