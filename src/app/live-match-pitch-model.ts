import type { LeagueClub, LeaguePlayer } from "@/game-engine/league";
import type { MatchEvent } from "@/game-engine/match";
import type { LiveMatchPhase, MatchSide } from "@/game-engine/live-match";
import type { TacticalPlayerPlacement } from "@/game-engine/tactics-layout";

export type PitchPoint = { x: number; y: number };
export type PitchZone = "left" | "center" | "right";
type PitchPlayer = Pick<LeaguePlayer, "id" | "name" | "position">;
export type PitchPlacement = Omit<TacticalPlayerPlacement, "player"> & { player: PitchPlayer };
export type PitchSnapshot = {
  seed: string;
  phase: LiveMatchPhase;
  currentMinute: number;
  possessionHome: number;
  momentumHome?: number;
  homeTactic: { attackFocus: string; width: string };
  awayTactic: { attackFocus: string; width: string };
  events: MatchEvent[];
};
export type PitchToken = {
  key: string;
  player: PitchPlayer;
  side: MatchSide;
  point: PitchPoint;
  shirtNumber: number;
  goalkeeper: boolean;
  carrier: boolean;
  alpha?: number;
};
export type PitchCamera = { x: number; y: number; zoom: number };
export type PitchFrame = {
  players: PitchToken[];
  ball: PitchPoint;
  carrier: { player: PitchPlayer; side: MatchSide };
  attackSide: MatchSide;
  zone: PitchZone;
  danger: boolean;
  camera: PitchCamera;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const roleGroups = {
  defender: new Set(["ZAG", "LE", "LD"]),
  midfielder: new Set(["VOL", "MC", "MEI"]),
  forward: new Set(["PE", "PD", "ATA"]),
};
const zoneX: Record<PitchZone, number> = { left: 23, center: 50, right: 77 };

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return hash >>> 0;
}

function roleOf(position: string): "keeper" | "defender" | "midfielder" | "forward" {
  if (position === "GOL") return "keeper";
  if (roleGroups.defender.has(position)) return "defender";
  if (roleGroups.midfielder.has(position)) return "midfielder";
  return "forward";
}

function selectedZone(session: PitchSnapshot, attackSide: MatchSide, event?: MatchEvent): PitchZone {
  if (event?.zone) return event.zone;
  const tactic = attackSide === "home" ? session.homeTactic : session.awayTactic;
  if (tactic.attackFocus === "Esquerda") return "left";
  if (tactic.attackFocus === "Direita") return "right";
  if (tactic.attackFocus === "Por dentro") return "center";
  if (tactic.attackFocus === "Pelos lados" || tactic.width === "Ampla") {
    return (session.currentMinute + stableHash(session.seed) % 2) % 2 === 0 ? "left" : "right";
  }
  return (["left", "center", "right"] as const)[stableHash(`${session.seed}:${session.currentMinute}:${attackSide}`) % 3];
}

function eventProgress(type?: MatchEvent["type"]) {
  if (type === "goal" || type === "penalty") return 0.97;
  if (type === "chance") return 0.86;
  if (type === "corner" || type === "free_kick") return 0.78;
  if (type === "interception" || type === "tackle") return 0.46;
  if (type === "kickoff") return 0.42;
  return 0.5;
}

function chooseCarrier(placements: PitchPlacement[], side: MatchSide, zone: PitchZone, key: string) {
  const preferred = zone === "left"
    ? ["PE", "LE", "MEI", "MC", "ATA"]
    : zone === "right"
      ? ["PD", "LD", "MEI", "MC", "ATA"]
      : ["ATA", "MEI", "MC", "VOL"];
  const candidates = placements.filter(({ player }) => preferred.includes(player.position));
  const pool = candidates.length ? candidates : placements;
  const pick = pool[stableHash(key) % Math.max(1, pool.length)];
  return pick ? { placement: pick, side } : undefined;
}

function basePoint(placement: PitchPlacement, side: MatchSide): PitchPoint {
  return { x: placement.point.x, y: side === "home" ? placement.point.y : 100 - placement.point.y };
}

function movementFor(player: PitchPlayer, attacking: boolean) {
  const role = roleOf(player.position);
  if (attacking) return role === "keeper" ? 1 : role === "defender" ? 5 : role === "midfielder" ? 13 : 18;
  return role === "keeper" ? 2 : role === "defender" ? 11 : role === "midfielder" ? 8 : 4;
}

