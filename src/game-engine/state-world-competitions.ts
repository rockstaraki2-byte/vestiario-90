import { BRAZIL_STATE_2026_COMPETITIONS } from "../data/world-2026/state-competitions.generated";
import type { LeagueWorld } from "./league";
import type { WorldCompetitionDefinition,WorldCompetitionId,WorldCompetitionMatch,WorldParticipant,WorldTournamentState } from "./world-competitions";

const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b(fc|sc|ec|ac|se|aa|clube|club|futebol|football|esporte|sport)\b/g," ").replace(/[^a-z0-9]+/g," ").trim();
function equivalent(a:string,b:string){const x=normalize(a),y=normalize(b);return x===y||(x.length>4&&y.includes(x))||(y.length>4&&x.includes(y));}
function addDays(iso:string,days:number){const d=new Date(`${iso}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function templateDate(date:string){return`2026${date.slice(4)}`;}
function rounds<T>(items:T[]){const teams=[...items] as Array<T|null>;if(teams.length%2)teams.push(null);const out:Array<Array<[T,T]>>=[];for(let r=0;r<teams.length-1;r++){const pairs:Array<[T,T]>=[];for(let i=0;i<teams.length/2;i++){const a=teams[i],b=teams[teams.length-1-i];if(a&&b)pairs.push(r%2===0?[a,b]:[b,a]);}out.push(pairs);const fixed=teams[0],rest=teams.slice(1);rest.unshift(rest.pop()!);teams.splice(0,teams.length,fixed,...rest);}return out;}

const PAULISTA_2026_DATES=["2026-01-11","2026-01-14","2026-01-18","2026-01-21","2026-01-25","2026-02-01","2026-02-08","2026-02-15"];
const PAULISTA_2026_FIXTURES=[
 [["Corinthians","Ponte Preta"],["Noroeste","Red Bull Bragantino"],["Guarani","Primavera"],["Mirassol","São Paulo"],["Portuguesa","Palmeiras"],["Santos","Novorizontino"],["São Bernardo","Capivariano"],["Velo Clube","Botafogo"]],
 [["Botafogo","Noroeste"],["Capivariano","Portuguesa"],["Primavera","Mirassol"],["Novorizontino","Guarani"],["Palmeiras","Santos"],["Ponte Preta","Velo Clube"],["Red Bull Bragantino","Corinthians"],["São Paulo","São Bernardo"]],
 [["Capivariano","Ponte Preta"],["Corinthians","São Paulo"],["Primavera","Novorizontino"],["Guarani","Santos"],["Palmeiras","Mirassol"],["Portuguesa","Velo Clube"],["Red Bull Bragantino","Botafogo"],["São Bernardo","Noroeste"]],
 [["Botafogo","Primavera"],["Noroeste","Capivariano"],["Mirassol","Red Bull Bragantino"],["Novorizontino","Palmeiras"],["Ponte Preta","São Bernardo"],["Santos","Corinthians"],["São Paulo","Portuguesa"],["Velo Clube","Guarani"]],
 [["Capivariano","Primavera"],["Novorizontino","Botafogo"],["Palmeiras","São Paulo"],["Ponte Preta","Noroeste"],["Portuguesa","Guarani"],["Santos","Red Bull Bragantino"],["São Bernardo","Mirassol"],["Velo Clube","Corinthians"]],
 [["Botafogo","Palmeiras"],["Corinthians","Capivariano"],["Noroeste","Velo Clube"],["Primavera","Portuguesa"],["Guarani","Ponte Preta"],["Mirassol","Novorizontino"],["Red Bull Bragantino","São Bernardo"],["São Paulo","Santos"]],
 [["Capivariano","Mirassol"],["Corinthians","Palmeiras"],["Noroeste","Santos"],["Guarani","Botafogo"],["Novorizontino","São Bernardo"],["Portuguesa","Ponte Preta"],["São Paulo","Primavera"],["Velo Clube","Red Bull Bragantino"]],
 [["Botafogo","Capivariano"],["Primavera","Noroeste"],["Mirassol","Portuguesa"],["Palmeiras","Guarani"],["Ponte Preta","São Paulo"],["Red Bull Bragantino","Novorizontino"],["Santos","Velo Clube"],["São Bernardo","Corinthians"]],
] as const;

function paulista2026Matches(participants:WorldParticipant[],year:number):WorldCompetitionMatch[]{
 const aliases:Record<string,string[]>={"Red Bull Bragantino":["RB Bragantino"],"Velo Clube":["AE Velo Clube Rioclarense"]};
 const find=(name:string)=>{const participant=participants.find(item=>equivalent(item.name,name)||(aliases[name]??[]).some(alias=>equivalent(item.name,alias)));if(!participant)throw new Error(`Paulistão 2026 fixture participant not found: ${name}`);return participant;};
 return PAULISTA_2026_FIXTURES.flatMap((round,roundIndex)=>round.map(([homeName,awayName],matchIndex)=>{
  const date=templateDate(PAULISTA_2026_DATES[roundIndex]);
  return{id:`state-SP-r${roundIndex+1}-${matchIndex+1}`,competitionId:"STATE_SPA1" as WorldCompetitionId,stage:"Fase classificatória",roundDue:roundIndex+1,date:date.replace(/^2026/,String(year)),home:find(homeName),away:find(awayName),played:false,matchday:roundIndex+1,tableStage:true};
 }));
}

export function createStateWorldTournaments(league:LeagueWorld,year:number):WorldTournamentState[]{
 const activeClubs=league.clubs;
 return BRAZIL_STATE_2026_COMPETITIONS.filter(comp=>comp.tier==="A1"&&comp.clubs.length>=4).map(comp=>{
  const participants:WorldParticipant[]=comp.clubs.map((club,index)=>{const active=activeClubs.find(item=>equivalent(item.name,club.name));return{id:`state-${comp.id}-${club.transfermarktId}`,name:club.name,shortName:club.shortName||club.name.slice(0,12).toUpperCase(),country:"Brasil",reputation:Math.max(48,Math.min(92,Math.round(54+Math.log10(Math.max(500_000,club.marketValueEur||500_000)/500_000)*10))),activeClubId:active?.id,imageUrl:club.imageUrl,pot:index%4+1};});
  if(comp.id==="SPA1"){
   const definition:WorldCompetitionDefinition={id:"STATE_SPA1",name:comp.name,shortName:"Paulista A1",country:"Brasil",kind:"Estadual",participants:16,roundInterval:1,format:"Liga + mata-mata",rulesSummary:"Regulamento FPF 2026: 16 clubes e oito jogos por equipe; os oito melhores avançam. Quartas e semifinais em jogo único, final em ida e volta. O REC prevê rebaixamento dos dois últimos para a A2.",stages:[{name:"Fase classificatória",dates:PAULISTA_2026_DATES.map(templateDate),legs:1,kind:"league",rule:"8 jogos por clube • top 8 avançam • REC prevê queda dos 2 últimos à A2"},{name:"Quartas de final",dates:[templateDate("2026-02-21"),templateDate("2026-02-22")],legs:1,kind:"knockout",rule:"Jogo único • 1º × 8º, 2º × 7º, 3º × 6º, 4º × 5º"},{name:"Semifinal",dates:[templateDate("2026-02-28"),templateDate("2026-03-01")],legs:1,kind:"knockout",rule:"Jogo único • melhor campanha contra 4ª, 2ª contra 3ª"},{name:"Final",dates:[templateDate("2026-03-04"),templateDate("2026-03-08")],legs:2,kind:"knockout",rule:"Ida e volta • melhor campanha decide em casa"}]};
   return{definition,participants,matches:paulista2026Matches(participants,year),currentStage:"Fase classificatória",currentStageIndex:0,seasonYear:year,completed:false};
  }
  const rr=rounds(participants),start=`${year}-01-10`,roundDates=rr.map((_,index)=>addDays(start,index*4)),semiDate=addDays(roundDates.at(-1)??start,7),finalDate=addDays(semiDate,7),definition:WorldCompetitionDefinition={id:`STATE_${comp.id}` as WorldCompetitionId,name:comp.name,shortName:comp.name.replace("Campeonato ",""),country:"Brasil",kind:"Estadual",participants:participants.length,roundInterval:1,format:"Liga + mata-mata",rulesSummary:`Calendário provisório do jogo para ${participants.length} clubes; formato oficial desta edição ainda pendente de confirmação.`,stages:[{name:"Fase classificatória",dates:roundDates.map(templateDate),legs:1,kind:"league",rule:"Agenda provisória • formato oficial pendente"},{name:"Semifinal",dates:[templateDate(semiDate)],legs:1,kind:"knockout",rule:"Fase provisória • formato oficial pendente"},{name:"Final",dates:[templateDate(finalDate)],legs:1,kind:"knockout",rule:"Fase provisória • formato oficial pendente"}]};
  const matches:WorldCompetitionMatch[]=[];rr.forEach((pairs,round)=>pairs.forEach(([home,away],index)=>matches.push({id:`state-${comp.id}-r${round+1}-${index+1}`,competitionId:definition.id,stage:"Fase classificatória",roundDue:round+1,date:roundDates[round],home,away,played:false,matchday:round+1,tableStage:true})));
  return{definition,participants,matches,currentStage:"Fase classificatória",currentStageIndex:0,seasonYear:year,completed:false};
 });
}
