import { readFile } from "node:fs/promises";
import { assertRefreshCount, writeSnapshotAtomically } from "./roster-sync-utils.mjs";

const BASE = "https://tmapi-alpha.transfermarkt.technology";
const FILE = "src/data/world-2026/added-leagues.generated.ts";
const SPECS = [
  ["POR1", "PO1", "Liga Portugal", "Portugal", 18], ["POR2", "PO2", "Liga Portugal 2", "Portugal", 18],
  ["GER1", "L1", "Bundesliga", "Alemanha", 18], ["GER2", "L2", "2. Bundesliga", "Alemanha", 18],
  ["ITA1", "IT1", "Serie A", "Itália", 20], ["ITA2", "IT2", "Serie B", "Itália", 20],
  ["USA1", "MLS1", "Major League Soccer", "Estados Unidos", 30], ["RUS1", "RU1", "Russian Premier League", "Rússia", 16],
  ["KSA1", "SA1", "Saudi Pro League", "Arábia Saudita", 18],
];
const headers = { Accept: "application/json", "Accept-Language": "pt-BR", "User-Agent": "Mozilla/5.0 (Vestiario90 sync)" };
const pos = { GOL:"GOL", ZAG:"ZAG", LD:"LD", LE:"LE", VOL:"VOL", MC:"MC", MEI:"MEI", PD:"PD", PE:"PE", CA:"ATA", SA:"ATA", MD:"PD" };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(path, attempt = 1) {
  try {
    const response = await fetch(`${BASE}/${path}`, { headers });
    const text = await response.text();
    if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 100)}`);
    return JSON.parse(text);
  } catch (error) {
    if (attempt >= 4) throw error;
    await sleep(400 * attempt);
    return api(path, attempt + 1);
  }
}
const uniq = (values) => [...new Set(values.map(String).filter(Boolean))];
function tableIds(data) { return uniq((data?.data?.tables ?? []).flatMap((item) => item?.clubs ?? []).map((item) => item?.clubId ?? item?.id)); }
function listIds(data) {
  const rows = Array.isArray(data?.data) ? data.data : (data?.data?.clubs ?? data?.clubs ?? []);
  return uniq((rows ?? []).map((item) => item?.clubId ?? item?.id ?? item?.club?.id));
}
async function competitionIds(code) {
  try { const ids = tableIds(await api(`competition/${code}/table`)); if (ids.length) return ids; }
  catch (error) { console.warn("table fallback", code, String(error)); }
  const ids = listIds(await api(`competition/${code}/clubs`));
  if (!ids.length) throw new Error(`${code}: no clubs from table/clubs`);
  return ids;
}
async function mapLimit(items, limit, fn) {
  const output = new Array(items.length); let cursor = 0;
  async function worker() { while (cursor < items.length) { const index = cursor++; output[index] = await fn(items[index], index); } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return output;
}
async function resolveClub(clubId) {
  const squad = await api(`club/${clubId}/squad`);
  const playerIds = uniq((squad?.data?.squad ?? []).map((item) => item?.playerId));
  const players = [];
  for (let index = 0; index < playerIds.length; index += 40) {
    const query = playerIds.slice(index, index + 40).map((id) => `ids[]=${id}`).join("&");
    const response = await api(`players?${query}`);
    for (const player of response?.data ?? []) {
      const age = player?.lifeDates?.age;
      if (typeof age !== "number") continue;
      players.push({
        transfermarktId: String(player.id), name: String(player.name ?? "").trim(),
        position: pos[player?.attributes?.position?.shortName] ?? "MC", age,
        marketValueEur: typeof player?.marketValueDetails?.current?.value === "number" ? player.marketValueDetails.current.value : null,
      });
    }
  }
  const clubResponse = await api(`clubs?ids[]=${clubId}`), club = clubResponse?.data?.[0];
  return {
    sourceId: 0, transfermarktId: Number(clubId), name: String(club?.name ?? clubId),
    shortName: String(club?.name ?? clubId).slice(0, 14).toUpperCase(),
    imageUrl: `https://tmssl.akamaized.net/images/wappen/head/${clubId}.png`,
    marketValueEur: players.reduce((sum, player) => sum + (player.marketValueEur ?? 0), 0), players,
  };
}
async function build(spec) {
  const [id, tm, name, country, expected] = spec;
  const clubIds = await competitionIds(tm);
  if (clubIds.length < Math.max(12, expected - 3)) throw new Error(`${id}: only ${clubIds.length} clubs`);
  const clubs = (await mapLimit(clubIds, 4, async (clubId) => {
    try { return await resolveClub(clubId); }
    catch (error) { console.warn("club skip", id, clubId, String(error)); return null; }
  })).filter(Boolean);
  const playerCount = clubs.reduce((sum, club) => sum + club.players.length, 0);
  if (clubs.length < Math.max(12, expected - 3) || playerCount < clubs.length * 15) {
    throw new Error(`${id}: insufficient coverage ${clubs.length} clubs / ${playerCount} players`);
  }
  const partial = clubs.filter((club) => club.players.length < 12);
  if (partial.length) throw new Error(`${id}: ${partial.length} club roster(s) below 12 players`);
  return { id, name, shortName: name, country, season: 2026, startDate: "2026-08-01", roundCadenceDays: 7, doubleRoundRobin: true, benchSize: 12, maxSubstitutions: 5, clubs };
}
function previousCompetitions(source) {
  const marker = "export const ADDED_2026_COMPETITIONS:AddedCompetitionRoster[]=";
  const start = source.indexOf(marker); if (start < 0) return [];
  const jsonStart = start + marker.length, end = source.indexOf(";", jsonStart); if (end < 0) return [];
  try { return JSON.parse(source.slice(jsonStart, end)); } catch { return []; }
}
let previous = [];
try { previous = previousCompetitions(await readFile(FILE, "utf8")); } catch {}
const previousById = new Map(previous.map((item) => [item.id, item]));
const built = [], errors = [];
let refreshed = 0, preserved = 0;
for (const spec of SPECS) {
  const [id, , , , expected] = spec;
  try {
    const next = await build(spec), old = previousById.get(id);
    const minimum = old ? Math.max(Math.max(12, expected - 3), Math.ceil(old.clubs.length * 0.75)) : Math.max(12, expected - 3);
    if (next.clubs.length < minimum) throw new Error(`${id}: partial club coverage ${next.clubs.length}/${old?.clubs.length ?? "no previous"}; minimum ${minimum}`);
    built.push(next); refreshed += 1;
    console.log("OK", id, next.clubs.length, next.clubs.reduce((sum, club) => sum + club.players.length, 0));
  } catch (error) {
    const old = previousById.get(id);
    errors.push({ id, error: String(error), preserved: Boolean(old) });
    if (old) { built.push(old); preserved += 1; console.warn("PRESERVE", id, String(error)); }
    else console.error("SKIP", id, String(error));
  }
}
assertRefreshCount(refreshed, `Added leagues sync (${preserved} preserved)`);
const order = new Map(SPECS.map((spec, index) => [spec[0], index]));
built.sort((left, right) => (order.get(left.id) ?? 999) - (order.get(right.id) ?? 999));
const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
const snapshot = `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
const types = 'import type { EuropeClubRoster } from "../europe-2026/top-leagues";\nexport type AddedCompetitionId=' + SPECS.map((spec) => JSON.stringify(spec[0])).join("|") + ';\nexport type AddedCompetitionRoster={id:AddedCompetitionId;name:string;shortName:string;country:string;season:2026;startDate:string;roundCadenceDays:number;doubleRoundRobin:true;benchSize:number;maxSubstitutions:number;clubs:EuropeClubRoster[]};\n';
const output = types + `export const ADDED_2026_META=${JSON.stringify({ snapshot, requested: SPECS.length, imported: built.length, refreshed, preserved, clubs: built.reduce((sum, item) => sum + item.clubs.length, 0), players: built.reduce((sum, item) => sum + item.clubs.reduce((count, club) => count + club.players.length, 0), 0) })} as const;\nexport const ADDED_2026_COMPETITIONS:AddedCompetitionRoster[]=${JSON.stringify(built)};\nexport const ADDED_2026_SYNC_ERRORS=${JSON.stringify(errors)} as const;\n`;
await writeSnapshotAtomically(FILE, output);
console.log("DONE", { refreshed, preserved, errors: errors.length, snapshot });
