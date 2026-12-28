import { describe, expect, it } from "vitest";
import { nextClubCommitment } from "./calendar-coordinator";
import { processInternationalMarketRound, respondInternationalIncoming } from "./international-market";
import { processMarketRound, respondToIncomingOffer } from "./market";
import { dismissIncomingOfferNotice, incomingOfferInboxEventId } from "./world-events";
import {
  advanceCalendarDay,
  createSeason,
  delegateMediaSessionToAssistant,
  getTodayUserCupMatch,
} from "./season";
import { pendingMediaSessions } from "./media-world";

const baseSeason = createSeason("continue-flow-focused", 2026);

describe("Continue: ofertas e preparação do jogo", () => {
  it("aceitar dentro da janela conclui a proposta nacional e resolve a mesma decisão", () => {
    const season = structuredClone(baseSeason);
    const seller = season.league.clubs.find((club) => club.id === season.selectedClubId)!;
    const buyer = season.league.clubs.find((club) => club.id !== seller.id)!;
    const player = seller.players[0];
    buyer.transferBudgetEur = 250_000_000;
    season.market.offers.push({
      id: "continue-domestic-accept",
      type: "Compra",
      buyerClubId: buyer.id,
      sellerClubId: seller.id,
      playerId: player.id,
      feeEur: 1_000_000,
      salaryBrlMonthly: player.contract.salaryBrlMonthly,
      createdRound: season.currentRound,
      expiresRound: season.currentRound + 2,
      status: "Pendente",
      message: "Proposta de teste",
      personalTermsAgreed: true,
    });

    const opened = processMarketRound(season);
    const accepted = respondToIncomingOffer(opened, "continue-domestic-accept", true);

    expect(accepted.state.market.offers.find((offer) => offer.id === "continue-domestic-accept")?.status).toBe("Concluída");
    expect(accepted.state.league.clubs.find((club) => club.id === buyer.id)?.players.some((item) => item.id === player.id)).toBe(true);
    expect(accepted.state.livingWorld.inbox.find((event) => event.id === "market-incoming-continue-domestic-accept")).toMatchObject({
      unread: false,
      resolved: true,
    });
    expect(accepted.state.market.negotiations?.find((saga) => saga.offerId === "continue-domestic-accept")?.stage).toBe("Concluída");
  });

  it("aceitar fora da janela resolve a parada e registra na próxima janela", () => {
    const season = structuredClone(baseSeason);
    season.currentRound = 11;
    const seller = season.league.clubs.find((club) => club.id === season.selectedClubId)!;
    const buyer = season.league.clubs.find((club) => club.id !== seller.id)!;
    const player = seller.players[0];
    buyer.transferBudgetEur = 250_000_000;
    season.market.offers.push({
      id: "continue-domestic-delayed",
      type: "Compra",
      buyerClubId: buyer.id,
      sellerClubId: seller.id,
      playerId: player.id,
      feeEur: 1_000_000,
      salaryBrlMonthly: player.contract.salaryBrlMonthly,
      createdRound: season.currentRound,
      expiresRound: season.currentRound + 2,
      status: "Pendente",
      message: "Proposta de teste",
      personalTermsAgreed: true,
    });

    const opened = processMarketRound(season);
    const accepted = respondToIncomingOffer(opened, "continue-domestic-delayed", true);
    const acceptedOffer = accepted.state.market.offers.find((offer) => offer.id === "continue-domestic-delayed");
    expect(acceptedOffer?.status).toBe("Aceita");
    expect(acceptedOffer?.message).toContain("próxima janela");
    expect(accepted.state.market.negotiations?.find((saga) => saga.offerId === "continue-domestic-delayed")?.stage).toBe("Documentação");
    expect(accepted.state.livingWorld.inbox.find((event) => event.id === "market-incoming-continue-domestic-delayed")?.resolved).toBe(true);

    const nextWindow = processMarketRound({
      ...accepted.state,
      currentDate: addDays(accepted.state.currentDate, 1),
      currentRound: 19,
      market: { ...accepted.state.market, lastProcessedRound: 19 },
    });
    expect(nextWindow.market.offers.find((offer) => offer.id === "continue-domestic-delayed")?.status).toBe("Concluída");
    expect(nextWindow.league.clubs.find((club) => club.id === buyer.id)?.players.some((item) => item.id === player.id)).toBe(true);
    expect(nextWindow.market.negotiations?.find((saga) => saga.offerId === "continue-domestic-delayed")?.stage).toBe("Concluída");
    expect(nextWindow.livingWorld.inbox.find((event) => event.id === "market-incoming-continue-domestic-delayed")?.resolved).toBe(true);
    const registrationEvent = nextWindow.livingWorld.inbox.find((event) => event.id === "market-registration-continue-domestic-delayed");
    expect(registrationEvent).toMatchObject({ unread: false, resolved: true });
    const continued = advanceCalendarDay({ ...nextWindow, livingWorld: { ...nextWindow.livingWorld, inbox: [registrationEvent!] } });
    expect(continued.reason).not.toContain("Transferência registrada");
  });

  it("recusar a proposta nacional é terminal e não volta a parar o Continue", () => {
    const season = structuredClone(baseSeason);
    const seller = season.league.clubs.find((club) => club.id === season.selectedClubId)!;
    const buyer = season.league.clubs.find((club) => club.id !== seller.id)!;
    const player = seller.players[0];
    season.market.offers.push({
      id: "continue-domestic-reject",
      type: "Compra",
      buyerClubId: buyer.id,
      sellerClubId: seller.id,
      playerId: player.id,
      feeEur: 1_000_000,
      salaryBrlMonthly: player.contract.salaryBrlMonthly,
      createdRound: season.currentRound,
      expiresRound: season.currentRound + 2,
      status: "Pendente",
      message: "Proposta de teste",
    });

    const opened = processMarketRound(season);
    const rejected = respondToIncomingOffer(opened, "continue-domestic-reject", false);
    const repeated = respondToIncomingOffer(rejected.state, "continue-domestic-reject", false);
    const later = processMarketRound({ ...rejected.state, currentDate: addDays(rejected.state.currentDate, 1) });

    expect(rejected.state.market.offers.find((offer) => offer.id === "continue-domestic-reject")?.status).toBe("Recusada");
    expect(rejected.state.market.negotiations?.find((saga) => saga.offerId === "continue-domestic-reject")?.stage).toBe("Encerrada");
    expect(rejected.state.livingWorld.inbox.find((event) => event.id === "market-incoming-continue-domestic-reject")).toMatchObject({
      unread: false,
      resolved: true,
    });
    expect(repeated.state.market.offers.find((offer) => offer.id === "continue-domestic-reject")?.status).toBe("Recusada");
    expect(later.market.offers.find((offer) => offer.id === "continue-domestic-reject")?.status).toBe("Recusada");
    expect(later.livingWorld.inbox.find((event) => event.id === "market-incoming-continue-domestic-reject")?.resolved).toBe(true);
  });

  it("dispensar o aviso remove só a interrupção, mantendo a oferta disponível", () => {
    const season = structuredClone(baseSeason);
    const seller = season.league.clubs.find((club) => club.id === season.selectedClubId)!;
    const buyer = season.league.clubs.find((club) => club.id !== seller.id)!;
    const player = seller.players[0];
    const offerId = "continue-domestic-dismiss";
    season.market.offers.push({
      id: offerId,
      type: "Compra",
      buyerClubId: buyer.id,
      sellerClubId: seller.id,
      playerId: player.id,
      feeEur: 1_000_000,
      salaryBrlMonthly: player.contract.salaryBrlMonthly,
      createdRound: season.currentRound,
      expiresRound: season.currentRound + 2,
      status: "Pendente",
      message: "Proposta de teste",
    });

    const opened = processMarketRound(season);
    const eventId = incomingOfferInboxEventId("domestic", offerId);
    const dismissed = {
      ...opened,
      livingWorld: dismissIncomingOfferNotice(opened.livingWorld, eventId),
    };
    const later = processMarketRound({ ...dismissed, currentDate: addDays(dismissed.currentDate, 1) });

    expect(dismissed.market.offers.find((offer) => offer.id === offerId)?.status).toBe("Pendente");
    expect(dismissed.livingWorld.inbox.find((event) => event.id === eventId)).toMatchObject({
      unread: false,
      resolved: true,
    });
    expect(later.livingWorld.inbox.find((event) => event.id === eventId)?.resolved).toBe(true);
    expect(later.market.offers.find((offer) => offer.id === offerId)?.status).toBe("Pendente");
  });

  it("aceitar e recusar proposta internacional fecha oferta, caixa e negociação", () => {
    const season = structuredClone(baseSeason);
    season.currentDate = "2026-11-15";
    const club = season.league.clubs.find((item) => item.id === season.selectedClubId)!;
    const player = club.players[0], secondPlayer = club.players[1];
    const incomingOffer = (id: string, target: typeof player) => ({
      id,
      direction: "Saída" as const,
      type: "Compra" as const,
      externalClubName: "Clube Internacional",
      externalCompetitionId: "ENG1" as const,
      playerId: target.id,
      playerName: target.name,
      feeEur: 5_000_000,
      salaryBrlMonthly: target.contract.salaryBrlMonthly,
      createdRound: season.currentRound,
      expiresRound: season.currentRound + 2,
      status: "Pendente" as const,
      message: "Proposta de teste",
    });
    season.internationalMarket.offers.push(
      incomingOffer("continue-international-accept", player),
      incomingOffer("continue-international-reject", secondPlayer),
    );

    const opened = processInternationalMarketRound(season);
    const accepted = respondInternationalIncoming(opened, "continue-international-accept", true);
    const rejected = respondInternationalIncoming(accepted.state, "continue-international-reject", false);
    const later = processInternationalMarketRound({ ...rejected.state, currentDate: addDays(rejected.state.currentDate, 1) });

    expect(accepted.state.internationalMarket.offers.find((offer) => offer.id === "continue-international-accept")?.status).toBe("Concluída");
    expect(accepted.state.league.clubs.find((item) => item.id === club.id)?.players.some((item) => item.id === player.id)).toBe(false);
    expect(accepted.state.internationalMarket.negotiations?.find((saga) => saga.offerId === "continue-international-accept")?.stage).toBe("Concluída");
    expect(accepted.state.livingWorld.inbox.find((event) => event.id === "intl-offer-inbox-continue-international-accept")).toMatchObject({
      unread: false,
      resolved: true,
    });
    expect(rejected.state.internationalMarket.offers.find((offer) => offer.id === "continue-international-reject")?.status).toBe("Recusada");
    expect(rejected.state.internationalMarket.negotiations?.find((saga) => saga.offerId === "continue-international-reject")?.stage).toBe("Encerrada");
    expect(rejected.state.livingWorld.inbox.find((event) => event.id === "intl-offer-inbox-continue-international-reject")).toMatchObject({
      unread: false,
      resolved: true,
    });
    expect(later.internationalMarket.offers.find((offer) => offer.id === "continue-international-accept")?.status).toBe("Concluída");
    expect(later.internationalMarket.offers.find((offer) => offer.id === "continue-international-reject")?.status).toBe("Recusada");
  });

  it("leva Continue da coletiva ao preparo de uma partida de copa no mesmo dia", () => {
    const season = structuredClone(baseSeason);
    const clubId = season.selectedClubId;
    const cupMatch = season.worldCompetitions.tournaments
      .flatMap((tournament) => tournament.matches)
      .filter((match) => !match.played && (match.home.activeClubId === clubId || match.away.activeClubId === clubId))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    expect(cupMatch).toBeDefined();
    season.currentDate = cupMatch!.date;
    const userIsHome = cupMatch!.home.activeClubId === clubId;
    const rival = userIsHome ? cupMatch!.away : cupMatch!.home;
    rival.activeClubId = undefined;
    rival.name = "Visitante convidado";
    season.preferences = {
      ...season.preferences,
      responsibilities: { ...season.preferences.responsibilities, pressConferences: "Treinador" },
    };
    for (const fixture of season.league.fixtures) {
      if (!fixture.played && (fixture.homeClubId === clubId || fixture.awayClubId === clubId)) {
        fixture.date = addDays(cupMatch!.date, 14 + fixture.round);
      }
    }

    expect(getTodayUserCupMatch(season)?.match.id).toBe(cupMatch!.id);
    expect(nextClubCommitment(season)).toMatchObject({ kind: "cup", date: cupMatch!.date });
    const pregame = advanceCalendarDay(season);
    expect(pregame.route).toBe("media");
    const session = pendingMediaSessions(pregame.state.mediaWorld, pregame.state.competitionId)
      .find((item) => item.format === "Coletiva pré-jogo" && item.matchKey === cupMatch!.id);
    expect(session).toBeDefined();

    const answered = delegateMediaSessionToAssistant(pregame.state, session!.id).state;
    const matchday = advanceCalendarDay(answered);
    expect(matchday.route).toBe("matchday");
    expect(getTodayUserCupMatch(matchday.state)?.match.id).toBe(cupMatch!.id);
  });
});

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
