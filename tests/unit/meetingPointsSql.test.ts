import { readFileSync } from "node:fs";
import { ALL_MEETING_POINTS, PIRIPIRI_MEETING_POINTS } from "@/model/entities/meetingPoint";
import { meetingNotice } from "@/model/entities/meetingNotice";

const sql = readFileSync("supabase/migrations/202610220001_encontros.sql", "utf8");
const batalhaSql = readFileSync("supabase/migrations/202612020002_ponto_encontro_batalha.sql", "utf8");

describe("encontro no banco espelha o código (ADR 0037)", () => {
  it("o check inicial aceita PIRIPIRI_MEETING_POINTS e a migração de Batalha aceita ALL_MEETING_POINTS", () => {
    const check = sql.slice(sql.indexOf("point_name text not null check"), sql.indexOf("scheduled_at timestamptz"));
    const names = [...check.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(names).toEqual(PIRIPIRI_MEETING_POINTS.map((point) => point.name));

    const updatedCheck = batalhaSql.slice(batalhaSql.indexOf("point_name in ("));
    const allNames = [...updatedCheck.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(allNames).toEqual(ALL_MEETING_POINTS.map((point) => point.name));
  });

  it("o gatilho usa os mesmos títulos de aviso de meetingNotice", () => {
    for (const change of ["proposed", "rescheduled", "confirmed", "cancelled"] as const) {
      expect(sql).toContain(`'${meetingNotice(change, "X").title}'`);
    }
  });
});
