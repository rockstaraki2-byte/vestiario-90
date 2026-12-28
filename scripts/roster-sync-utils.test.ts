import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertRosterCoverage, fetchJsonWithRetry, minimumSafeRosterSize, writeSnapshotAtomically } from "./roster-sync-utils.mjs";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("utilitários de sincronização de elencos", () => {
  it("repete falha transitória com backoff exponencial", async () => {
    const delays: number[] = [];
    let calls = 0;
    const payload = await fetchJsonWithRetry("https://mock.invalid/club/1/squad", {
      attempts: 3,
      baseDelayMs: 100,
      sleepImpl: async (milliseconds) => { delays.push(milliseconds); },
      fetchImpl: (async () => {
        calls += 1;
        if (calls < 3) return new Response("temporarily unavailable", { status: 503 });
        return Response.json({ data: { squad: [{ playerId: "p1" }] } });
      }) as typeof fetch,
    });

    expect(payload.data.squad).toHaveLength(1);
    expect(calls).toBe(3);
    expect(delays).toEqual([100, 200]);
  });

  it("mantém o snapshot bom quando a resposta mock tem cobertura parcial", async () => {
    const directory = await mkdtemp(join(process.cwd(), ".roster-sync-test-"));
    temporaryDirectories.push(directory);
    const filePath = join(directory, "serie-a.ts");
    const verifiedSnapshot = "verified roster snapshot";
    await writeFile(filePath, verifiedSnapshot, "utf8");

    const mockedPartialResponse = [
      { id: "PAL", name: "Palmeiras", players: Array.from({ length: 22 }, (_, index) => ({ id: `p${index}` })) },
      { id: "FLA", name: "Flamengo", players: [] },
    ];
    const partialOutput = "partial generated output";

    await expect(writeSnapshotAtomically(filePath, partialOutput, {
      validate: () => assertRosterCoverage(mockedPartialResponse, { expectedClubs: 2, minPlayersPerClub: 18 }),
    })).rejects.toThrow("Flamengo: 0/18 players");
    await expect(readFile(filePath, "utf8")).resolves.toBe(verifiedSnapshot);
  });

  it("rejects a squad response far below the previous verified size", () => {
    expect(minimumSafeRosterSize(33)).toBe(25);
    expect(minimumSafeRosterSize(12)).toBe(18);
    expect(minimumSafeRosterSize(undefined)).toBe(18);
  });
});
