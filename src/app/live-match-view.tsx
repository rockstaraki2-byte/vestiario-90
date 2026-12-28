"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, ClipboardList, Gauge, Lightbulb, Pause, Play, Radio, Repeat2, ShieldAlert, Users } from "lucide-react";
import type { LeagueClub, LeaguePlayer } from "@/game-engine/league";
import {
  advanceLiveMatchMinute,
  isLiveMatchRunning,
  makeSubstitution,
  requiredUserSubstitutions,
  resumeSecondHalf,
  setTeamTalk,
  startLiveMatch,
  updateLiveTactic,
  type LiveMatchState,
  type MatchSpeed,
  type TeamTalk,
} from "@/game-engine/live-match";
import {
  normalizeTactic,
  type AttackFocus,
  type BuildUp,
  type DefensiveLine,
  type Marking,
  type MatchEvent,
  type Mentality,
  type SetPiecePost,
  type TeamWidth,
} from "@/game-engine/match";
import { liveCompetitionLabel } from "@/game-engine/match-presentation";
import { positionAwareSubstitutionAdvice } from "@/game-engine/staff-analytics";
import liveStyles from "./live-match.module.css";
import { scoreAtMinute, type MatchdayParallelMatch } from "./matchday-context";
import { cloneTactic, loadTacticalPlans, scenarioForMatch, suggestedTacticalPlan, type SavedTacticPlan } from "./tactical-library";
import TeamBadge from "./team-badge";

