import { describe, expect, it } from "vitest";
import {
  buildPitchFrame,
  interpolateFrame,
  interpolatePoint,
  kitForClub,
  type PitchPlacement,
  type PitchSnapshot,
} from "./live-match-pitch-model";

const homePlayers: PitchPlacement[] = [
  { player: { id: "home-gk", name: "Goleiro", position: "GOL" }, point: { x: 50, y: 91 }, label: "GOL", shirtNumber: 1, manual: false },
  { player: { id: "home-ata", name: "Atacante", position: "ATA" }, point: { x: 50, y: 14 }, label: "ATA", shirtNumber: 9, manual: false },
  { player: { id: "home-mc", name: "Meia", position: "MC" }, point: { x: 62, y: 51 }, label: "MC", shirtNumber: 8, manual: false },
];
const awayPlayers: PitchPlacement[] = [
  { player: { id: "away-gk", name: "Outro goleiro", position: "GOL" }, point: { x: 50, y: 91 }, label: "GOL", shirtNumber: 1, manual: false },
  { player: { id: "away-ata", name: "Outro atacante", position: "ATA" }, point: { x: 50, y: 14 }, label: "ATA", shirtNumber: 9, manual: false },
];
const snapshot: PitchSnapshot = {
  seed: "pitch-model",
  phase: "first_half",
  currentMinute: 18,
  possessionHome: 57,
  momentumHome: 12,
  homeTactic: { attackFocus: "Por dentro", width: "Normal" },
  awayTactic: { attackFocus: "Equilibrado", width: "Normal" },
  events: [{ minute: 18, type: "chance", team: "home", playerId: "home-ata", text: "Finalização perigosa", zone: "center" }],
};

describe("live match pitch motion model", () => {
  it("eases positions and camera between simulation snapshots", () => {
    const from = buildPitchFrame(snapshot, { id: "home" }, { id: "away" }, homePlayers, awayPlayers)!;
    const to = { ...from, ball: { x: 80, y: 24 }, camera: { x: 80, y: 24, zoom: 1.2 } };
    const middle = interpolateFrame(from, to, 0.5);

    expect(interpolatePoint({ x: 10, y: 20 }, { x: 30, y: 60 }, 0.5)).toEqual({ x: 20, y: 40 });
    expect(middle.ball.x).toBeCloseTo((from.ball.x + to.ball.x) / 2);
    expect(middle.camera.x).toBeCloseTo(65);
    expect(middle.camera.zoom).toBeCloseTo((from.camera.zoom + to.camera.zoom) / 2);
    expect(middle.players).toHaveLength(5);
    expect(middle.players.find((player) => player.key === "home:home-ata")?.carrier).toBe(true);
  });

  it("moves the scorer and nearby teammates into a visible celebration", () => {
    const goal = { minute: 31, type: "goal" as const, team: "home" as const, playerId: "home-ata", text: "Gol", zone: "right" as const };
    const frame = buildPitchFrame({ ...snapshot, events: [goal] }, { id: "home" }, { id: "away" }, homePlayers, awayPlayers, goal)!;
    const scorer = frame.players.find((player) => player.player.id === "home-ata");
    const teammate = frame.players.find((player) => player.player.id === "home-mc");

    expect(frame.camera.zoom).toBeGreaterThan(1.2);
    expect(frame.danger).toBe(true);
    expect(scorer?.point.y).toBe(8);
    expect(teammate?.point.y).toBeGreaterThan(8);
    expect(frame.carrier.player.id).toBe("home-ata");
  });

  it("uses recognizable club colors and a distinct keeper color", () => {
    const palmeiras = { name: "Palmeiras", color: "#123456" };
    expect(kitForClub(palmeiras, "home").primary).toBe("#087343");
    expect(kitForClub(palmeiras, "home", true).primary).not.toBe(kitForClub(palmeiras, "home").primary);
  });
});
