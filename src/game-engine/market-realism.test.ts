import { describe, expect, it } from "vitest";
import {
  MARKET_TRANSFER_BANDS,
  affordableTransferTerms,
  deriveClubEconomics,
  playerApproachIsPlausible,
  shouldGenerateWindowMove,
} from "./market-realism";
import { SeededRng } from "./rng";

describe("market realism rules", () => {
  it("limits a small Série D club to its division and club budget", () => {
    const smallClub = deriveClubEconomics({
      competitionId: "BRA4",
      country: "Brasil",
      reputation: 42,
      clubMarketValueEur: 4_000_000,
      transferBudgetEur: 250_000,
      wageBudgetBrlMonthly: 610_000,
      wageSpendBrlMonthly: 520_000,
    });
    const serieAStarter = {
      overall: 82,
      marketValueEur: 8_000_000,
      competitionId: "BRA1",
      clubReputation: 82,
      clubMarketValueEur: 125_000_000,
      squadRole: "Titular",
      age: 26,
    };

    expect(MARKET_TRANSFER_BANDS.BRA4.ceilingEur).toBe(750_000);
    expect(smallClub.transferBudgetCeilingEur).toBeLessThanOrEqual(750_000);
    expect(playerApproachIsPlausible(smallClub, serieAStarter)).toBe(false);
    expect(affordableTransferTerms({
      buyer: smallClub,
      playerValueEur: serieAStarter.marketValueEur,
      currentSalaryBrlMonthly: 450_000,
      feeMultiplier: 1,
      salaryMultiplier: 1.1,
    })).toBeUndefined();
  });

  it("keeps a star from accepting a far-below sporting project", () => {
    const star = {
      overall: 86,
      marketValueEur: 32_000_000,
      competitionId: "BRA1",
      clubReputation: 92,
      clubMarketValueEur: 210_000_000,
      squadRole: "Titular",
      age: 25,
    };
    const smallBrazilianClub = deriveClubEconomics({
      competitionId: "BRA4",
      country: "Brasil",
      reputation: 38,
      clubMarketValueEur: 3_000_000,
      transferBudgetEur: 500_000,
      wageBudgetBrlMonthly: 450_000,
      wageSpendBrlMonthly: 380_000,
    });
    const majorBrazilianClub = deriveClubEconomics({
      competitionId: "BRA1",
      country: "Brasil",
      reputation: 86,
      clubMarketValueEur: 180_000_000,
      transferBudgetEur: 50_000_000,
      wageBudgetBrlMonthly: 10_000_000,
      wageSpendBrlMonthly: 8_000_000,
    });

    expect(playerApproachIsPlausible(smallBrazilianClub, star)).toBe(false);
    expect(playerApproachIsPlausible(majorBrazilianClub, star)).toBe(true);
  });

  it("never returns a fee or salary above the buyer's available limits", () => {
    const buyers = [
      deriveClubEconomics({ competitionId: "BRA4", country: "Brasil", reputation: 40, clubMarketValueEur: 4_000_000, transferBudgetEur: 300_000, wageBudgetBrlMonthly: 600_000, wageSpendBrlMonthly: 500_000 }),
      deriveClubEconomics({ competitionId: "BRA2", country: "Brasil", reputation: 65, clubMarketValueEur: 40_000_000, transferBudgetEur: 5_000_000, wageBudgetBrlMonthly: 3_000_000, wageSpendBrlMonthly: 2_500_000 }),
      deriveClubEconomics({ competitionId: "ENG1", country: "Inglaterra", reputation: 90, clubMarketValueEur: 500_000_000, transferBudgetEur: 100_000_000, wageBudgetBrlMonthly: 30_000_000, wageSpendBrlMonthly: 22_000_000 }),
    ];
    const values = [100_000, 750_000, 2_500_000, 20_000_000, 100_000_000];

    for (const buyer of buyers) {
      for (const playerValueEur of values) {
        const terms = affordableTransferTerms({
          buyer,
          playerValueEur,
          currentSalaryBrlMonthly: playerValueEur * 0.025,
          feeMultiplier: 1.08,
          salaryMultiplier: 1.15,
        });
        if (!terms) continue;
        expect(terms.feeEur).toBeLessThanOrEqual(buyer.availableTransferBudgetEur);
        expect(terms.salaryBrlMonthly).toBeLessThanOrEqual(buyer.wageHeadroomBrlMonthly);
      }
    }
  });

  it("keeps simulated international window volume to two moves and a plausible mean", () => {
    const windows = Array.from({ length: 1_000 }, (_, index) => {
      const rng = new SeededRng(`market-window:${index}`);
      let moves = 0;
      for (let round = 0; round < 6; round += 1) {
        if (shouldGenerateWindowMove(rng.integer(1, 100), moves)) moves += 1;
      }
      return moves;
    });
    const average = windows.reduce((sum, moves) => sum + moves, 0) / windows.length;
    const activeWindows = windows.filter((moves) => moves > 0).length;

    expect(Math.max(...windows)).toBe(2);
    expect(average).toBeGreaterThan(1.1);
    expect(average).toBeLessThan(1.4);
    expect(activeWindows / windows.length).toBeGreaterThan(0.75);
    expect(activeWindows / windows.length).toBeLessThan(0.9);
  });
});