const SPEED_MS: Record<MatchSpeed, number> = { slow: 1650, normal: 1050, fast: 420, very_fast: 150 };
const SPEED_LABEL: Record<MatchSpeed, string> = { slow: "LENTO", normal: "NORMAL", fast: "RÁPIDO", very_fast: "MUITO RÁPIDO" };
const GOAL_BANNER_MS: Record<MatchSpeed, number> = { slow: 7200, normal: 5500, fast: 2800, very_fast: 1400 };
const GOAL_BANNER_MAX_AGE_MINUTES = 3;
const POSITIONS = ["GOL", "LD", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA"];
type MatchdayNews = { id: string; source: string; headline: string; summary?: string };
type MatchdaySocial = { id: string; platform: string; tag: string; headline: string };
type FeedItem = { id: string; event: MatchEvent; label: string; text: string };

export function goalBannerDurationMs(speed: MatchSpeed) { return GOAL_BANNER_MS[speed]; }

export default function LiveMatchView({
  session, home, away, defaultSpeed, assistantTeamTalks, showStaffAdvice, parallelMatches = [], news = [], social = [], onChange, onFinish,
}: {
  session: LiveMatchState;
  home: LeagueClub;
  away: LeagueClub;
  defaultSpeed: MatchSpeed;
  assistantTeamTalks: boolean;
  showStaffAdvice: boolean;
  parallelMatches?: MatchdayParallelMatch[];
  news?: MatchdayNews[];
  social?: MatchdaySocial[];
  onChange: (next: LiveMatchState) => void;
  onFinish: (session: LiveMatchState) => void;
}) {
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<MatchSpeed>(defaultSpeed);
  const [outId, setOutId] = useState("");
  const [inId, setInId] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [gamePlans, setGamePlans] = useState<SavedTacticPlan[]>([]);
  const [expiredGoalKey, setExpiredGoalKey] = useState("");

  const userSide = session.userSide;
  const userClub = userSide === "home" ? home : away;
  const lineupIds = userSide === "home" ? session.homeLineupIds : session.awayLineupIds;
  const benchIds = userSide === "home" ? session.homeBenchIds : session.awayBenchIds;
  const raw = userSide === "home" ? session.homeTactic : session.awayTactic;
  const tactic = normalizeTactic(raw);
  const required = requiredUserSubstitutions(session);
  const substitutions = session.substitutions.filter(item => item.side === userSide);
  const byId = useMemo(() => new Map([...home.players, ...away.players].map(player => [player.id, player])), [home, away]);
  const rank = (id: string) => {
    const player = byId.get(id);
    const positionRank = POSITIONS.indexOf(player?.position ?? "");
    return (positionRank < 0 ? 99 : positionRank) * 100 - (player?.overall ?? 0);
  };
  const lineup = [...lineupIds].sort((a, b) => rank(a) - rank(b));
  const bench = [...benchIds].sort((a, b) => rank(a) - rank(b));
  const momentum = (userSide === "home" ? 1 : -1) * (session.momentumHome ?? 0);
  const latestGoalEvent = [...session.events].reverse().find(event => event.type === "goal");
  const latestGoalIndex = latestGoalEvent ? session.events.lastIndexOf(latestGoalEvent) : -1;
  const latestGoalKey = latestGoalEvent ? `${session.seed}:${latestGoalIndex}:${latestGoalEvent.minute}:${latestGoalEvent.text}` : "";
  const latestGoalAge = latestGoalEvent ? session.currentMinute - latestGoalEvent.minute : Number.POSITIVE_INFINITY;
  const latestGoal = latestGoalEvent && latestGoalAge <= GOAL_BANNER_MAX_AGE_MINUTES && latestGoalKey !== expiredGoalKey ? latestGoalEvent : undefined;
  const feedItems = useMemo(() => buildFeed(session.events, session.substitutions, byId), [session.events, session.substitutions, byId]);
  const phase = session.phase === "pre_match" ? "PRÉ-JOGO" : session.phase === "first_half" ? "1º TEMPO" : session.phase === "halftime" ? "INTERVALO" : session.phase === "second_half_window" ? "2º TEMPO" : "FIM DE JOGO";
  const goalsFor = userSide === "home" ? session.homeGoals : session.awayGoals;
  const goalsAgainst = userSide === "home" ? session.awayGoals : session.homeGoals;
  const shotsFor = userSide === "home" ? session.shotsHome : session.shotsAway;
  const shotsAgainst = userSide === "home" ? session.shotsAway : session.shotsHome;
  const onTargetHome = session.events.filter(event => event.team === "home" && event.shot && event.onTarget).length;
  const onTargetAway = session.events.filter(event => event.team === "away" && event.shot && event.onTarget).length;
  const redCards = session.events.filter(event => event.team === userSide && event.type === "red_card").length;
  const planContext = { minute: session.currentMinute, goalsFor, goalsAgainst, userRedCards: redCards };
  const currentScenario = scenarioForMatch(planContext);
  const staffGamePlan = suggestedTacticalPlan(gamePlans, planContext);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setGamePlans(loadTacticalPlans(userClub.id));
    });
    return () => { active = false; };
  }, [userClub.id]);

  useEffect(() => {
    if (!running || !isLiveMatchRunning(session) || required.length) return;
    const timer = window.setTimeout(() => {
      const next = advanceLiveMatchMinute(session, home, away);
      onChange(next);
      if (next.phase === "halftime" || next.phase === "fulltime" || requiredUserSubstitutions(next).length) setRunning(false);
    }, SPEED_MS[speed]);
    return () => window.clearTimeout(timer);
  }, [running, speed, session, home, away, onChange, required.length]);

  useEffect(() => {
    if (!latestGoalKey) return;
    const key = latestGoalKey;
    const timer = window.setTimeout(() => setExpiredGoalKey(key), goalBannerDurationMs(speed));
    return () => window.clearTimeout(timer);
  }, [latestGoalKey, speed]);

  useEffect(() => {
    if (!assistantTeamTalks || session.phase !== "halftime" || session.teamTalk) return;
    onChange(setTeamTalk(session, goalsFor < goalsAgainst ? "Cobrar" : goalsFor > goalsAgainst ? "Acalmar" : "Incentivar"));
  }, [assistantTeamTalks, session, onChange, goalsFor, goalsAgainst]);

  const change = (patch: Partial<typeof raw>) => onChange(updateLiveTactic(session, userSide, { ...raw, ...patch }));
  const applyGamePlan = (plan: SavedTacticPlan) => onChange(updateLiveTactic(session, userSide, cloneTactic(plan.tactic)));
  const setPiece = (patch: Partial<typeof tactic.setPieces>) => change({ setPieces: { ...tactic.setPieces, ...patch } });
  const start = () => { onChange(startLiveMatch(session, home)); setRunning(true); };
  const resume = () => { const next = resumeSecondHalf(session); onChange(next); if (next.phase === "second_half_window") setRunning(true); };
  const substitute = () => { if (!outId || !inId) return; onChange(makeSubstitution(session, userSide, outId, inId)); setOutId(""); setInId(""); };
  const finish = () => { if (finishing) return; setFinishing(true); onFinish(session); };

  const cardedIds = new Set(session.events.filter(event => event.team === userSide && (event.type === "card" || event.type === "red_card") && event.playerId).map(event => event.playerId!));
  const subCandidates = lineup.map(id => ({
    id,
    player: byId.get(id),
    state: session.playerStates[id],
    score: (100 - (session.playerStates[id]?.condition ?? 100)) * 1.4 + Math.max(0, 6.2 - (session.playerStates[id]?.rating ?? 6)) * 18 + (cardedIds.has(id) ? 18 : 0),
  })).filter(item => item.player).sort((a, b) => b.score - a.score);
  const positionalAdvice = positionAwareSubstitutionAdvice(userClub, lineupIds, benchIds, session.playerStates, cardedIds, session.currentMinute, goalsFor < goalsAgainst, momentum);
  const suggestedOut = positionalAdvice
    ? { id: positionalAdvice.outPlayerId, player: byId.get(positionalAdvice.outPlayerId), state: session.playerStates[positionalAdvice.outPlayerId], score: positionalAdvice.score }
    : subCandidates[0];
  const suggestedIn = positionalAdvice
    ? byId.get(positionalAdvice.inPlayerId)
    : bench.map(id => byId.get(id)).filter((player): player is NonNullable<typeof player> => Boolean(player)).sort((a, b) => b.overall - a.overall)[0];
  const canSuggestSub = substitutions.length < session.maxSubstitutions && session.currentMinute >= 50 && suggestedOut && suggestedIn && (suggestedOut.score >= 12 || momentum < -25 || goalsFor < goalsAgainst);
  const subReason = positionalAdvice
    ? `${positionalAdvice.reason} • ${positionalAdvice.fitLabel}`
    : suggestedOut
      ? cardedIds.has(suggestedOut.id) ? "está pendurado e corre risco" : (suggestedOut.state?.condition ?? 100) < 68 ? `caiu para ${Math.round(suggestedOut.state?.condition ?? 100)}% de condição` : (suggestedOut.state?.rating ?? 6) < 5.9 ? `está com nota ${(suggestedOut.state?.rating ?? 6).toFixed(1)}` : goalsFor < goalsAgainst ? "pode dar mais energia enquanto buscamos o resultado" : momentum < -25 ? "pode ajudar a recuperar o controle" : "é a troca de maior impacto agora"
      : "";

  return <div className={liveStyles.layout}>
    {session.phase === "pre_match" && <MatchdayBrief home={home} away={away} parallelMatches={parallelMatches} news={news} social={social} />}

    <section className={liveStyles.scoreboard} aria-label="Placar da partida">
      <div className={liveStyles.matchMeta}><span>{liveCompetitionLabel(session.seed)}</span><b>{phase}</b></div>
      <div className={liveStyles.scoreLine}>
        <div className={liveStyles.team}><TeamBadge name={home.name} src={home.imageUrl} transfermarktId={home.transfermarktId} color={home.color} size={42} /><b>{home.name}</b><small>{home.shortName}</small></div>
        <strong>{session.homeGoals}<i>–</i>{session.awayGoals}</strong>
        <div className={liveStyles.team}><TeamBadge name={away.name} src={away.imageUrl} transfermarktId={away.transfermarktId} color={away.color} size={42} /><b>{away.name}</b><small>{away.shortName}</small></div>
      </div>
      <div className={liveStyles.clock} aria-live="polite">{session.phase === "halftime" ? "INT" : session.phase === "fulltime" ? "90′" : `${session.currentMinute}′`}</div>
      <div className={liveStyles.matchStats} aria-label="Estatísticas ao vivo">
        <Stat label="POSSE" home={session.possessionHome} away={100 - session.possessionHome} suffix="%" />
        <Stat label="CHUTES" home={session.shotsHome} away={session.shotsAway} />
        <Stat label="NO ALVO" home={onTargetHome} away={onTargetAway} />
        <Stat label="xG" home={session.xgHome.toFixed(2)} away={session.xgAway.toFixed(2)} />
        <Stat label="ESCANTEIOS" home={session.cornersHome ?? 0} away={session.cornersAway ?? 0} />
        <Stat label="FALTAS" home={session.freeKicksHome ?? 0} away={session.freeKicksAway ?? 0} />
      </div>
      <div className={liveStyles.transport}>
        {session.phase === "pre_match" ? <button className={liveStyles.primary} onClick={start}><Play size={15} fill="currentColor" /> APITAR</button>
          : session.phase === "fulltime" ? <button className={liveStyles.primary} disabled={finishing} onClick={finish}>{finishing ? "PROCESSANDO…" : "VER PÓS-JOGO"} <ChevronRight size={16} /></button>
            : session.phase !== "halftime" ? <button className={liveStyles.playPause} disabled={required.length > 0} onClick={() => setRunning(value => !value)}>{running ? <><Pause size={15} /> PAUSAR</> : <><Play size={15} fill="currentColor" /> CONTINUAR</>}</button> : null}
        {session.phase !== "pre_match" && session.phase !== "fulltime" && <div className={liveStyles.speed}><Gauge size={15} aria-hidden="true" />{(Object.keys(SPEED_LABEL) as MatchSpeed[]).map(value => <button key={value} aria-pressed={speed === value} className={speed === value ? liveStyles.speedActive : ""} onClick={() => setSpeed(value)}>{SPEED_LABEL[value]}</button>)}</div>}
      </div>
    </section>

    {latestGoal && <section key={latestGoalKey} className={liveStyles.goalBanner} style={{ animationDuration: `${goalBannerDurationMs(speed)}ms` }} role="status" aria-live="assertive">
      <span className={liveStyles.goalBall}>⚽</span>
      <div><b>GOOOOL • {latestGoal.minute}′</b><strong>{latestGoal.text}</strong><small>{home.shortName} {session.homeGoals} × {session.awayGoals} {away.shortName}</small></div>
    </section>}

    <div className={liveStyles.matchWorkspace}>
      <main className={liveStyles.matchPrimary}>
        <section className={liveStyles.narrationPanel} aria-label="Narração minuto a minuto">
          <header><div><Radio size={16} /><b>NARRAÇÃO</b></div><small>{feedItems.length} lances</small></header>
          <div className={liveStyles.momentum} aria-label={`Momentum: ${momentum > 25 ? `${userClub.shortName} domina` : momentum < -25 ? "adversário domina" : "equilibrado"}`}>
            <span>EMBALO</span><div><i /><em style={{ left: momentum >= 0 ? "50%" : `${50 + momentum / 2}%`, width: `${Math.abs(momentum) / 2}%` }} /></div>
            <b>{momentum > 25 ? userClub.shortName : momentum < -25 ? "ADVERSÁRIO" : "EQUILIBRADO"}</b>
          </div>
          <div className={liveStyles.narrationList} aria-live="polite">
            {feedItems.slice().reverse().map(item => <article key={item.id} className={liveStyles[`event_${item.label}`]}>
              <time>{item.event.minute}′</time><span className={liveStyles.eventMark} aria-hidden="true">{eventMark(item.label)}</span>
              <p><b>{item.text}</b></p>
            </article>)}
          </div>
        </section>
        {session.phase !== "pre_match" && parallelMatches.length > 0 && <OtherScores matches={parallelMatches} minute={session.phase === "fulltime" ? 90 : session.currentMinute} />}
      </main>

      <aside className={liveStyles.matchSecondary} aria-label="Controles da partida">
        {session.phase !== "pre_match" && session.phase !== "fulltime" && <section className={liveStyles.quickOrders}>
          <header><b>ORDENS RÁPIDAS</b><small>Aplicadas na hora</small></header>
          <div><button onClick={() => change({ pressing: Math.min(90, tactic.pressing + 12), defensiveLine: "Alta" })}>Pressão alta</button>
            <button onClick={() => change({ tempo: Math.min(90, tactic.tempo + 12) })}>Acelerar</button>
            <button onClick={() => change({ mentality: "Ofensiva", width: "Ampla" })}>Buscar o gol</button>
            <button onClick={() => change({ mentality: "Defensiva", defensiveLine: "Baixa", tempo: Math.max(35, tactic.tempo - 10) })}>Fechar espaços</button></div>
        </section>}

        {required.length > 0 && <div className={liveStyles.injuryStop} role="alert"><ShieldAlert /><div><b>TROCA OBRIGATÓRIA</b><span>{required.map(id => byId.get(id)?.name).filter(Boolean).join(", ")}</span></div></div>}

        {session.phase === "halftime" && <section className={liveStyles.halftime}><div><Users /><h3>Conversa de intervalo</h3><p>A mensagem altera o momentum do segundo tempo.</p></div>
          <div className={liveStyles.talks}>{(["Cobrar", "Incentivar", "Acalmar"] as TeamTalk[]).map(value => <button key={value} disabled={assistantTeamTalks} aria-pressed={session.teamTalk === value} className={session.teamTalk === value ? liveStyles.active : ""} onClick={() => onChange(setTeamTalk(session, value))}>{value}</button>)}</div>
          <button className={liveStyles.primary} onClick={resume}>INICIAR 2º TEMPO</button>
        </section>}

        {showStaffAdvice && session.phase !== "pre_match" && session.phase !== "fulltime" && <section className={liveStyles.staffPanel}>
          <details><summary><Lightbulb size={15} /><b>COMISSÃO</b><span>Relatório e sugestão</span></summary>
            {staffGamePlan && <div className={liveStyles.planAdvice}><span>PLANO • {currentScenario.toUpperCase()}</span><b>{staffGamePlan.name}</b><button onClick={() => applyGamePlan(staffGamePlan)}>APLICAR PLANO</button></div>}
            <p>{session.currentMinute >= 65 && goalsFor < goalsAgainst ? "Buscar o resultado com linha alta e construção direta." : session.currentMinute >= 70 && goalsFor > goalsAgainst ? "Controlar a vantagem com linha baixa e posse curta." : shotsFor + 3 < shotsAgainst ? "Estamos cedendo mais finalizações; ajuste marcação e pressão." : momentum < -35 ? "O adversário ganhou terreno; acelere e mude o corredor." : "Manter o plano atual."}</p>
            {canSuggestSub && suggestedOut && suggestedIn && <div className={liveStyles.subAdvice}><span>Sugestão: {suggestedOut.player?.name} sai; {suggestedIn.name} entra. {subReason}.</span><button onClick={() => { setOutId(suggestedOut.id); setInId(suggestedIn.id); }}>PREPARAR TROCA</button></div>}
          </details>
        </section>}

        {session.phase !== "pre_match" && <section className={liveStyles.substitutionPanel}>
          <header><div><Repeat2 size={16} /><b>SUBSTITUIÇÕES</b></div><span>{substitutions.length}/{session.maxSubstitutions}</span></header>
          <div className={liveStyles.subRow}>
            <label>SAI<select value={outId} onChange={event => setOutId(event.target.value)}><option value="">Selecione</option>{lineup.map(id => { const player = byId.get(id); const state = session.playerStates[id]; return <option key={id} value={id}>{player?.position} • {player?.name} • Nota {state?.rating.toFixed(1) ?? "6.0"}</option>; })}</select></label>
            <label>ENTRA<select value={inId} onChange={event => setInId(event.target.value)}><option value="">Selecione</option>{bench.map(id => { const player = byId.get(id); return <option key={id} value={id}>{player?.position} • {player?.name} • OVR {player?.overall ?? "—"}</option>; })}</select></label>
            <button disabled={!outId || !inId || substitutions.length >= session.maxSubstitutions} onClick={substitute}>TROCAR</button>
          </div>
          {substitutions.length > 0 && <div className={liveStyles.subHistory}>{substitutions.slice().reverse().slice(0, 3).map((sub, index) => <span key={`${sub.minute}-${sub.outPlayerId}-${index}`}>{sub.minute}′ • {byId.get(sub.inPlayerId)?.name} por {byId.get(sub.outPlayerId)?.name}</span>)}</div>}
        </section>}

        {session.phase !== "pre_match" && session.phase !== "fulltime" && <section className={liveStyles.instructions}>
          <header><ShieldAlert size={15} /><b>INSTRUÇÕES</b></header>
          <div className={liveStyles.coreInstructions}><Select label="Mentalidade" value={tactic.mentality} options={["Defensiva", "Equilibrada", "Ofensiva"] as Mentality[]} onChange={value => change({ mentality: value as Mentality })} />
            <Range label="Pressão" value={tactic.pressing} onChange={value => change({ pressing: value })} /><Range label="Ritmo" value={tactic.tempo} onChange={value => change({ tempo: value })} /></div>
          <details><summary>Mais instruções e bolas paradas</summary><div className={liveStyles.advancedInstructions}>
            <Select label="Ataque" value={tactic.attackFocus} options={["Equilibrado", "Pelos lados", "Por dentro", "Esquerda", "Direita"] as AttackFocus[]} onChange={value => change({ attackFocus: value as AttackFocus })} />
            <Select label="Linha defensiva" value={tactic.defensiveLine} options={["Baixa", "Média", "Alta"] as DefensiveLine[]} onChange={value => change({ defensiveLine: value as DefensiveLine })} />
            <Select label="Amplitude" value={tactic.width} options={["Estreita", "Normal", "Ampla"] as TeamWidth[]} onChange={value => change({ width: value as TeamWidth })} />
            <Select label="Construção" value={tactic.buildUp} options={["Curta", "Mista", "Direta"] as BuildUp[]} onChange={value => change({ buildUp: value as BuildUp })} />
            <Select label="Marcação" value={tactic.marking} options={["Zona", "Individual", "Mista"] as Marking[]} onChange={value => change({ marking: value as Marking })} />
            <Select label="Escanteio" value={tactic.setPieces.cornerAttack} options={["Primeiro pau", "Segundo pau", "Centro"] as SetPiecePost[]} onChange={value => setPiece({ cornerAttack: value as SetPiecePost })} />
            <Select label="Defesa de escanteio" value={tactic.setPieces.cornerDefense} options={["Zona", "Individual", "Mista"]} onChange={value => setPiece({ cornerDefense: value as "Zona" | "Individual" | "Mista" })} />
            {(["cornerTakerId", "freeKickTakerId", "penaltyTakerId", "targetPlayerId"] as const).map((key, index) => <PlayerSelect key={key} label={["Cobrador de escanteio", "Cobrador de falta", "Batedor de pênalti", "Alvo"] [index]} value={tactic.setPieces[key] ?? ""} ids={lineup} byId={byId} onChange={value => setPiece({ [key]: value || undefined })} />)}
          </div></details>
        </section>}

        {gamePlans.length > 0 && session.phase !== "fulltime" && <section className={liveStyles.gamePlans}>
          <details><summary><ClipboardList size={15} /><b>PLANOS DE JOGO</b><span>{currentScenario}</span></summary>
            <div>{gamePlans.map(plan => <button key={plan.id} className={plan.scenario === currentScenario ? liveStyles.planMatch : ""} onClick={() => applyGamePlan(plan)}><b>{plan.name}</b><small>{plan.scenario} • {plan.tactic.formation} • {plan.tactic.mentality}</small></button>)}</div>
          </details>
        </section>}
      </aside>
    </div>
  </div>;
}

