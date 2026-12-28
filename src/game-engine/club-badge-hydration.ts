import type { LeagueClub } from "./league";

type ClubBadgeRosterIdentity = Pick<LeagueClub, "name" | "transfermarktId" | "imageUrl" | "sourceId">;

function clubNameKey(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\b(fc|cf|ec|sc|afc|saf|club|clube)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function validTransfermarktId(value: unknown): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function hasUsableImage(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value !== "/generic-club.svg";
}

/** Fills missing badge metadata in persisted clubs from the selected competition's roster. */
export function hydrateLeagueClubBadges<T extends Partial<ClubBadgeRosterIdentity> & Pick<LeagueClub, "name">>(
  clubs: T[],
  roster: readonly ClubBadgeRosterIdentity[],
): Array<T & Pick<LeagueClub, "transfermarktId" | "imageUrl" | "sourceId">> {
  const byId = new Map<number, ClubBadgeRosterIdentity>();
  const byName = new Map<string, ClubBadgeRosterIdentity>();
  for (const identity of roster) {
    const id = validTransfermarktId(identity.transfermarktId);
    if (id) byId.set(id, identity);
    const key = clubNameKey(identity.name);
    if (key && !byName.has(key)) byName.set(key, identity);
  }

  return clubs.map((club) => {
    const id = validTransfermarktId(club.transfermarktId);
    const identity = (id ? byId.get(id) : undefined) ?? byName.get(clubNameKey(club.name));
    const resolvedId = id ?? validTransfermarktId(identity?.transfermarktId) ?? 0;
    return {
      ...club,
      sourceId: Number.isFinite(club.sourceId) ? club.sourceId! : identity?.sourceId ?? 0,
      transfermarktId: resolvedId,
      imageUrl: hasUsableImage(club.imageUrl) ? club.imageUrl : identity?.imageUrl ?? club.imageUrl ?? "/generic-club.svg",
    } as T & Pick<LeagueClub, "transfermarktId" | "imageUrl" | "sourceId">;
  });
}