export function buildPitchFrame(
  session: PitchSnapshot,
  home: Pick<LeagueClub, "id">,
  away: Pick<LeagueClub, "id">,
  homePlayers: PitchPlacement[],
  awayPlayers: PitchPlacement[],
  celebration?: MatchEvent | null,
): PitchFrame | undefined {
  const all = [
    ...homePlayers.map((placement) => ({ placement, side: "home" as const })),
    ...awayPlayers.map((placement) => ({ placement, side: "away" as const })),
  ];
  if (!all.length) return undefined;

  const last = session.events.at(-1);
  const inCurrentMinute = Boolean(last && last.minute === session.currentMinute && last.team !== "neutral");
  const attackSide: MatchSide = celebration?.team === "home" || celebration?.team === "away"
    ? celebration.team
    : inCurrentMinute && (last?.team === "home" || last?.team === "away")
      ? last.team
      : session.possessionHome + (session.momentumHome ?? 0) * 0.08 >= 50 ? "home" : "away";
  const event = celebration ?? (inCurrentMinute ? last : undefined);
  const zone = selectedZone(session, attackSide, event);
  const danger = Boolean(celebration || (inCurrentMinute && last && ["goal", "chance", "corner", "free_kick", "penalty"].includes(last.type)));
  const type = event?.type;
  const wave = Math.sin((session.currentMinute + stableHash(`${session.seed}:${attackSide}`) % 13) * 0.24) * 0.12;
  const momentum = attackSide === "home" ? (session.momentumHome ?? 0) : -(session.momentumHome ?? 0);
  const progress = clamp((inCurrentMinute ? eventProgress(type) : 0.45) + wave + momentum / 500, 0.2, 0.98);
  const attackDirection = attackSide === "home" ? -1 : 1;
  const attackX = zoneX[zone];
  const ballY = attackSide === "home" ? 67 - progress * 59 : 33 + progress * 59;
  const currentEventPlayer = event?.playerId ? all.find(({ placement }) => placement.player.id === event.playerId) : undefined;
  const carrierRef = currentEventPlayer ?? chooseCarrier(attackSide === "home" ? homePlayers : awayPlayers, attackSide, zone, `${session.seed}:${session.currentMinute}:${zone}`);
  const carrierPlacement = carrierRef?.placement ?? all[0].placement;
  const carrierSide = carrierRef?.side ?? "home";
  const scoringSide: MatchSide | undefined = celebration?.team === "home" || celebration?.team === "away" ? celebration.team : undefined;
  const scorerId = celebration?.playerId;
  const scorerPoint: PitchPoint = { x: attackX, y: scoringSide === "home" ? 8 : 92 };

  const players: PitchToken[] = all.map(({ placement, side }) => {
    const role = roleOf(placement.player.position);
    const attacking = side === attackSide;
    const base = basePoint(placement, side);
    const advance = (progress - 0.42) * movementFor(placement.player, attacking) * attackDirection;
    const laneStrength = role === "keeper" ? 0.04 : role === "defender" ? 0.16 : role === "midfielder" ? 0.3 : 0.42;
    const lane = (attackX - 50) * laneStrength;
    const phase = stableHash(`${session.seed}:${placement.player.id}`) % 23;
    let point = {
      x: clamp(base.x + lane + Math.sin(session.currentMinute * 0.12 + phase) * 1.2, 5, 95),
      y: clamp(base.y + advance + Math.cos(session.currentMinute * 0.11 + phase) * 0.65, 5, 95),
    };

    if (scoringSide === side && role !== "keeper") {
      if (placement.player.id === scorerId) point = { ...scorerPoint };
      else {
        const spread = (stableHash(`${session.seed}:celebrate:${placement.player.id}`) % 9) - 4;
        point = { x: clamp(scorerPoint.x + spread * 2.6, 9, 91), y: clamp(scorerPoint.y - attackDirection * (4 + Math.abs(spread) * 1.4), 5, 95) };
      }
    }

    return {
      key: `${side}:${placement.player.id}`,
      player: placement.player,
      side,
      point,
      shirtNumber: placement.shirtNumber,
      goalkeeper: role === "keeper",
      carrier: placement.player.id === carrierPlacement.player.id && side === carrierSide,
    };
  });
  const carrier = players.find((token) => token.carrier) ?? players[0];
  const ball: PitchPoint = celebration
    ? { x: carrier.point.x, y: carrier.point.y + attackDirection * 2.5 }
    : { x: clamp(carrier.point.x + Math.sin(session.currentMinute * 0.4) * 2, 4, 96), y: clamp(ballY, 4, 96) };
  const carrierPoint = players.find((token) => token.key === carrier.key)?.point ?? carrier.point;
  if (!celebration && carrier) {
    const carrierBallY = clamp(carrierPoint.y + attackDirection * 2.5, 4, 96);
    ball.y = clamp(ballY * 0.35 + carrierBallY * 0.65, 4, 96);
  }

  const focus = danger || celebration ? (celebration ? scorerPoint : { x: attackX, y: ball.y }) : { x: 50, y: 50 };
  const camera: PitchCamera = { x: focus.x, y: focus.y, zoom: celebration ? 1.23 : danger ? 1.12 : 1 };
  return { players, ball, carrier: { player: carrier.player, side: carrier.side }, attackSide, zone, danger, camera };
}

export function smoothProgress(value: number) {
  const progress = clamp(value, 0, 1);
  return progress * progress * (3 - 2 * progress);
}

