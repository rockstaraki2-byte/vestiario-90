import type { ProfessionalCompetitionId } from "../data/brazil-2026/competitions";

export type MarketClubEconomyInput = {
  competitionId: ProfessionalCompetitionId | string;
  country?: string;
  reputation: number;
  clubMarketValueEur: number;
  transferBudgetEur?: number;
  wageBudgetBrlMonthly?: number;
  wageSpendBrlMonthly?: number;
};

export type MarketClubEconomy = {
  competitionTier: number;
  clubPower: number;
  transferBudgetCeilingEur: number;
  availableTransferBudgetEur: number;
  wageBudgetBrlMonthly: number;
  wageSpendBrlMonthly: number;
  wageHeadroomBrlMonthly: number;
};

export type MarketPlayerProfile = {
  overall: number;
  marketValueEur: number | null;
  competitionId: ProfessionalCompetitionId | string;
  country?: string;
  clubReputation: number;
  clubMarketValueEur: number;
  squadRole?: string;
  transferListed?: boolean;
  wantsToLeave?: boolean;
  age?: number;
};

export type AffordableTransferTerms = {
  feeEur: number;
  salaryBrlMonthly: number;
};

export const MARKET_WINDOW_MOVE_CHANCE_PERCENT = 24;
export const MARKET_WINDOW_MOVE_LIMIT = 2;

export function shouldGenerateWindowMove(rollPercent: number, existingMoves: number) {
  return existingMoves < MARKET_WINDOW_MOVE_LIMIT && rollPercent <= MARKET_WINDOW_MOVE_CHANCE_PERCENT;
}

/** Hard per-club transfer-budget bands in euros, by competition strength. */
export const MARKET_TRANSFER_BANDS = {
  BRA4: { tier: 1, floorEur: 45_000, ceilingEur: 750_000 },
  BRA3: { tier: 2, floorEur: 120_000, ceilingEur: 2_500_000 },
  BRA2: { tier: 3, floorEur: 350_000, ceilingEur: 12_000_000 },
  BRA1: { tier: 4, floorEur: 900_000, ceilingEur: 60_000_000 },
  TIER_1: { tier: 1, floorEur: 45_000, ceilingEur: 1_000_000 },
  TIER_2: { tier: 2, floorEur: 120_000, ceilingEur: 3_000_000 },
  TIER_3: { tier: 3, floorEur: 350_000, ceilingEur: 15_000_000 },
  TIER_4: { tier: 4, floorEur: 900_000, ceilingEur: 70_000_000 },
  TIER_5: { tier: 5, floorEur: 5_000_000, ceilingEur: 300_000_000 },
} as const;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

export function marketCompetitionTier(competitionId: string) {
  if (competitionId === "BRA4" || /(?:ENG|ESP|FRA)4$/.test(competitionId)) return 1;
  if (competitionId === "BRA3" || /(?:ENG|ESP|FRA)3$/.test(competitionId)) return 2;
  if (competitionId === "BRA2" || /(?:ENG|ESP|FRA)2$/.test(competitionId)) return 3;
  if (competitionId === "BRA1") return 4;
  if (["ENG1", "ESP1", "FRA1", "GER1", "ITA1"].includes(competitionId)) return 5;
  if (["POR1", "USA1", "KSA1", "RUS1", "CHN1"].includes(competitionId)) return 4;
  if (["POR2", "GER2", "ITA2"].includes(competitionId)) return 3;
  return 3;
}

function bandFor(competitionId: string) {
  if (competitionId in MARKET_TRANSFER_BANDS && competitionId.startsWith("BRA")) {
    return MARKET_TRANSFER_BANDS[competitionId as keyof typeof MARKET_TRANSFER_BANDS];
  }
  const tier = marketCompetitionTier(competitionId);
  return MARKET_TRANSFER_BANDS[`TIER_${tier}` as keyof typeof MARKET_TRANSFER_BANDS];
}

function countryPower(country?: string) {
  switch (country) {
    case "Brasil": return -2;
    case "Inglaterra": return 7;
    case "Espanha": return 5;
    case "França": return 3;
    case "Alemanha": return 6;
    case "Itália": return 5;
    case "Portugal": return 2;
    case "Arábia Saudita": return 8;
    case "Estados Unidos": return 5;
    case "Rússia": return 3;
    case "China": return 5;
    default: return 0;
  }
}

