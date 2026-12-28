import { readFile } from "node:fs/promises";
import { writeSnapshotAtomically } from "./roster-sync-utils.mjs";

// The underlying fetch is all-or-nothing and has roster/player coverage guards.
// This wrapper only advances the date after that fetch completed successfully.
await import("./fetch-brazil-competitions-2026.mjs");

const path = "src/data/brazil-2026/expanded-rosters.ts";
const todaySaoPaulo = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  }).formatToParts(new Date());
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
};
const source = await readFile(path, "utf8");
if (!source.includes("export const BRAZIL_2026_EXPANDED_COMPETITIONS:")) {
  throw new Error("Brazil expanded refresh did not produce the expected export; existing snapshot preserved");
}
const next = source.replace(/("snapshot"\s*:\s*")\d{4}-\d{2}-\d{2}("\s*,\s*"source")/, `$1${todaySaoPaulo()}$2`);
if (next === source) throw new Error("Brazil expanded snapshot date field not found; existing snapshot preserved");
await writeSnapshotAtomically(path, next, {
  validate: (contents) => {
    if (!contents.includes("BRAZIL_2026_EXPANDED_COMPETITIONS:")) throw new Error("Brazil expanded output is incomplete");
    for (const id of ["BRA2", "BRA3", "CB20", "SPjr"]) {
      if (!contents.includes(`\"id\":\"${id}\"`)) throw new Error(`Brazil expanded output missing ${id}`);
    }
  },
});
console.log(`Brazil expanded snapshot stamped ${todaySaoPaulo()} after complete refresh`);
