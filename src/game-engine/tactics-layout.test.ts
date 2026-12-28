import{describe,expect,it}from"vitest";import{createLeague}from"./league";import{formationSlots,layoutLineup,lineupPlacements}from"./tactics-layout";
const club=createLeague("layout").clubs[0];
describe("tactical layout",()=>{const xi=club.players.slice().sort((a,b)=>b.overall-a.overall).slice(0,11);it("defines eleven distinct slots for every formation",()=>{for(const formation of ["4-2-3-1","4-3-3","4-4-2"] as const){const slots=formationSlots(formation);expect(slots).toHaveLength(11);expect(new Set(slots.map(s=>`${s.x}:${s.y}`)).size).toBe(11)}});it("assigns exactly one player to each slot",()=>{for(const formation of ["4-2-3-1","4-3-3","4-4-2"] as const){const layout=layoutLineup(xi,formation);expect(layout).toHaveLength(11);expect(new Set(layout.map(x=>x.player.id)).size).toBe(11)}});it("places goalkeeper in the goalkeeper slot when available",()=>{const keeper=club.players.find(p=>p.position==="GOL")!;const rest=club.players.filter(p=>p.id!==keeper.id).slice(0,10);const layout=layoutLineup([keeper,...rest],"4-3-3");expect(layout.find(x=>x.slot.id==="gk")?.player.position).toBe("GOL")})});

describe("football shirt numbers",()=>{
 const formations=["4-2-3-1","4-3-3","4-4-2"] as const;

 it("keeps goalkeeper and forward numbers in their positional range",()=>{
  for(const formation of formations){
   const slots=formationSlots(formation);
   expect(slots.find(slot=>slot.id==="gk")?.shirtNumber).toBe(1);
   expect(slots.filter(slot=>slot.label==="ATA").every(slot=>slot.shirtNumber!==1)).toBe(true);
   expect(slots.filter(slot=>slot.label==="ATA").map(slot=>slot.shirtNumber)).toContain(9);
   expect(new Set(slots.map(slot=>slot.shirtNumber)).size).toBe(11);
  }
 });

 it("carries slot numbers to the 2D player placements",()=>{
  const keeper=club.players.find(player=>player.position==="GOL")!;
  const players=[keeper,...club.players.filter(player=>player.id!==keeper.id)].slice(0,11);
  const placements=lineupPlacements(players,"4-3-3");
  const goalkeeper=placements.find(item=>item.label==="GOL");
  const striker=placements.find(item=>item.label==="ATA");
  expect(goalkeeper?.player.position).toBe("GOL");
  expect(goalkeeper?.shirtNumber).toBe(1);
  expect(striker?.shirtNumber).toBe(9);
 });
});
