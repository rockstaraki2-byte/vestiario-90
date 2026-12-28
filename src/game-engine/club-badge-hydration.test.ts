import { describe, expect, it } from "vitest";
import { BRASILEIRAO_2026_CLUBS } from "../data/brasileirao-2026/rosters";
import { hydrateLeagueClubBadges } from "./club-badge-hydration";

describe("escudos em carreiras salvas", () => {
  it("restaura imagem e ID no objeto de save legado sem alterar os dados do clube", () => {
    const legacyClub = {
      id: "club-1",
      name: "Palmeiras",
      shortName: "PAL",
      reputation: 86,
      marketValueEur: 215_750_000,
      players: [{ id: "pal-p1", name: "Carlos Miguel", morale: 77 }],
    };
    const sourceRoster = BRASILEIRAO_2026_CLUBS;

    const [restored] = hydrateLeagueClubBadges([legacyClub], sourceRoster);

    expect(restored).toMatchObject({
      id: "club-1",
      name: "Palmeiras",
      shortName: "PAL",
      reputation: 86,
      marketValueEur: 215_750_000,
      sourceId: 300,
      transfermarktId: 1023,
      imageUrl: "https://cdn.soccerwiki.org/images/logos/clubs/300.png",
      players: legacyClub.players,
    });
    expect(legacyClub).not.toHaveProperty("transfermarktId");
    expect(legacyClub).not.toHaveProperty("imageUrl");
  });
});
