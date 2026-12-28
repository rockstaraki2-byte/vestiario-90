import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createLeague } from "@/game-engine/league";
import { advanceLiveMatchMinute, createLiveMatch, makeSubstitution, requiredUserSubstitutions, resumeSecondHalf, setTeamTalk, startLiveMatch } from "@/game-engine/live-match";
import { DEFAULT_TACTIC } from "@/game-engine/match";
import LiveMatchView, { goalBannerDurationMs } from "./live-match-view";

describe("tela de partida estilo Brasfoot", () => {
  it("renderiza o fim de uma partida completa sem qualquer campo 2D", () => {
    const league = createLeague("live-screen-no-field");
    const home = league.clubs[0];
    const away = league.clubs[1];
    const lineup = home.players.slice().sort((a, b) => b.overall - a.overall).slice(0, 11).map(player => player.id);
    let session = startLiveMatch(createLiveMatch(home, away, "live-screen-no-field-match", "home", lineup, DEFAULT_TACTIC), home);
    let forcedSubstitutionNames: string[] = [];

    while (session.phase !== "fulltime") {
      if (session.phase === "first_half" && session.currentMinute === 20 && session.homeBenchIds[0]) {
        const outgoingId = session.homeLineupIds[0];
        const incomingId = session.homeBenchIds[0];
        forcedSubstitutionNames = [home.players.find(player => player.id === incomingId)?.name ?? "", home.players.find(player => player.id === outgoingId)?.name ?? ""];
        session = makeSubstitution(session, "home", outgoingId, incomingId);
      }
      for (const injuredId of requiredUserSubstitutions(session)) {
        const incomingId = session.homeBenchIds[0];
        if (incomingId) session = makeSubstitution(session, "home", injuredId, incomingId);
      }
      if (session.phase === "halftime") {
        session = setTeamTalk(session, "Incentivar");
        session = resumeSecondHalf(session);
      } else {
        session = advanceLiveMatchMinute(session, home, away);
      }
    }

    const markup = renderToStaticMarkup(<LiveMatchView
      session={session}
      home={home}
      away={away}
      defaultSpeed="normal"
      assistantTeamTalks={false}
      showStaffAdvice={false}
      onChange={vi.fn()}
      onFinish={vi.fn()}
    />);

    expect(session.currentMinute).toBe(90);
    expect(session.substitutions.length).toBeGreaterThan(0);
    const shotEvents = session.events.filter(event => event.shot);
    expect(shotEvents.length).toBe(session.shotsHome + session.shotsAway);
    expect(shotEvents.every(event => typeof event.onTarget === "boolean")).toBe(true);
    const xgEvents = session.events.filter(event => event.xg !== undefined);
    expect(xgEvents.length).toBeGreaterThan(0);
    expect(xgEvents.every(event => !/xg/i.test(event.text))).toBe(true);
    expect(markup.match(/xG/g)).toHaveLength(1);
    const tackleMarkers = ["se antecipa e desarma", "ganha a dividida e recupera", "fecha o espaço e rouba a bola", "corta a jogada e fica com a posse", "chega primeiro no lance"];
    const tackleVariants = session.events.filter(event => event.type === "tackle").map(event => tackleMarkers.find(marker => event.text.includes(marker)));
    expect(tackleVariants.length).toBeGreaterThan(1);
    expect(tackleVariants.every(Boolean)).toBe(true);
    for (let index = 1; index < tackleVariants.length; index += 1) expect(tackleVariants[index]).not.toBe(tackleVariants[index - 1]);
    expect(markup).toContain("NARRAÇÃO");
    expect(markup).toContain("NO ALVO");
    expect(markup).toContain("VER PÓS-JOGO");
    expect(markup).toContain(`${forcedSubstitutionNames[0]} entra no lugar de ${forcedSubstitutionNames[1]}`);
    expect(markup).not.toContain("CAMPO 2D");
    expect(markup).not.toContain("Campo 2D da partida");
    expect(markup).not.toMatch(/<canvas(?:\s|>)/i);
  });

  it("encurta o banner de gol em muito rápido e mantém o xG só na estatística", () => {
    const league = createLeague("live-screen-goal-banner");
    const home = league.clubs[0];
    const away = league.clubs[1];
    const lineup = home.players.slice().sort((a, b) => b.overall - a.overall).slice(0, 11).map(player => player.id);
    const base = createLiveMatch(home, away, "live-screen-goal-banner-match", "home", lineup, DEFAULT_TACTIC);
    const session = {
      ...base,
      phase: "second_half_window" as const,
      currentMinute: 65,
      homeGoals: 1,
      events: [...base.events, { minute: 50, type: "goal" as const, team: "home" as const, playerId: home.players[0].id, xg: 0.19, shot: true, onTarget: true, text: "Gol de teste do Palmeiras." }],
    };
    const markup = renderToStaticMarkup(<LiveMatchView
      session={session}
      home={home}
      away={away}
      defaultSpeed="very_fast"
      assistantTeamTalks={false}
      showStaffAdvice={false}
      onChange={vi.fn()}
      onFinish={vi.fn()}
    />);

    expect(goalBannerDurationMs("very_fast")).toBeLessThan(goalBannerDurationMs("fast"));
    expect(markup).not.toContain("animation-duration:1400ms");
    expect(markup).toContain("Gol de teste do Palmeiras.");
    expect(markup).not.toContain("GOOOOL • 50′");

    const recentGoalMarkup = renderToStaticMarkup(<LiveMatchView
      session={{ ...session, currentMinute: 51 }}
      home={home}
      away={away}
      defaultSpeed="very_fast"
      assistantTeamTalks={false}
      showStaffAdvice={false}
      onChange={vi.fn()}
      onFinish={vi.fn()}
    />);
    expect(recentGoalMarkup).toContain("animation-duration:1400ms");
    expect(recentGoalMarkup).toContain("GOOOOL • 50′");
    expect(recentGoalMarkup).toContain("Gol de teste do Palmeiras.");
    expect(recentGoalMarkup).not.toContain("xG 0.19");
  });
});
