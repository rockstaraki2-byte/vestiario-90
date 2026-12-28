"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LeagueClub } from "@/game-engine/league";
import type { LiveMatchState } from "@/game-engine/live-match";
import type { MatchEvent } from "@/game-engine/match";
import type { TacticalPlayerPlacement } from "@/game-engine/tactics-layout";
import {
  buildPitchFrame,
  interpolateFrame,
  kitForClub,
  type ClubKit,
  type PitchFrame,
} from "./live-match-pitch-model";
import styles from "./live-match-pitch.module.css";

type Props = {
  session: LiveMatchState;
  home: LeagueClub;
  away: LeagueClub;
  homePlayers: TacticalPlayerPlacement[];
  awayPlayers: TacticalPlayerPlacement[];
  running: boolean;
  speedMs: number;
  celebration?: MatchEvent | null;
};

type Kits = { home: ClubKit; away: ClubKit; homeKeeper: ClubKit; awayKeeper: ClubKit };
type Tween = { from: PitchFrame; to: PitchFrame; startedAt: number | null; duration: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function drawField(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const margin = Math.max(8, Math.min(width, height) * 0.045);
  const left = margin;
  const top = margin;
  const fieldWidth = width - margin * 2;
  const fieldHeight = height - margin * 2;
  const centerX = width / 2;
  const centerY = height / 2;
  const boxWidth = fieldWidth * 0.36;
  const boxHeight = fieldHeight * 0.14;
  const goalWidth = fieldWidth * 0.15;
  const goalDepth = Math.max(5, Math.min(10, fieldHeight * 0.025));

  ctx.save();
  ctx.strokeStyle = "rgba(229,255,236,.76)";
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.0035);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeRect(left, top, fieldWidth, fieldHeight);

  ctx.beginPath();
  ctx.moveTo(left, centerY);
  ctx.lineTo(width - margin, centerY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, centerY, Math.min(fieldWidth, fieldHeight) * 0.13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, centerY, Math.max(2, Math.min(fieldWidth, fieldHeight) * 0.008), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(235,255,239,.88)";
  ctx.fill();

  ctx.strokeRect(centerX - boxWidth / 2, top, boxWidth, boxHeight);
  ctx.strokeRect(centerX - boxWidth / 2, height - margin - boxHeight, boxWidth, boxHeight);
  ctx.strokeRect(centerX - boxWidth / 2, top, boxWidth, boxHeight * 0.56);
  ctx.strokeRect(centerX - boxWidth / 2, height - margin - boxHeight * 0.56, boxWidth, boxHeight * 0.56);
  ctx.strokeRect(centerX - goalWidth / 2, top - goalDepth, goalWidth, goalDepth);
  ctx.strokeRect(centerX - goalWidth / 2, height - margin, goalWidth, goalDepth);
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, frame: PitchFrame, width: number, height: number) {
  if (!frame.danger) return;
  const x = (frame.zone === "left" ? 0.25 : frame.zone === "right" ? 0.75 : 0.5) * width;
  const fromY = frame.attackSide === "home" ? height * 0.62 : height * 0.38;
  const toY = frame.attackSide === "home" ? height * 0.12 : height * 0.88;
  const bendX = frame.ball.x / 100 * width;
  const bendY = frame.ball.y / 100 * height;
  const gradient = ctx.createLinearGradient(x, fromY, bendX, toY);
  gradient.addColorStop(0, "rgba(245,255,238,0)");
  gradient.addColorStop(0.55, "rgba(245,255,238,.08)");
  gradient.addColorStop(1, "rgba(245,255,238,.35)");
  ctx.save();
  ctx.strokeStyle = gradient;
  ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.006);
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(x, fromY);
  ctx.quadraticCurveTo(bendX, bendY, bendX, toY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(245,255,238,.58)";
  ctx.beginPath();
  if (frame.attackSide === "home") {
    ctx.moveTo(bendX, toY - 3);
    ctx.lineTo(bendX - 5, toY + 7);
    ctx.lineTo(bendX + 5, toY + 7);
  } else {
    ctx.moveTo(bendX, toY + 3);
    ctx.lineTo(bendX - 5, toY - 7);
    ctx.lineTo(bendX + 5, toY - 7);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, token: PitchFrame["players"][number], kit: ClubKit, radius: number, now: number) {
  if ((token.alpha ?? 1) <= 0.01) return;
  const bob = Math.sin(now / 520 + token.shirtNumber * 0.9 + (token.side === "home" ? 0 : 1.6)) * 0.7;
  const x = token.point.x;
  const y = token.point.y + bob;
  const alpha = token.alpha ?? 1;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(0,0,0,.38)";
  ctx.beginPath();
  ctx.ellipse(x + 1, y + radius * 1.1, radius * 0.95, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  if (token.carrier) {
    const pulse = (Math.sin(now / 230) + 1) / 2;
    ctx.strokeStyle = `rgba(255,246,159,${0.6 + pulse * 0.3})`;
    ctx.lineWidth = Math.max(2, radius * 0.2);
    ctx.beginPath();
    ctx.arc(x, y, radius * (1.34 + pulse * 0.08), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = kit.primary;
  ctx.strokeStyle = token.side === "home" ? "rgba(247,255,249,.96)" : "rgba(13,23,20,.95)";
  ctx.lineWidth = Math.max(1.4, radius * 0.18);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius - 0.7, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = kit.secondary;
  ctx.globalAlpha = alpha * 0.92;
  if (token.side === "home") {
    ctx.fillRect(x - radius * 0.22, y - radius, radius * 0.44, radius * 2);
  } else {
    ctx.fillRect(x - radius, y - radius * 0.2, radius * 2, radius * 0.4);
  }
  ctx.restore();

  const fontSize = Math.max(7, Math.round(radius * 0.96));
  ctx.font = `900 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(2.1, radius * 0.22);
  ctx.strokeStyle = "rgba(5,11,8,.92)";
  ctx.strokeText(String(token.shirtNumber), x, y + 0.35);
  ctx.fillStyle = "#fff";
  ctx.fillText(String(token.shirtNumber), x, y + 0.35);
  ctx.restore();
}

function drawPitch(canvas: HTMLCanvasElement, frame: PitchFrame, kits: Kits, now: number) {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const pixelWidth = Math.round(rect.width * ratio);
  const pixelHeight = Math.round(rect.height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);

  const camera = frame.camera;
  ctx.save();
  ctx.translate(rect.width / 2, rect.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-(camera.x / 100) * rect.width, -(camera.y / 100) * rect.height);
  drawField(ctx, rect.width, rect.height);
  drawArrow(ctx, frame, rect.width, rect.height);

  const radius = clamp(Math.min(rect.width, rect.height) * 0.035, 8, 12.5);
  const ordered = [...frame.players].sort((left, right) => Number(left.carrier) - Number(right.carrier));
  for (const token of ordered) {
    const x = token.point.x / 100 * rect.width;
    const y = token.point.y / 100 * rect.height;
    drawPlayer(ctx, { ...token, point: { x, y } }, token.goalkeeper
      ? token.side === "home" ? kits.homeKeeper : kits.awayKeeper
      : token.side === "home" ? kits.home : kits.away, radius, now);
  }

  const ballX = frame.ball.x / 100 * rect.width;
  const ballY = frame.ball.y / 100 * rect.height;
  const ballRadius = Math.max(3.5, radius * 0.32);
  const ballPulse = (Math.sin(now / 180) + 1) / 2;
  ctx.fillStyle = `rgba(255,246,159,${0.12 + ballPulse * 0.12})`;
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius * 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.beginPath();
  ctx.ellipse(ballX + 1, ballY + ballRadius * 1.4, ballRadius * 1.05, ballRadius * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff6c6";
  ctx.strokeStyle = "#273b2d";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export default function LiveMatchPitch({ session, home, away, homePlayers, awayPlayers, running, speedMs, celebration }: Props) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const displayRef = useRef<PitchFrame | null>(null);
  const tweenRef = useRef<Tween | null>(null);
  const kits = useMemo<Kits>(() => ({
    home: kitForClub(home, "home"),
    away: kitForClub(away, "away"),
    homeKeeper: kitForClub(home, "home", true),
    awayKeeper: kitForClub(away, "away", true),
  }), [home, away]);
  const kitsRef = useRef(kits);
  useEffect(() => { kitsRef.current = kits; }, [kits]);

  const snapshot = useMemo(() => ({
    seed: session.seed,
    phase: session.phase,
    currentMinute: session.currentMinute,
    possessionHome: session.possessionHome,
    momentumHome: session.momentumHome,
    homeTactic: { attackFocus: session.homeTactic.attackFocus ?? "Equilibrado", width: session.homeTactic.width ?? "Normal" },
    awayTactic: { attackFocus: session.awayTactic.attackFocus ?? "Equilibrado", width: session.awayTactic.width ?? "Normal" },
    events: session.events,
  }), [session.seed, session.phase, session.currentMinute, session.possessionHome, session.momentumHome,
    session.homeTactic.attackFocus, session.homeTactic.width, session.awayTactic.attackFocus, session.awayTactic.width, session.events]);
  const frame = useMemo(() => buildPitchFrame(snapshot, home, away, homePlayers, awayPlayers, celebration),
    [snapshot, home, away, homePlayers, awayPlayers, celebration]);
  const isActive = running && session.phase !== "pre_match" && session.phase !== "halftime" && session.phase !== "fulltime";
  const motionActive = isActive && !reducedMotion;
  const activeRef = useRef(motionActive);
  useEffect(() => { activeRef.current = motionActive; }, [motionActive]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!frame) return;
    const existing = displayRef.current;
    if (!existing) {
      displayRef.current = frame;
      tweenRef.current = { from: frame, to: frame, startedAt: null, duration: 0 };
      return;
    }
    if (reducedMotion) {
      displayRef.current = frame;
      tweenRef.current = { from: frame, to: frame, startedAt: null, duration: 0 };
      return;
    }
    if (!activeRef.current) return;
    tweenRef.current = {
      from: existing,
      to: frame,
      startedAt: null,
      duration: clamp(speedMs * 1.35, 280, 1500),
    };
  }, [frame, speedMs, reducedMotion, motionActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let request = 0;
    let disposed = false;
    let previousDraw = 0;
    let frameBudget = 16;
    let slowDraws = 0;
    let quickDraws = 0;
    const render = (now: number) => {
      if (disposed) return;
      const tween = tweenRef.current;
      if (tween && tween.from !== tween.to) {
        if (tween.startedAt === null) tween.startedAt = now;
        const progress = clamp((now - tween.startedAt) / tween.duration, 0, 1);
        displayRef.current = interpolateFrame(tween.from, tween.to, progress);
        if (progress >= 1) {
          displayRef.current = tween.to;
          tweenRef.current = { from: tween.to, to: tween.to, startedAt: null, duration: 0 };
        }
      }
      if (now - previousDraw >= frameBudget || !previousDraw) {
        const drawStarted = performance.now();
        if (displayRef.current) drawPitch(canvas, displayRef.current, kitsRef.current, now);
        const drawCost = performance.now() - drawStarted;
        if (drawCost > 10) {
          slowDraws += 1;
          quickDraws = 0;
        } else if (drawCost < 6) {
          quickDraws += 1;
          slowDraws = 0;
        }
        if (slowDraws >= 6) frameBudget = 24;
        if (quickDraws >= 18) frameBudget = 16;
        previousDraw = now;
      }
      if (motionActive) request = window.requestAnimationFrame(render);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (displayRef.current) drawPitch(canvas, displayRef.current, kitsRef.current, performance.now());
    });
    resizeObserver.observe(canvas);
    if (motionActive) request = window.requestAnimationFrame(render);
    else if (displayRef.current) drawPitch(canvas, displayRef.current, kitsRef.current, performance.now());
    return () => {
      disposed = true;
      if (request) window.cancelAnimationFrame(request);
      resizeObserver.disconnect();
    };
  }, [motionActive]);

  const lastEvent = session.events.at(-1);
  const carrierName = frame?.carrier.player.name ?? "Bola em disputa";
  const possessionTeam = frame?.carrier.side === "home" ? home.shortName : away.shortName;
  const eventAuthor = lastEvent?.playerId ? frame?.players.find(token => token.player.id === lastEvent.playerId)?.player.name : undefined;
  const isCelebrating = Boolean(celebration);

  return <div className={styles.pitchSurface}>
    <canvas
      ref={canvasRef}
      className={styles.pitchCanvas}
      role="img"
      aria-label={`Campo 2D da partida. ${possessionTeam} com a bola, ${carrierName}. Minuto ${session.currentMinute}.`}
    />
    <div className={`${styles.pitchHud} ${isCelebrating ? styles.pitchHudGoal : ""}`} aria-live={isCelebrating ? "assertive" : "polite"}>
      {isCelebrating ? <><span>GOOOOL • {celebration?.minute}′</span><strong>{frame?.carrier.player.name ?? carrierName}</strong><small>{possessionTeam} • comemoração no campo</small></> : <><span>{frame?.danger ? "ATAQUE PERIGOSO" : "COM A BOLA"}</span><strong>{carrierName}</strong><small>{eventAuthor ? `${possessionTeam} • ${eventAuthor}` : `${possessionTeam} • minuto ${session.currentMinute}`}</small></>}
    </div>
    {frame?.danger && <div className={`${styles.attackChip} ${frame.attackSide === "home" ? styles.attackHome : styles.attackAway}`} aria-hidden="true">↟</div>}
  </div>;
}

