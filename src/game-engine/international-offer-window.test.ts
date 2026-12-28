import { describe, expect, it } from "vitest";
import type { SeasonState } from "./season";
import {
  createInternationalMarket,
  internationalIncomingOfferIsOpen,
  internationalMarketBuyerPool,
  processInternationalMarketRound,
  respondInternationalIncoming,
} from "./international-market";

describe("international incoming offer window", () => {
  const pendingOffer = { direction: "Saída" as const, status: "Pendente" as const, expiresRound: 10 };

  it("allows a pending offer only inside its transfer window and reply deadline", () => {
    expect(internationalIncomingOfferIsOpen(pendingOffer, "2026-08-15", "BRA1", 10)).toBe(true);
    expect(internationalIncomingOfferIsOpen(pendingOffer, "2026-10-01", "BRA1", 10)).toBe(false);
    expect(internationalIncomingOfferIsOpen(pendingOffer, "2026-08-15", "BRA1", 11)).toBe(false);
    expect(internationalIncomingOfferIsOpen({ ...pendingOffer, status: "Aceita" }, "2026-08-15", "BRA1", 10)).toBe(false);
  });

  it("includes Chinese clubs as transfer suitors without adding a playable league", () => {
    const chineseBuyers = internationalMarketBuyerPool("BRA1").filter((buyer) => buyer.country === "China");
    expect(chineseBuyers.map((buyer) => buyer.name)).toEqual(["Shanghai Port", "Shandong Taishan", "Beijing Guoan"]);
    expect(chineseBuyers.every((buyer) => buyer.competitionId === "CHN1")).toBe(true);
  });

  it("expires stale offers in the processor and refuses a late acceptance", () => {
    const offer = {
      id: "late-intl-offer",
      direction: "Saída" as const,
      externalClubName: "Real Madrid",
      externalCompetitionId: "ESP1" as const,
      playerId: "p-1",
      playerName: "Atacante",
      feeEur: 8_000_000,
      salaryBrlMonthly: 650_000,
      createdRound: 5,
      expiresRound: 6,
      status: "Pendente" as const,
      message: "Proposta recebida.",
    };
    const makeState = () => {
      const internationalMarket = createInternationalMarket();
      internationalMarket.offers.push({ ...offer });
      return {
        currentDate: "2026-10-01",
        currentRound: 7,
        competitionId: "BRA1",
        baseSeed: "window-expiry",
        internationalMarket,
        livingWorld: { inbox: [], news: [] },
        league: { clubs: [] },
        selectedClubId: "club-1",
      } as unknown as SeasonState;
    };

    const processed = processInternationalMarketRound(makeState());
    expect(processed.internationalMarket.offers[0].status).toBe("Expirada");
    const response = respondInternationalIncoming(makeState(), offer.id, true);
    expect(response.state.internationalMarket.offers[0].status).toBe("Expirada");
    expect(response.message).toContain("expirou");
  });

  it("keeps an integrated simulated window within buyer budgets and its volume cap", () => {
    const simulateWindow = (seed: string) => {
      const club = {
        id: "user-club",
        name: "Grêmio",
        shortName: "GRE",
        reputation: 85,
        marketValueEur: 180_000_000,
        transferBudgetEur: 25_000_000,
        wageBudgetBrlMonthly: 10_000_000,
        players: [{
          id: "user-player-1",
          name: "Atacante",
          position: "ATA",
          age: 27,
          marketValueEur: 8_000_000,
          overall: 82,
          squadRole: "Titular",
          transferListed: false,
          wantsToLeave: false,
          contract: { salaryBrlMonthly: 700_000 },
        }],
      };
      let simulated = {
        baseSeed: seed,
        year: 2026,
        currentRound: 1,
        currentDate: "2026-08-15",
        competitionId: "BRA1",
        selectedClubId: club.id,
        league: { clubs: [club] },
        internationalMarket: createInternationalMarket(),
        livingWorld: { sequence: 0, inbox: [], news: [] },
      } as unknown as SeasonState;
      for (let round = 1; round <= 6; round += 1) {
        const date = new Date(Date.UTC(2026, 7, 15 + (round - 1) * 7)).toISOString().slice(0, 10);
        simulated = processInternationalMarketRound({ ...simulated, currentRound: round, currentDate: date });
      }
      const offers = simulated.internationalMarket.offers.filter((offer) => offer.direction === "Saída" && offer.windowKey === "2026:jul-sep");
      const deals = simulated.internationalMarket.history.filter((deal) => deal.kind === "IA x IA" && deal.windowKey === "2026:jul-sep");

      expect(offers.length).toBeLessThanOrEqual(2);
      expect(deals.length).toBeLessThanOrEqual(2);
      for (const offer of offers) {
        expect(offer.buyerBudgetBeforeEur).toBeDefined();
        expect(offer.buyerWageHeadroomBeforeBrlMonthly).toBeDefined();
        expect(offer.feeEur).toBeLessThanOrEqual(offer.buyerBudgetBeforeEur!);
        expect(offer.salaryBrlMonthly).toBeLessThanOrEqual(offer.buyerWageHeadroomBeforeBrlMonthly!);
      }
      for (const deal of deals) {
        expect(deal.buyerBudgetBeforeEur).toBeDefined();
        expect(deal.buyerWageHeadroomBeforeBrlMonthly).toBeDefined();
        expect(deal.feeEur).toBeLessThanOrEqual(deal.buyerBudgetBeforeEur!);
        expect(deal.salaryBrlMonthly).toBeLessThanOrEqual(deal.buyerWageHeadroomBeforeBrlMonthly!);
      }
      return offers.length + deals.length;
    };
    const windows = Array.from({ length: 100 }, (_, index) => simulateWindow(`integrated-market-window-${index}`));
    const average = windows.reduce((sum, moves) => sum + moves, 0) / windows.length;
    const activeWindows = windows.filter((moves) => moves > 0).length;

    expect(average).toBeGreaterThan(0.5);
    expect(average).toBeLessThan(3.5);
    expect(activeWindows).toBeGreaterThan(20);
  });
});
