import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { brazilianClubTransfermarktId } from "./brazilian-club-badges";
import { BRASILEIRAO_2026_CLUBS } from "@/data/brasileirao-2026/rosters";
import { BRAZIL_SERIE_D_2026_CLUBS } from "@/data/brazil-2026/serie-d";

const PNG = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=",
  "base64",
));

const BRAZILIAN_BADGES = [
  ["Palmeiras", 1023], ["Flamengo", 614], ["Corinthians", 199], ["São Paulo", 585],
  ["Santos", 221], ["Grêmio", 210], ["Internacional", 6600], ["Cruzeiro", 609],
  ["Atlético-MG", 330], ["Botafogo", 537], ["Fluminense", 2462], ["Vasco", 978],
  ["Bahia", 10010], ["Athletico-PR", 679], ["Bragantino", 8793], ["Vitória", 2125],
  ["Chapecoense", 17776], ["Coritiba", 776], ["Mirassol", 3876], ["Remo", 10997],
  ["Portuguesa", 10247],
] as const;

afterEach(() => vi.unstubAllGlobals());

describe("rota de escudos por nome", () => {
  it("usa IDs presentes nos snapshots brasileiros para os 20 clubes da Série A e a Portuguesa", () => {
    for (const club of BRASILEIRAO_2026_CLUBS) {
      expect(brazilianClubTransfermarktId(club.name), club.name).toBe(club.transfermarktId);
    }
    const portuguesa = BRAZIL_SERIE_D_2026_CLUBS.find((club) => club.name === "Portuguesa");
    expect(portuguesa).toBeDefined();
    expect(brazilianClubTransfermarktId("Portuguesa")).toBe(portuguesa?.transfermarktId);
  });

  it.each(BRAZILIAN_BADGES)("serve bytes de imagem para %s via ID Transfermarkt conhecido", async (name, transfermarktId) => {
    const expectedUrl = `https://tmssl.akamaized.net/images/wappen/head/${transfermarktId}.png`;
    const upstream = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(expectedUrl);
      return new Response(PNG, { status: 200, headers: { "Content-Type": "image/png" } });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", upstream);

    const response = await GET(new Request(`http://localhost/api/team-badge?name=${encodeURIComponent(name)}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});
