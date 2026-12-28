import { describe, expect, it } from "vitest";
import { BRAZIL_STATE_2026_COMPETITIONS } from "../data/world-2026/state-competitions.generated";
import { cupOpponentClub } from "./cup-opponent";

describe("adversário estadual", () => {
  it("mantém o escudo e os nomes reais da Ponte Preta", () => {
    const ponte = BRAZIL_STATE_2026_COMPETITIONS.flatMap((competition) => competition.clubs).find((club) => club.name === "AA Ponte Preta");
    expect(ponte).toBeDefined();

    const opponent = cupOpponentClub({ id: "state-SP-ponte", name: ponte!.name, shortName: ponte!.shortName, country: "Brasil", reputation: 62, imageUrl: ponte!.imageUrl }, "ponte-real", 2026);

    expect(opponent.imageUrl).toBe(ponte!.imageUrl);
    expect(opponent.players.some((player) => player.name === ponte!.players[0].name)).toBe(true);
  });
});
