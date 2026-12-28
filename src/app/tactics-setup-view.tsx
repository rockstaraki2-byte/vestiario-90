"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { BookmarkPlus, Dumbbell, Lightbulb, Move, Play, Save, Shield, SlidersHorizontal, Sparkles, Trash2, Users } from "lucide-react";
import type { LeagueClub, LeaguePlayer } from "@/game-engine/league";
import type { AttackFocus, BuildUp, DefensiveLine, Formation, Marking, MatchTactic, Mentality, TeamWidth } from "@/game-engine/match";
import type { MatchdayRole } from "@/game-engine/season";
import { TRAINING_PLAN_DETAILS, TRAINING_PLANS, suggestedTrainingPlan, type TrainingPlan } from "@/game-engine/training";
import { lineupPlacements } from "@/game-engine/tactics-layout";
import { selectSquadForFormation, type SquadSelectionMode } from "@/game-engine/squad-selection";
import { clampTacticalPoint, tacticalFitMultiplier, tacticalFitPercent, tacticalZone, type TacticalPoint } from "@/game-engine/tactical-position";
import { applyTacticalStyle, TACTICAL_STYLE_PRESETS } from "@/game-engine/tactical-presets";
import { defaultInPossessionShape, defaultOutOfPossessionShape, defaultPlayerInstruction, IN_POSSESSION_SHAPES, OUT_OF_POSSESSION_SHAPES, PLAYER_DUTIES, PLAYER_PHASE_ROLES, tacticalFamiliarity, type PlayerDuty, type PlayerPhaseRole } from "@/game-engine/tactical-phases";
import { cloneTactic, loadTacticalPlans, persistTacticalPlans, TACTICAL_SCENARIOS, type SavedTacticPlan, type TacticalScenario } from "./tactical-library";
import styles from "./tactics-setup.module.css";

type TacticalRole="GOL"|"ZAG"|"LD"|"LE"|"ALA D"|"ALA E"|"VOL"|"MC"|"MÉDIO-ALA D"|"MÉDIO-ALA E"|"MEI"|"PD"|"PE"|"SA"|"ATA";
type SavedLineup={id:string;name:string;lineupIds:string[];benchIds:string[];tactic:MatchTactic;roles:Record<string,TacticalRole>};
type MobileTab="Campo"|"Tática"|"Escalação"|"Comissão";

const ROLE_OPTIONS:TacticalRole[]=["GOL","ZAG","LD","LE","ALA D","ALA E","VOL","MC","MÉDIO-ALA D","MÉDIO-ALA E","MEI","PD","PE","SA","ATA"];
const POSITION_ORDER=["GOL","LD","ZAG","LE","VOL","MC","MEI","PD","PE","ATA"];
const MOBILE_TABS:MobileTab[]=["Campo","Tática","Escalação","Comissão"];
const rolePoint=(role:TacticalRole):TacticalPoint=>({GOL:{x:50,y:91},ZAG:{x:50,y:75},LD:{x:84,y:70},LE:{x:16,y:70},"ALA D":{x:88,y:52},"ALA E":{x:12,y:52},VOL:{x:50,y:58},MC:{x:50,y:49},"MÉDIO-ALA D":{x:82,y:43},"MÉDIO-ALA E":{x:18,y:43},MEI:{x:50,y:36},PD:{x:82,y:27},PE:{x:18,y:27},SA:{x:50,y:25},ATA:{x:50,y:14}}[role]);
const naturalRole=(p:LeaguePlayer):TacticalRole=>ROLE_OPTIONS.includes(p.position as TacticalRole)?p.position as TacticalRole:"MC";
const slotRole=(label:string):TacticalRole=>ROLE_OPTIONS.includes(label as TacticalRole)?label as TacticalRole:"MC";
const positionRank=(position:string)=>{const rank=POSITION_ORDER.indexOf(position);return rank<0?99:rank};

