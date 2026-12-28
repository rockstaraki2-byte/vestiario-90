import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGamePreferences, DEFAULT_GAME_PREFERENCES, GLOBAL_GAME_SETTINGS_STORAGE_KEY, hydrateGamePreferences } from "./game-preferences";

describe("game preferences management mode", () => {
  let values: Map<string, string>;
  let storage: Storage;

  beforeEach(() => {
    values = new Map();
    storage = {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, String(value)); },
      removeItem: key => { values.delete(key); },
      clear: () => { values.clear(); },
      key: index => [...values.keys()][index] ?? null,
      get length() { return values.size; },
    } as Storage;
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults legacy settings without a mode to Complete", () => {
    storage.setItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY, JSON.stringify({ general: { autoSave: false } }));

    const created = createGamePreferences();
    const hydrated = hydrateGamePreferences({ responsibilities: { ...DEFAULT_GAME_PREFERENCES.responsibilities, training: "Adjunto" } });

    expect(created.responsibilities.training).toBe("Treinador");
    expect(hydrated.responsibilities.training).toBe("Treinador");
    expect(created.general.autoSave).toBe(false);
  });

  it("applies Direct mode to new and loaded saves", () => {
    storage.setItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY, JSON.stringify({ managementMode: "direct" }));

    const created = createGamePreferences();
    const hydrated = hydrateGamePreferences({ responsibilities: { ...DEFAULT_GAME_PREFERENCES.responsibilities, training: "Treinador", matchSelection: "Adjunto" } });

    for (const preferences of [created, hydrated]) {
      expect(preferences.responsibilities.training).toBe("Adjunto");
      expect(preferences.responsibilities.scouting).toBe("Diretor de futebol");
      expect(preferences.responsibilities.matchSelection).toBe("Treinador");
      expect(preferences.responsibilities.transferTargets).toBe("Treinador");
      expect(preferences.responsibilities.outgoingTransfers).toBe("Treinador");
    }
    expect(Object.keys(hydrated)).not.toContain("managementMode");
  });

  it("applies Complete mode as manual responsibilities to a loaded save", () => {
    storage.setItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY, JSON.stringify({ managementMode: "complete" }));

    const hydrated = hydrateGamePreferences({ responsibilities: { ...DEFAULT_GAME_PREFERENCES.responsibilities, training: "Adjunto", scouting: "Diretor de futebol" } });

    expect(Object.values(hydrated.responsibilities).every(owner => owner === "Treinador")).toBe(true);
  });
});
