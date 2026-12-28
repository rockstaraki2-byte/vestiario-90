import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createLeague } from "@/game-engine/league";
import { advanceLiveMatchMinute, createLiveMatch, makeSubstitution, requiredUserSubstitutions, resumeSecondHalf, setTeamTalk, startLiveMatch } from "@/game-engine/live-match";
import { DEFAULT_TACTIC } from "@/game-engine/match";
import LiveMatchView from "./live-match-view";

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
    expect(markup).toContain("NARRAÇÃO");
    expect(markup).toContain("NO ALVO");
    expect(markup).toContain("VER PÓS-JOGO");
    expect(markup).toContain(`${forcedSubstitutionNames[0]} entra no lugar de ${forcedSubstitutionNames[1]}`);
    expect(markup).not.toContain("CAMPO 2D");
    expect(markup).not.toContain("Campo 2D da partida");
    expect(markup).not.toMatch(/<canvas(?:\s|>)/i);
  });
});
