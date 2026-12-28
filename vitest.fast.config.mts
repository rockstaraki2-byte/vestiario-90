import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  test: {
    include: [
      "scripts/roster-sync-utils.test.ts",
      "src/app/global-game-settings.test.ts",
      "src/app/live-match-view.test.tsx",
      "src/app/team-badge.test.tsx",
      "src/app/api/team-badge/route.test.ts",
      "src/app/news-editorial.test.ts",
      "src/app/competition-view-model.test.ts",
      "src/game-engine/calendar-world-sync.test.ts",
      "src/game-engine/club-badge-hydration.test.ts",
      "src/game-engine/continue-flow.test.ts",
      "src/game-engine/cup-opponent.test.ts",
      "src/game-engine/game-preferences.test.ts",
      "src/game-engine/international-offer-window.test.ts",
      "src/game-engine/live-match.test.ts",
      "src/game-engine/live-match-performance.test.ts",
      "src/game-engine/market-realism.test.ts",
      "src/game-engine/match.test.ts",
      "src/game-engine/rng.test.ts",
      "src/game-engine/squad-selection.test.ts",
      "src/game-engine/state-world-competitions.test.ts",
      "src/game-engine/tactics-layout.test.ts",
      "src/game-engine/world-leagues-realism.test.ts",
    ],
  },
});