export default function TacticsSetupView({club,opponent,isHome,competitionName,showStaffAdvice,tactic,onChange,lineupIds,benchIds,benchSize,eligiblePlayerIds,availabilityReasons,governance,workload,onSetRole,onApplySelection,trainingPlan,onTrainingPlanChange,onPlay}:{club:LeagueClub;opponent:LeagueClub;isHome:boolean;competitionName:string;showStaffAdvice:boolean;tactic:MatchTactic;onChange:(t:MatchTactic)=>void;lineupIds:string[];benchIds:string[];benchSize:number;eligiblePlayerIds?:string[];availabilityReasons?:Record<string,string>;governance?:{title:string;detail:string;rule:{notes:string[]}};workload:{level:string;score:number;detail:string;rotationRecommended:boolean};onSetRole:(id:string,role:MatchdayRole)=>void;onApplySelection:(lineupIds:string[],benchIds:string[])=>void;trainingPlan:TrainingPlan;onTrainingPlanChange:(plan:TrainingPlan)=>void;onPlay:()=>void}){
 const pitchRef=useRef<HTMLDivElement>(null);
 const [dragging,setDragging]=useState<string|null>(null);
 const [saved,setSaved]=useState<SavedLineup[]>([]);
 const [presetName,setPresetName]=useState("");
 const [roles,setRoles]=useState<Record<string,TacticalRole>>({});
 const [plans,setPlans]=useState<SavedTacticPlan[]>([]);
 const [planName,setPlanName]=useState("");
 const [planScenario,setPlanScenario]=useState<TacticalScenario>("Base");
 const [mobileTab,setMobileTab]=useState<MobileTab>("Campo");
 const storageKey=`v90:tactics-presets:${club.id}`;

 useEffect(()=>{const timer=window.setTimeout(()=>{try{setSaved(JSON.parse(localStorage.getItem(storageKey)??"[]"))}catch{setSaved([])}setPlans(loadTacticalPlans(club.id));},0);return()=>window.clearTimeout(timer)},[storageKey,club.id]);

 const eligibleSet=eligiblePlayerIds?new Set(eligiblePlayerIds):undefined;
 const starters=lineupIds.map(id=>club.players.find(p=>p.id===id)).filter((p):p is NonNullable<typeof p>=>Boolean(p));
 const placements=lineupPlacements(starters,tactic.formation,tactic.positions);
 const available=club.players.filter(p=>p.injuryDays===0&&(eligibleSet?eligibleSet.has(p.id):p.suspensionMatches===0));
 const availableIds=new Set(available.map(p=>p.id));
 const validLineupIds=lineupIds.filter(id=>availableIds.has(id));
 const validBenchIds=benchIds.filter(id=>availableIds.has(id)&&!validLineupIds.includes(id));
 const requiredBench=Math.max(0,Math.min(benchSize,available.length-11));
 const selectionReady=validLineupIds.length===11&&validBenchIds.length===requiredBench;
 const sorted=[...club.players].sort((a,b)=>{const ga=lineupIds.includes(a.id)?0:benchIds.includes(a.id)?1:2,gb=lineupIds.includes(b.id)?0:benchIds.includes(b.id)?1:2;return ga-gb||positionRank(a.position)-positionRank(b.position)||b.overall-a.overall||a.name.localeCompare(b.name)});
 const avgCondition=starters.length?Math.round(starters.reduce((s,p)=>s+p.condition,0)/starters.length):0;
 const avgOverall=starters.length?Math.round(starters.reduce((s,p)=>s+p.overall*tacticalFitMultiplier(p,tactic.positions?.[p.id]),0)/starters.length):0;
 const familiarity=tacticalFamiliarity(tactic),inShape=tactic.inPossessionShape??defaultInPossessionShape(tactic.formation),outShape=tactic.outOfPossessionShape??defaultOutOfPossessionShape(tactic.formation);
 const home=isHome?club:opponent,away=isHome?opponent:club,lowCondition=[...starters].filter(p=>p.condition<80).sort((a,b)=>a.condition-b.condition),strengthGap=opponent.reputation-club.reputation;
 const staffMentality:Mentality=strengthGap>=8?(isHome?"Equilibrada":"Defensiva"):strengthGap<=-8?"Ofensiva":"Equilibrada";
 const staffPressing=avgCondition&&avgCondition<83?Math.min(58,tactic.pressing):staffMentality==="Ofensiva"?72:62;
 const staffTempo=avgCondition&&avgCondition<83?Math.min(56,tactic.tempo):staffMentality==="Ofensiva"?70:60;
 const staffTraining=suggestedTrainingPlan(club);
 const mobileClass=(tab:MobileTab)=>mobileTab===tab?styles.mobileVisible:styles.mobileHidden;

 function updatePlayerInstruction(id:string,key:"duty"|"inPossession"|"outOfPossession",value:PlayerDuty|PlayerPhaseRole){const current=tactic.playerInstructions?.[id]??defaultPlayerInstruction();onChange({...tactic,playerInstructions:{...(tactic.playerInstructions??{}),[id]:{...current,[key]:value}}});}
 function movePlayer(event:PointerEvent<HTMLElement>,id:string){if(dragging!==id||!pitchRef.current)return;const rect=pitchRef.current.getBoundingClientRect(),point=clampTacticalPoint({x:(event.clientX-rect.left)/rect.width*100,y:(event.clientY-rect.top)/rect.height*100});onChange({...tactic,positions:{...(tactic.positions??{}),[id]:point}});}
 function startDrag(event:PointerEvent<HTMLButtonElement>,id:string){event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);setDragging(id);}
 function formation(value:Formation){onChange({...tactic,formation:value,positions:undefined});}
 function setTacticalRole(player:LeaguePlayer,role:TacticalRole){setRoles(prev=>({...prev,[player.id]:role}));onChange({...tactic,positions:{...(tactic.positions??{}),[player.id]:rolePoint(role)}});}
 function persistPresets(next:SavedLineup[]){setSaved(next);localStorage.setItem(storageKey,JSON.stringify(next));}
 function savePreset(){const name=presetName.trim()||`Escalação ${saved.length+1}`,entry:SavedLineup={id:`${Date.now()}`,name,lineupIds:[...lineupIds],benchIds:[...benchIds],tactic:cloneTactic(tactic),roles:{...roles}};persistPresets([...saved,entry]);setPresetName("");}
 function applyPreset(item:SavedLineup){const valid=new Set(available.map(p=>p.id)),xi=item.lineupIds.filter(id=>valid.has(id)).slice(0,11),xiSet=new Set(xi),bench=item.benchIds.filter(id=>valid.has(id)&&!xiSet.has(id)).slice(0,requiredBench);onApplySelection(xi,bench);setRoles(item.roles??{});onChange(cloneTactic(item.tactic));}
 function applySelectionMode(mode:SquadSelectionMode){const selected=selectSquadForFormation(available,tactic.formation,mode,requiredBench),nextRoles=Object.fromEntries(selected.assignments.map(({slot,player})=>[player.id,slotRole(slot.label)])) as Record<string,TacticalRole>,positions=Object.fromEntries(selected.assignments.map(({slot,player})=>[player.id,{x:slot.x,y:slot.y}]));onApplySelection(selected.starters.map(p=>p.id),selected.bench.map(p=>p.id));setRoles(nextRoles);onChange({...tactic,positions});}
 function saveGamePlan(){const name=planName.trim()||`${planScenario} ${plans.filter(item=>item.scenario===planScenario).length+1}`,now=Date.now(),entry:SavedTacticPlan={id:String(now),name,scenario:planScenario,tactic:cloneTactic(tactic),createdAt:now},next=[...plans,entry];setPlans(next);persistTacticalPlans(club.id,next);setPlanName("");}
 function removeGamePlan(id:string){const next=plans.filter(item=>item.id!==id);setPlans(next);persistTacticalPlans(club.id,next);}
 function applyGamePlan(item:SavedTacticPlan){onChange(cloneTactic(item.tactic));setMobileTab("Tática");}

 return <div className={styles.screen}>
  <section className={styles.commandBar}>
   <div className={styles.commandContext}><span>{competitionName.toUpperCase()} • {isHome?"CASA":"FORA"}</span><b>{club.shortName} x {opponent.shortName}</b><small>{tactic.formation} • {tactic.mentality} • XI {validLineupIds.length}/11 • banco {validBenchIds.length}/{requiredBench}</small></div>
   <select className={styles.quickPlan} defaultValue="" onChange={event=>{const plan=plans.find(item=>item.id===event.target.value);if(plan)applyGamePlan(plan);event.currentTarget.value=""}}><option value="">Tática salva…</option>{plans.map(item=><option key={item.id} value={item.id}>{item.name} • {item.scenario}</option>)}</select>
   <button className={styles.commandPlay} disabled={!selectionReady} onClick={onPlay}><Play size={15} fill="currentColor"/><span>{selectionReady?"IR PARA A PARTIDA":validLineupIds.length!==11?`XI ${validLineupIds.length}/11`:`BANCO ${validBenchIds.length}/${requiredBench}`}</span></button>
  </section>

  <section className={styles.bichoSlip} aria-label="Nota do bicho da rodada">
   <span>BICHO DA RODADA</span><b>Concentração e três pontos</b><small>Folclore de vestiário • não altera o caixa nem as finanças da carreira.</small>
  </section>

  <nav className={styles.mobileTabs}>{MOBILE_TABS.map(tab=><button key={tab} className={mobileTab===tab?styles.mobileTabActive:""} onClick={()=>setMobileTab(tab)}>{tab==="Campo"?<Move/>:tab==="Tática"?<SlidersHorizontal/>:tab==="Escalação"?<Users/>:<Lightbulb/>}<span>{tab}</span></button>)}</nav>

  <div className={styles.layout}>
   <section className={`${styles.pitchCard} ${mobileClass("Campo")}`}>
    <header><div><span>QUADRO TÁTICO FLEXÍVEL</span><h2>{home.name} <i>vs</i> {away.name}</h2></div><div className={styles.summary}><b>{tactic.formation}</b><small>{validLineupIds.length}/11 titulares • {validBenchIds.length}/{requiredBench} banco</small></div></header>
    <div className={styles.pitch} ref={pitchRef}><div className={styles.half}/><div className={styles.circle}/><div className={`${styles.box} ${styles.topBox}`}/><div className={`${styles.box} ${styles.bottomBox}`}/>{placements.map(({player,point})=>{const fit=tacticalFitPercent(player,point),role=roles[player.id]??naturalRole(player);return <button key={player.id} className={`${styles.player} ${dragging===player.id?styles.dragging:""}`} style={{left:`${point.x}%`,top:`${point.y}%`}} onPointerDown={event=>startDrag(event,player.id)} onPointerMove={event=>movePlayer(event,player.id)} onPointerUp={()=>setDragging(null)} onPointerCancel={()=>setDragging(null)} title={`${player.name} • ${role} • ${tacticalZone(point)} • encaixe ${fit}%`}><span>{role}</span><b>{player.name.split(" ")[0]}</b><small>OVR {player.overall} • {fit}%</small></button>})}</div>
    <div className={styles.pitchFooter}><span><Users/> OVR efetivo <b>{avgOverall||"—"}</b></span><span><Shield/> Condição <b>{avgCondition||"—"}%</b></span><small><Move/> Arraste os jogadores para ajustar o posicionamento.</small></div>
   </section>

   <section className={styles.side}>
    <div className={`${styles.panel} ${mobileClass("Tática")}`}>
     <header><SlidersHorizontal/><div><b>TÁTICA</b><small>Identidade, estrutura e instruções do time.</small></div></header>
     <div className={styles.gamePlanBox}><div><b>TÁTICAS SALVAS & PLANOS DE JOGO</b><small>Salve só a tática e associe a uma situação. Durante a partida você troca em um toque e a comissão pode recomendar o plano adequado.</small></div><div className={styles.planSaveRow}><input value={planName} onChange={e=>setPlanName(e.target.value)} placeholder="Ex.: Fechar a casa"/><select value={planScenario} onChange={e=>setPlanScenario(e.target.value as TacticalScenario)}>{TACTICAL_SCENARIOS.map(item=><option key={item}>{item}</option>)}</select><button onClick={saveGamePlan}><Save/> SALVAR TÁTICA</button></div>{plans.length>0&&<div className={styles.gamePlanList}>{plans.map(item=><article key={item.id}><button className={styles.gamePlanMain} onClick={()=>applyGamePlan(item)}><span>{item.scenario.toUpperCase()}</span><b>{item.name}</b><small>{item.tactic.formation} • {item.tactic.mentality} • pressão {item.tactic.pressing}</small></button><button className={styles.deletePreset} title="Excluir plano" onClick={()=>removeGamePlan(item.id)}><Trash2 size={13}/></button></article>)}</div>}</div>
     <label>ESTILO TÁTICO</label><div className={styles.presetActions}>{TACTICAL_STYLE_PRESETS.map(style=><button key={style.id} title={style.description} onClick={()=>onChange(applyTacticalStyle(tactic,style))}><Sparkles size={13}/>{style.name.toUpperCase()}</button>)}</div>
     <label>FORMAÇÃO BASE</label><div className={styles.options}>{(["4-2-3-1","4-3-3","4-4-2"] as Formation[]).map(value=><button key={value} className={tactic.formation===value?styles.active:""} onClick={()=>formation(value)}>{value}</button>)}</div>
     <label>ESTRUTURA COM BOLA</label><div className={styles.options}>{IN_POSSESSION_SHAPES.map(value=><button key={value} className={inShape===value?styles.active:""} onClick={()=>onChange({...tactic,inPossessionShape:value})}>{value}</button>)}</div>
     <label>ESTRUTURA SEM BOLA</label><div className={styles.options}>{OUT_OF_POSSESSION_SHAPES.map(value=><button key={value} className={outShape===value?styles.active:""} onClick={()=>onChange({...tactic,outOfPossessionShape:value})}>{value}</button>)}</div>
     <div className={styles.phaseFamiliarity}><b>FAMILIARIDADE {familiarity.overall}% • {familiarity.label.toUpperCase()}</b><span>Forma {familiarity.shape}% • Funções {familiarity.roles}% • Intensidade {familiarity.intensity}%</span></div>
     <label>MENTALIDADE</label><div className={styles.options}>{(["Defensiva","Equilibrada","Ofensiva"] as Mentality[]).map(value=><button key={value} className={tactic.mentality===value?styles.active:""} onClick={()=>onChange({...tactic,mentality:value})}>{value}</button>)}</div>
     <Range label="Pressão" value={tactic.pressing} onChange={pressing=>onChange({...tactic,pressing})}/><Range label="Ritmo" value={tactic.tempo} onChange={tempo=>onChange({...tactic,tempo})}/><SelectOption label="FOCO DE ATAQUE" value={tactic.attackFocus??"Equilibrado"} options={["Equilibrado","Pelos lados","Por dentro","Esquerda","Direita"]} onChange={value=>onChange({...tactic,attackFocus:value as AttackFocus})}/><SelectOption label="LINHA DEFENSIVA" value={tactic.defensiveLine??"Média"} options={["Baixa","Média","Alta"]} onChange={value=>onChange({...tactic,defensiveLine:value as DefensiveLine})}/><SelectOption label="AMPLITUDE" value={tactic.width??"Normal"} options={["Estreita","Normal","Ampla"]} onChange={value=>onChange({...tactic,width:value as TeamWidth})}/><SelectOption label="CONSTRUÇÃO" value={tactic.buildUp??"Mista"} options={["Curta","Mista","Direta"]} onChange={value=>onChange({...tactic,buildUp:value as BuildUp})}/><SelectOption label="MARCAÇÃO" value={tactic.marking??"Mista"} options={["Zona","Individual","Mista"]} onChange={value=>onChange({...tactic,marking:value as Marking})}/>
     <div className={styles.phaseRoles}><header><b>FUNÇÕES POR FASE</b><small>Com e sem a bola.</small></header>{starters.map(player=>{const instruction=tactic.playerInstructions?.[player.id]??defaultPlayerInstruction();return <div key={player.id} className={styles.phaseRoleRow}><strong>{player.name}</strong><select value={instruction.duty} onChange={e=>updatePlayerInstruction(player.id,"duty",e.target.value as PlayerDuty)}>{PLAYER_DUTIES.map(v=><option key={v}>{v}</option>)}</select><select value={instruction.inPossession} onChange={e=>updatePlayerInstruction(player.id,"inPossession",e.target.value as PlayerPhaseRole)}>{PLAYER_PHASE_ROLES.map(v=><option key={v}>{v}</option>)}</select><select value={instruction.outOfPossession} onChange={e=>updatePlayerInstruction(player.id,"outOfPossession",e.target.value as PlayerPhaseRole)}>{PLAYER_PHASE_ROLES.map(v=><option key={v}>{v}</option>)}</select></div>})}</div>
    </div>

    <div className={`${styles.panel} ${mobileClass("Escalação")}`}>
     <header><BookmarkPlus/><div><b>ESCALAÇÕES SALVAS</b><small>Salve o XI e banco; as táticas agora também podem ser gravadas separadamente.</small></div></header><div className={styles.presetActions}><button onClick={()=>applySelectionMode("best")}><Shield size={13}/> MELHOR XI</button><button onClick={()=>applySelectionMode("moment")}><Dumbbell size={13}/> MELHOR MOMENTO</button><button onClick={()=>applySelectionMode("rotation")}><Users size={13}/> ROTAÇÃO</button><button onClick={()=>applySelectionMode("mixed")}><Users size={13}/> TIME MISTO</button><button onClick={()=>applySelectionMode("youth")}><Sparkles size={13}/> JOVENS</button></div><div className={styles.saveRow}><input value={presetName} onChange={e=>setPresetName(e.target.value)} placeholder="Ex.: Time jovem / Copa"/><button onClick={savePreset} disabled={lineupIds.length!==11}><Save size={13}/> SALVAR</button></div>{saved.length>0&&<div className={styles.savedList}>{saved.map(item=><div key={item.id}><button className={styles.savedMain} onClick={()=>applyPreset(item)}><b>{item.name}</b><small>{item.tactic.formation} • {item.lineupIds.length} titulares</small></button><button className={styles.deletePreset} title="Excluir" onClick={()=>persistPresets(saved.filter(x=>x.id!==item.id))}><Trash2 size={13}/></button></div>)}</div>}
    </div>

    <div className={`${styles.panel} ${mobileClass("Escalação")}`}>
     <header><Users/><div><b>CONVOCAÇÃO DA PARTIDA</b><small>Titulares, banco e fora. Tudo acessível sem voltar ao topo da tela.</small></div></header><div className={styles.selectionSummary}><b>XI {lineupIds.length}/11</b><b>BANCO {validBenchIds.length}/{requiredBench}</b><b>FORA {club.players.length-lineupIds.length-benchIds.length}</b></div><div className={styles.players}>{sorted.map(p=>{const starter=lineupIds.includes(p.id),bench=benchIds.includes(p.id),blocked=p.injuryDays>0||(eligibleSet?!eligibleSet.has(p.id):p.suspensionMatches>0),blockedReason=availabilityReasons?.[p.id]??(p.injuryDays>0?p.status:p.suspensionMatches>0?p.status:"Não inscrito ou suspenso nesta competição"),role=roles[p.id]??naturalRole(p);return <div key={p.id} className={`${styles.playerRow} ${starter?styles.selected:bench?styles.benchSelected:""}`}><i>{p.position}</i><span><b>{p.name}</b><small>{blocked?blockedReason:`${p.age}a • OVR ${p.overall} • Forma ${p.form} • Nota ${p.lastRating?Number(p.lastRating).toFixed(1):"—"} • Cond. ${p.condition}% • Fad. ${p.fatigue}`}</small>{starter&&<select className={styles.tacticalRole} value={role} onChange={e=>setTacticalRole(p,e.target.value as TacticalRole)}>{ROLE_OPTIONS.map(option=><option key={option}>{option}</option>)}</select>}</span><div className={styles.roles}><button disabled={blocked} className={starter?styles.roleActive:""} onClick={()=>onSetRole(p.id,"starter")}>XI</button><button disabled={blocked} className={bench?styles.roleActive:""} onClick={()=>onSetRole(p.id,"bench")}>B</button><button className={!starter&&!bench?styles.roleActive:""} onClick={()=>onSetRole(p.id,"out")}>F</button></div></div>})}</div>
    </div>

    {governance&&<div className={`${styles.panel} ${mobileClass("Comissão")}`}><header><Shield/><div><b>{governance.title}</b><small>{governance.detail}</small></div></header><div className={styles.staffCards}>{governance.rule.notes.slice(0,2).map(note=><div key={note}><span>{note}</span></div>)}</div></div>}
    {showStaffAdvice&&<div className={`${styles.panel} ${mobileClass("Comissão")}`}><header><Lightbulb/><div><b>SUGESTÃO DA COMISSÃO</b><small>Leitura do adversário, mando e condição do seu XI.</small></div></header><div className={styles.staffCards}><div><b>CARGA FÍSICA • {workload.level.toUpperCase()} ({workload.score})</b><span>{workload.detail}{workload.rotationRecommended?" A comissão recomenda rotação parcial.":" A carga permite força máxima."}</span></div><div><b>PLANO PARA O JOGO</b><span>{isHome?"Em casa":"Fora de casa"} contra {strengthGap>=8?"um adversário mais forte":strengthGap<=-8?"um adversário teoricamente inferior":"um rival de força semelhante"}. A comissão sugere <strong>{staffMentality}</strong>, pressão {staffPressing} e ritmo {staffTempo}.</span></div><div><b>ELENCO</b><span>{lowCondition.length?`${lowCondition.slice(0,3).map(p=>`${p.name} (${p.condition}%)`).join(", ")} chegam abaixo do ideal e merecem atenção.`:"O XI escolhido chega em boa condição física."}</span></div></div><button className={styles.staffApply} onClick={()=>onChange({...tactic,mentality:staffMentality,pressing:staffPressing,tempo:staffTempo})}>APLICAR AJUSTE SUGERIDO</button></div>}
    <div className={`${styles.panel} ${mobileClass("Comissão")}`}><header><Dumbbell/><div><b>PLANO DE TREINO</b><small>Diretriz semanal executada pela comissão.</small></div></header><div className={styles.trainingRec}><span>Comissão recomenda</span><b>{staffTraining}</b><small>{TRAINING_PLAN_DETAILS[staffTraining]}</small>{staffTraining!==trainingPlan&&<button onClick={()=>onTrainingPlanChange(staffTraining)}>USAR SUGESTÃO</button>}</div><div className={styles.trainingOptions}>{TRAINING_PLANS.map(plan=><button key={plan} className={trainingPlan===plan?styles.trainingActive:""} onClick={()=>onTrainingPlanChange(plan)}><b>{plan}</b><small>{TRAINING_PLAN_DETAILS[plan]}</small></button>)}</div></div>
   </section>
  </div>
 </div>;
}

function Range({label,value,onChange}:{label:string;value:number;onChange:(value:number)=>void}){return <label className={styles.range}><span>{label}<b>{value}</b></span><input type="range" min="20" max="90" value={value} onChange={e=>onChange(Number(e.target.value))}/></label>}
function SelectOption({label,value,options,onChange}:{label:string;value:string;options:string[];onChange:(value:string)=>void}){return <label className={styles.range}><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(option=><option key={option}>{option}</option>)}</select></label>}
