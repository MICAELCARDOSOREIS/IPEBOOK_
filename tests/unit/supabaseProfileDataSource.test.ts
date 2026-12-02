import { SupabaseProfileDataSource } from "@/infra/datasources/supabaseProfileDataSource";
import { DataSourceError } from "@/model/errors";
import type { SupabaseAppClient } from "@/infra/supabaseClient";

function fakeClient(...tableImpls: unknown[]): SupabaseAppClient {
  const queue = [...tableImpls];
  return {
    from: jest.fn().mockImplementation(() => queue.shift()),
  } as unknown as SupabaseAppClient;
}

const row = {
  id: "ana",
  name: "Ana",
  created_at: "2026-01-01T00:00:00Z",
  photo_url: "https://exemplo.com/foto.png",
  social_handle: "@ana",
};

describe("SupabaseProfileDataSource (Spec 006 / Issue #55)", () => {
  it("findById retorna o perfil mapeado", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: row, error: null });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const client = fakeClient({ select });

    const ds = new SupabaseProfileDataSource(client);
    const profile = await ds.findById("ana");
    expect(profile).toEqual({
      userId: "ana",
      name: "Ana",
      joinedAt: "2026-01-01T00:00:00Z",
      photoUrl: "https://exemplo.com/foto.png",
      socialHandle: "@ana",
    });
  });

  it("findById retorna null quando não encontrado", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const client = fakeClient({ select });

    const ds = new SupabaseProfileDataSource(client);
    expect(await ds.findById("ana")).toBeNull();
  });

  it("findById lança DataSourceError em erro de banco", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: null, error: { message: "falhou" } });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const client = fakeClient({ select });

    const ds = new SupabaseProfileDataSource(client);
    await expect(ds.findById("ana")).rejects.toBeInstanceOf(DataSourceError);
  });

  it("ensure retorna o perfil existente sem criar de novo", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: row, error: null });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const client = fakeClient({ select });

    const ds = new SupabaseProfileDataSource(client);
    const profile = await ds.ensure("ana", "Usuária");
    expect(profile.name).toBe("Ana");
  });

  it("ensure cria o perfil quando ainda não existe", async () => {
    const notFoundSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    const notFoundEq = jest.fn().mockReturnValue({ maybeSingle: notFoundSingle });
    const selectNotFound = jest.fn().mockReturnValue({ eq: notFoundEq });

    const upsert = jest.fn().mockResolvedValue({ error: null });

    const foundSingle = jest.fn().mockResolvedValue({ data: { ...row, name: "Usuária" }, error: null });
    const foundEq = jest.fn().mockReturnValue({ maybeSingle: foundSingle });
    const selectFound = jest.fn().mockReturnValue({ eq: foundEq });

    const client = fakeClient({ select: selectNotFound }, { upsert }, { select: selectFound });

    const ds = new SupabaseProfileDataSource(client);
    const profile = await ds.ensure("ana", "Usuária");
    expect(profile.name).toBe("Usuária");
    expect(upsert).toHaveBeenCalledWith(
      { id: "ana", name: "Usuária" },
      { onConflict: "id", ignoreDuplicates: true },
    );
  });

  it("ensure lança DataSourceError quando a criação falha", async () => {
    const notFoundSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    const notFoundEq = jest.fn().mockReturnValue({ maybeSingle: notFoundSingle });
    const selectNotFound = jest.fn().mockReturnValue({ eq: notFoundEq });
    const upsert = jest.fn().mockResolvedValue({ error: { message: "falhou" } });
    const client = fakeClient({ select: selectNotFound }, { upsert });

    const ds = new SupabaseProfileDataSource(client);
    await expect(ds.ensure("ana", "Usuária")).rejects.toBeInstanceOf(DataSourceError);
  });

  it("update salva e retorna o perfil atualizado", async () => {
    const updateEq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq: updateEq });

    const foundSingle = jest.fn().mockResolvedValue({ data: { ...row, name: "Ana Paula" }, error: null });
    const foundEq = jest.fn().mockReturnValue({ maybeSingle: foundSingle });
    const selectFound = jest.fn().mockReturnValue({ eq: foundEq });

    const client = fakeClient({ update }, { select: selectFound });

    const ds = new SupabaseProfileDataSource(client);
    const profile = await ds.update("ana", { name: "Ana Paula", photoUrl: "https://exemplo.com/foto.png", socialHandle: "@ana" });
    expect(profile.name).toBe("Ana Paula");
    expect(update).toHaveBeenCalledWith({
      name: "Ana Paula",
      photo_url: "https://exemplo.com/foto.png",
      social_handle: "@ana",
    });
  });

  it("update lança DataSourceError quando o banco retorna erro", async () => {
    const updateEq = jest.fn().mockResolvedValue({ error: { message: "falhou" } });
    const update = jest.fn().mockReturnValue({ eq: updateEq });
    const client = fakeClient({ update });

    const ds = new SupabaseProfileDataSource(client);
    await expect(ds.update("ana", { name: "Ana Paula" })).rejects.toBeInstanceOf(DataSourceError);
  });

  it("findBySlug consulta o perfil pelo store_slug normalizado (Spec 146)", async () => {
    const seboRow = {
      ...row,
      account_type: "sebo",
      verified_partner: true,
      store_slug: "milenabookss",
      store_bio: "Acervo em Piripiri",
      store_address: "Centro",
      store_hours: "08h às 18h",
    };
    const maybeSingle = jest.fn().mockResolvedValue({ data: seboRow, error: null });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const client = fakeClient({ select });

    const ds = new SupabaseProfileDataSource(client);
    const profile = await ds.findBySlug("MilenaBookss");
    expect(eq).toHaveBeenCalledWith("store_slug", "milenabookss");
    expect(profile).toMatchObject({
      userId: "ana",
      accountType: "sebo",
      verifiedPartner: true,
      storeSlug: "milenabookss",
      storeBio: "Acervo em Piripiri",
      storeAddress: "Centro",
      storeHours: "08h às 18h",
    });
  });

  it("countCompletedNegotiations consulta a RPC e retorna 0 em falha (Spec 146)", async () => {
    const rpc = jest.fn().mockResolvedValueOnce({ data: 7, error: null }).mockResolvedValueOnce({ data: null, error: { message: "falhou" } });
    const client = { from: jest.fn(), rpc } as unknown as SupabaseAppClient;

    const ds = new SupabaseProfileDataSource(client);
    await expect(ds.countCompletedNegotiations("sebo-1")).resolves.toBe(7);
    expect(rpc).toHaveBeenCalledWith("count_completed_negotiations", { target_user_id: "sebo-1" });
    await expect(ds.countCompletedNegotiations("sebo-1")).resolves.toBe(0);
  });

  it("update inclui campos comerciais do sebo somente quando enviados (Spec 146)", async () => {
    const updateEq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq: updateEq });
    const foundSingle = jest.fn().mockResolvedValue({
      data: { ...row, account_type: "sebo", verified_partner: true, store_slug: "milenabookss", store_bio: "Bio nova" },
      error: null,
    });
    const foundEq = jest.fn().mockReturnValue({ maybeSingle: foundSingle });
    const selectFound = jest.fn().mockReturnValue({ eq: foundEq });

    const client = fakeClient({ update }, { select: selectFound });
    const ds = new SupabaseProfileDataSource(client);
    const updated = await ds.update("ana", {
      name: "Milena Books",
      storeBio: "Bio nova",
      storeAddress: "Centro",
      storeHours: "08h-18h",
    });

    expect(update).toHaveBeenCalledWith({
      name: "Milena Books",
      photo_url: null,
      social_handle: null,
      store_bio: "Bio nova",
      store_address: "Centro",
      store_hours: "08h-18h",
    });
    expect(updated.storeBio).toBe("Bio nova");
  });
});