function buildFeed(events: MatchEvent[], substitutions: LiveMatchState["substitutions"], byId: Map<string, LeaguePlayer>): FeedItem[] {
  const used = new Set<number>();
  return events.map((event, index) => {
    const isSub = event.type === "tactical" && event.text.startsWith("Substituição:");
    let text = event.text;
    if (isSub && (event.team === "home" || event.team === "away")) {
      const subIndex = substitutions.findIndex((sub, i) => !used.has(i) && sub.minute === event.minute && sub.side === event.team);
      const sub = substitutions[subIndex];
      if (sub) {
        used.add(subIndex);
        text = `${byId.get(sub.inPlayerId)?.name ?? "Jogador"} entra no lugar de ${byId.get(sub.outPlayerId)?.name ?? "companheiro"}.`;
      }
    }
    const label = isSub ? "substitution" : event.type;
    return { id: `${event.minute}-${event.type}-${event.team}-${index}`, event, label, text };
  });
}

function eventMark(label: string) {
  if (label === "goal") return "⚽";
  if (label === "chance") return "◉";
  if (label === "card") return "🟨";
  if (label === "red_card") return "🟥";
  if (label === "injury") return "✚";
  if (label === "substitution") return "↔";
  if (label === "halftime") return "Ⅱ";
  if (label === "fulltime") return "■";
  return "•";
}