export function interpolatePoint(from: PitchPoint, to: PitchPoint, progress: number): PitchPoint {
  const t = smoothProgress(progress);
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

export function interpolateFrame(from: PitchFrame, to: PitchFrame, progress: number): PitchFrame {
  const t = smoothProgress(progress);
  const previous = new Map(from.players.map((player) => [player.key, player]));
  const next = new Map(to.players.map((player) => [player.key, player]));
  const players: PitchToken[] = [];

  for (const player of from.players) {
    const destination = next.get(player.key);
    if (!destination) {
      players.push({ ...player, alpha: 1 - t });
      continue;
    }
    players.push({ ...destination, point: interpolatePoint(player.point, destination.point, progress), alpha: 1 });
  }
  for (const player of to.players) {
    if (!previous.has(player.key)) players.push({ ...player, alpha: t });
  }

  return {
    ...to,
    players,
    ball: interpolatePoint(from.ball, to.ball, progress),
    camera: {
      x: from.camera.x + (to.camera.x - from.camera.x) * t,
      y: from.camera.y + (to.camera.y - from.camera.y) * t,
      zoom: from.camera.zoom + (to.camera.zoom - from.camera.zoom) * t,
    },
  };
}

export type ClubKit = { primary: string; secondary: string };
const TEAM_KITS: Array<[string[], ClubKit]> = [
  [["palmeiras"], { primary: "#087343", secondary: "#f4f1e6" }],
  [["flamengo"], { primary: "#c8102e", secondary: "#101010" }],
  [["corinthians"], { primary: "#181a1b", secondary: "#f4f2ed" }],
  [["sao paulo"], { primary: "#e2202b", secondary: "#111111" }],
  [["santos"], { primary: "#f4f3ed", secondary: "#151515" }],
  [["botafogo"], { primary: "#101214", secondary: "#f4f2ed" }],
  [["fluminense"], { primary: "#7d2639", secondary: "#176645" }],
  [["vasco"], { primary: "#111111", secondary: "#f4f2ed" }],
  [["gremio"], { primary: "#1682bc", secondary: "#111111" }],
  [["internacional"], { primary: "#d31f2a", secondary: "#f4f2ed" }],
  [["atletico mineiro", "atletico mg"], { primary: "#111111", secondary: "#f4f2ed" }],
  [["cruzeiro"], { primary: "#1452a0", secondary: "#f4f2ed" }],
  [["bahia"], { primary: "#185aa7", secondary: "#e32b3c" }],
  [["athletico paranaense", "athletico pr"], { primary: "#c8202f", secondary: "#111111" }],
  [["fortaleza"], { primary: "#144b96", secondary: "#d92d3f" }],
  [["ceara"], { primary: "#111111", secondary: "#f4f2ed" }],
  [["goias"], { primary: "#117443", secondary: "#f4f2ed" }],
  [["bragantino"], { primary: "#d92935", secondary: "#f4f2ed" }],
  [["sport recife", "sport club do recife"], { primary: "#c82937", secondary: "#111111" }],
  [["coritiba"], { primary: "#13804b", secondary: "#f4f2ed" }],
  [["ponte preta"], { primary: "#111111", secondary: "#f4f2ed" }],
  [["real madrid"], { primary: "#f5f2e9", secondary: "#e4bd48" }],
  [["barcelona"], { primary: "#a50044", secondary: "#07529a" }],
  [["manchester city"], { primary: "#6cabdd", secondary: "#182b4a" }],
  [["manchester united"], { primary: "#da291c", secondary: "#f6f1e7" }],
  [["liverpool"], { primary: "#c8102e", secondary: "#f6f1e7" }],
  [["arsenal"], { primary: "#ef0107", secondary: "#f6f1e7" }],
  [["bayern"], { primary: "#dc052d", secondary: "#f6f1e7" }],
  [["paris saint germain", "paris sg"], { primary: "#064378", secondary: "#e53571" }],
  [["juventus"], { primary: "#111111", secondary: "#f6f1e7" }],
  [["ac milan", "milan"], { primary: "#d0182b", secondary: "#111111" }],
  [["inter milan", "internazionale"], { primary: "#0a54a3", secondary: "#111111" }],
];

function normalizeClubName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function kitForClub(club: Pick<LeagueClub, "name" | "color">, side: MatchSide, goalkeeper = false): ClubKit {
  if (goalkeeper) return side === "home" ? { primary: "#f2c94c", secondary: "#20251b" } : { primary: "#54d7df", secondary: "#12343c" };
  const name = normalizeClubName(club.name);
  const kit = TEAM_KITS.find(([names]) => names.some((candidate) => name.includes(candidate)));
  if (kit) return kit[1];
  const fallback = /^#[0-9a-f]{6}$/i.test(club.color) ? club.color : side === "home" ? "#087343" : "#315da7";
  return { primary: fallback, secondary: side === "home" ? "#f4f2ed" : "#111418" };
}