export function deriveClubEconomics(input: MarketClubEconomyInput): MarketClubEconomy {
  const band = bandFor(input.competitionId);
  const marketValue = Math.max(100_000, input.clubMarketValueEur || 0);
  const reputation = clamp(input.reputation, 20, 100);
  const revenueScale = clamp(Math.log10(marketValue) - 6, 0, 4);
  const transferRate = 0.035 + reputation * 0.00055;
  const estimatedBudget = clamp(marketValue * transferRate, band.floorEur, band.ceilingEur);
  const transferCeiling = Math.min(band.ceilingEur, Math.max(band.floorEur, estimatedBudget));
  const availableTransferBudget = Math.min(
    transferCeiling,
    Math.max(0, input.transferBudgetEur ?? estimatedBudget),
  );
  const wageSpend = Math.max(0, input.wageSpendBrlMonthly ?? 0);
  const wageMultiplier = clamp(1.06 + band.tier * 0.025 + reputation * 0.0007, 1.1, 1.24);
  const derivedWageCap = Math.max(wageSpend, Math.min(marketValue * 0.047, wageSpend * wageMultiplier));
  const wageBudget = Math.max(
    wageSpend,
    Math.min(input.wageBudgetBrlMonthly ?? derivedWageCap, marketValue * 0.052),
  );
  const clubPower = Math.round(
    band.tier * 20 + countryPower(input.country) + (reputation - 50) * 0.28 + revenueScale * 3,
  );
  return {
    competitionTier: band.tier,
    clubPower,
    transferBudgetCeilingEur: transferCeiling,
    availableTransferBudgetEur: availableTransferBudget,
    wageBudgetBrlMonthly: wageBudget,
    wageSpendBrlMonthly: wageSpend,
    wageHeadroomBrlMonthly: Math.max(0, wageBudget - wageSpend),
  };
}

export function estimatePlayerMonthlySalaryBrl(marketValueEur: number | null, overall = 60) {
  const value = marketValueEur ?? Math.max(300_000, (overall - 55) * 550_000);
  return Math.max(45_000, roundTo(value * 0.032, 5_000));
}

export function estimateExternalWageSpendBrl(players: Array<{ marketValueEur: number | null }>) {
  return players.reduce((sum, player) => sum + estimatePlayerMonthlySalaryBrl(player.marketValueEur), 0);
}

export function playerMarketLevel(player: MarketPlayerProfile) {
  const value = player.marketValueEur ?? 300_000;
  const valueBand = clamp((Math.log10(Math.max(1, value)) - 5) * 5, 0, 22);
  const roleWeight = player.squadRole === "Titular" || player.squadRole === "Líder" ? 5 : 0;
  return Math.round(player.overall * 0.55 + valueBand + marketCompetitionTier(player.competitionId) * 3 + roleWeight);
}

export function playerApproachIsPlausible(buyer: MarketClubEconomy, player: MarketPlayerProfile) {
  const level = playerMarketLevel(player);
  const isStar = player.overall >= 80 || (player.marketValueEur ?? 0) >= 20_000_000;
  const exceptionalMove = Boolean(player.transferListed || player.wantsToLeave || (player.age ?? 0) >= 32);
  const gap = exceptionalMove ? (isStar ? 12 : 20) : (isStar ? 8 : 14);
  return buyer.clubPower >= level - gap;
}

export function affordableTransferTerms(input: {
  buyer: MarketClubEconomy;
  playerValueEur: number;
  currentSalaryBrlMonthly: number;
  feeMultiplier: number;
  salaryMultiplier: number;
}): AffordableTransferTerms | undefined {
  const fee = roundTo(Math.max(50_000, input.playerValueEur * input.feeMultiplier), 50_000);
  const salary = roundTo(Math.max(35_000, input.currentSalaryBrlMonthly * input.salaryMultiplier), 5_000);
  if (fee > input.buyer.availableTransferBudgetEur || salary > input.buyer.wageHeadroomBrlMonthly) return undefined;
  return { feeEur: fee, salaryBrlMonthly: salary };
}