function Stat({ label, home, away, suffix = "" }: { label: string; home: string | number; away: string | number; suffix?: string }) {
  return <span><small>{label}</small><b>{home}{suffix} <i>–</i> {away}{suffix}</b></span>;
}

function OtherScores({ matches, minute }: { matches: MatchdayParallelMatch[]; minute: number }) {
  return <section className={liveStyles.otherScores}><header><div><Radio size={14} /><b>OUTROS JOGOS</b></div><small>{minute >= 90 ? "FINAIS" : `${minute}′`}</small></header>
    <div>{matches.map(match => { const score = scoreAtMinute(match.result, minute); return <article key={match.id}><span>{match.homeShort}</span><strong>{score.home}–{score.away}</strong><span>{match.awayShort}</span></article>; })}</div>
  </section>;
}

function MatchdayBrief({ home, away, parallelMatches, news, social }: { home: LeagueClub; away: LeagueClub; parallelMatches: MatchdayParallelMatch[]; news: MatchdayNews[]; social: MatchdaySocial[] }) {
  return <section className={liveStyles.matchdayBrief}><header><div><span>DIA DE JOGO</span><h2>{home.shortName} × {away.shortName}</h2></div><small>Contexto da rodada antes do apito</small></header>
    <div className={liveStyles.briefGrid}><div className={liveStyles.roundBoard}><b>JOGOS DA RODADA</b><article className={liveStyles.ourFixture}><span>{home.shortName}</span><strong>VS</strong><span>{away.shortName}</span></article>{parallelMatches.map(match => <article key={match.id}><span>{match.homeShort}</span><strong>×</strong><span>{match.awayShort}</span></article>)}</div>
      <div className={liveStyles.preNews}><b>PRÉ-JOGO & NOTÍCIAS</b>{news.slice(0, 3).map(item => <article key={item.id}><span>{item.source}</span><strong>{item.headline}</strong></article>)}{!news.length && <small>Nenhuma manchete relevante antes desta partida.</small>}</div>
      <div className={liveStyles.preSocial}><b>REDES SOCIAIS</b>{social.slice(0, 3).map(item => <article key={item.id}><span>{item.platform} • {item.tag}</span><strong>{item.headline}</strong></article>)}{!social.length && <small>A conversa nas redes ainda está tranquila.</small>}</div>
    </div>
  </section>;
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (value: string) => void }) {
  return <label>{label}<select value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select></label>;
}

function Range({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label>{label} <b>{value}</b><input type="range" min="20" max="90" value={value} onChange={event => onChange(Number(event.target.value))} /></label>;
}

function PlayerSelect({ label, value, ids, byId, onChange }: { label: string; value: string; ids: string[]; byId: Map<string, LeaguePlayer>; onChange: (value: string) => void }) {
  return <label>{label}<select value={value} onChange={event => onChange(event.target.value)}><option value="">Automático</option>{ids.map(id => <option key={id} value={id}>{byId.get(id)?.position} • {byId.get(id)?.name}</option>)}</select></label>;
}
