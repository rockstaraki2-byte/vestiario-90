import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function fetchJsonWithRetry(url, {
  fetchImpl = globalThis.fetch,
  headers,
  attempts = 4,
  baseDelayMs = 450,
  maxDelayMs = 8000,
  sleepImpl = sleep,
} = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");
  if (!Number.isInteger(attempts) || attempts < 1) throw new RangeError("attempts must be a positive integer");

  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, { headers });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        const error = new Error(`${response.status} ${String(body).slice(0, 180)}`);
        error.retryable = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
        throw error;
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (error?.retryable === false || attempt + 1 >= attempts) break;
      await sleepImpl(Math.min(maxDelayMs, baseDelayMs * (2 ** attempt)));
    }
  }

  throw new Error(`${url}: request failed after ${attempts} attempt(s): ${lastError instanceof Error ? lastError.message : String(lastError)}`, { cause: lastError });
}

/** @param {Array<{id?: string, name?: string, players?: unknown[]}>} clubs @param {{expectedClubs?: number, minPlayersPerClub?: number}} [options] */
export function assertRosterCoverage(clubs, { expectedClubs, minPlayersPerClub = 1 } = {}) {
  if (!Array.isArray(clubs)) throw new TypeError("roster clubs must be an array");
  if (Number.isInteger(expectedClubs) && clubs.length !== expectedClubs) {
    throw new Error(`roster coverage failed: ${clubs.length}/${expectedClubs} clubs`);
  }
  const insufficient = clubs.find((club) => !Array.isArray(club?.players) || club.players.length < minPlayersPerClub);
  if (insufficient) {
    throw new Error(`roster coverage failed for ${insufficient.name ?? insufficient.id ?? "club"}: ${insufficient.players?.length ?? 0}/${minPlayersPerClub} players`);
  }
  return {
    clubs: clubs.length,
    players: clubs.reduce((total, club) => total + club.players.length, 0),
  };
}

export function minimumSafeRosterSize(previousPlayerCount, { minimum = 18, retentionRatio = 0.75 } = {}) {
  if (!Number.isInteger(minimum) || minimum < 1) throw new RangeError("minimum must be a positive integer");
  if (typeof retentionRatio !== "number" || retentionRatio <= 0 || retentionRatio > 1) {
    throw new RangeError("retentionRatio must be in (0, 1]");
  }
  return Math.max(minimum, Number.isInteger(previousPlayerCount) && previousPlayerCount > 0
    ? Math.ceil(previousPlayerCount * retentionRatio)
    : minimum);
}

export function assertRefreshCount(refreshedCount, snapshotName = "roster snapshot") {
  if (!Number.isInteger(refreshedCount) || refreshedCount < 1) {
    throw new Error(`${snapshotName}: no verified refresh completed; previous snapshot and timestamp must be preserved`);
  }
  return refreshedCount;
}

/** @param {Array<{id?: string, name?: string, players?: unknown[]}>} clubs @param {{expectedClubs?: number, minPlayersPerClub?: number, errors?: unknown[], snapshotName?: string}} [options] */
export function assertVerifiedRosterRefresh(clubs, {
  expectedClubs,
  minPlayersPerClub = 1,
  errors = [],
  snapshotName = "roster snapshot",
} = {}) {
  if (Array.isArray(errors) && errors.length) {
    throw new Error(`${snapshotName}: ${errors.length} club/profile fetch error(s); previous snapshot must be preserved`);
  }
  return assertRosterCoverage(clubs, { expectedClubs, minPlayersPerClub });
}

export async function writeSnapshotAtomically(filePath, contents, { validate = () => {} } = {}) {
  await validate(contents);
  await mkdir(dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp-${process.pid}-${randomUUID()}`;
  try {
    await writeFile(temporaryPath, contents, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}
