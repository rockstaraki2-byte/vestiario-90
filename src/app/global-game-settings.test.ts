import { describe, expect, it } from "vitest";
import {
  DEFAULT_GLOBAL_GAME_SETTINGS,
  hydrateGlobalGameSettings,
} from "./global-game-settings";
import { responsibilitiesForManagementMode } from "../game-engine/game-preferences";

describe("global game settings", () => {
  it("keeps legacy settings readable and defaults them to Complete", () => {
    const settings = hydrateGlobalGameSettings({ general: { autoSave: false } });

    expect(settings.general.autoSave).toBe(false);
    expect(settings.managementMode).toBe("complete");
  });

  it("preserves the selected Direct mode without storing career responsibilities", () => {
    const settings = hydrateGlobalGameSettings({
      ...DEFAULT_GLOBAL_GAME_SETTINGS,
      managementMode: "direct",
    });

    expect(settings.managementMode).toBe("direct");
    expect("responsibilitiesBeforeDirect" in settings).toBe(false);
  });

  it("falls back to Complete for an unknown stored mode", () => {
    const settings = hydrateGlobalGameSettings({ managementMode: "unknown" });

    expect(settings.managementMode).toBe("complete");
  });

  it("delegates the intended routines in Direct and keeps match and market decisions manual", () => {
    const responsibilities = responsibilitiesForManagementMode("direct");

    expect(responsibilities.training).toBe("Adjunto");
    expect(responsibilities.pressConferences).toBe("Adjunto");
    expect(responsibilities.scouting).toBe("Diretor de futebol");
    expect(responsibilities.contractRenewals).toBe("Diretor de futebol");
    expect(responsibilities.matchSelection).toBe("Treinador");
    expect(responsibilities.transferTargets).toBe("Treinador");
    expect(responsibilities.outgoingTransfers).toBe("Treinador");
  });

  it("makes every responsibility manual in Complete", () => {
    const responsibilities = responsibilitiesForManagementMode("complete");

    expect(Object.values(responsibilities).every(owner => owner === "Treinador")).toBe(true);
  });
});
