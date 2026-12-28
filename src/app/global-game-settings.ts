import {
  DEFAULT_GAME_PREFERENCES,
  GLOBAL_GAME_SETTINGS_STORAGE_KEY,
  normalizeManagementMode,
  responsibilitiesForManagementMode,
  type GamePreferences,
  type ManagementMode,
} from "../game-engine/game-preferences";

export type GlobalGameSettings = {
  general: GamePreferences["general"];
  managementMode: ManagementMode;
};

type PartialGlobalGameSettings = {
  general?: Partial<GamePreferences["general"]>;
  managementMode?: unknown;
};

export const DEFAULT_GLOBAL_GAME_SETTINGS: GlobalGameSettings = {
  general: { ...DEFAULT_GAME_PREFERENCES.general },
  managementMode: "complete",
};

export function hydrateGlobalGameSettings(value?: PartialGlobalGameSettings): GlobalGameSettings {
  return {
    general: {
      ...DEFAULT_GLOBAL_GAME_SETTINGS.general,
      ...(value?.general ?? {}),
    },
    managementMode: normalizeManagementMode(value?.managementMode),
  };
}

export function loadGlobalGameSettings(): GlobalGameSettings {
  if (typeof window === "undefined") return hydrateGlobalGameSettings();
  try {
    return hydrateGlobalGameSettings(
      JSON.parse(localStorage.getItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY) ?? "{}") as PartialGlobalGameSettings,
    );
  } catch {
    return hydrateGlobalGameSettings();
  }
}

export function saveGlobalGameSettings(settings: GlobalGameSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY, JSON.stringify(hydrateGlobalGameSettings(settings)));
}

export function applyGlobalGeneralSettings(
  preferences: GamePreferences,
  settings: GlobalGameSettings,
): GamePreferences {
  return {
    ...preferences,
    responsibilities: responsibilitiesForManagementMode(settings.managementMode),
    match: { ...preferences.match },
    general: { ...preferences.general, ...settings.general },
  };
}
