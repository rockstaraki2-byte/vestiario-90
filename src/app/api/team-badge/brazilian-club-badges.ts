import { normalizeBadgeName } from "./badge-normalization";

// Transfermarkt IDs copied from the checked-in Brazilian roster snapshots.
// The route derives the image URL using the same existing image pattern as TeamBadge.
const CLUBS: Array<{ names: string[]; transfermarktId: number }> = [
  { names: ["Palmeiras"], transfermarktId: 1023 },
  { names: ["Flamengo"], transfermarktId: 614 },
  { names: ["Corinthians"], transfermarktId: 199 },
  { names: ["São Paulo FC", "São Paulo"], transfermarktId: 585 },
  { names: ["Santos FC", "Santos"], transfermarktId: 221 },
  { names: ["Grêmio"], transfermarktId: 210 },
  { names: ["Internacional", "SC Internacional"], transfermarktId: 6600 },
  { names: ["Cruzeiro EC", "Cruzeiro"], transfermarktId: 609 },
  { names: ["Atlético Mineiro", "Atlético-MG", "Atletico MG"], transfermarktId: 330 },
  { names: ["Botafogo FR", "Botafogo"], transfermarktId: 537 },
  { names: ["Fluminense"], transfermarktId: 2462 },
  { names: ["Vasco da Gama", "Vasco"], transfermarktId: 978 },
  { names: ["EC Bahia", "Bahia"], transfermarktId: 10010 },
  { names: ["Athletico Paranaense", "Athletico-PR"], transfermarktId: 679 },
  { names: ["Red Bull Bragantino", "Bragantino"], transfermarktId: 8793 },
  { names: ["EC Vitória", "Vitória", "Vitoria"], transfermarktId: 2125 },
  { names: ["Chapecoense"], transfermarktId: 17776 },
  { names: ["Coritiba SAF", "Coritiba"], transfermarktId: 776 },
  { names: ["Mirassol"], transfermarktId: 3876 },
  { names: ["Remo"], transfermarktId: 10997 },
  { names: ["Portuguesa", "Portuguesa-SP"], transfermarktId: 10247 },
];

export function brazilianClubTransfermarktId(name: string): number | undefined {
  const key = normalizeBadgeName(name);
  return CLUBS.find((club) => club.names.some((candidate) => normalizeBadgeName(candidate) === key))?.transfermarktId;
}
