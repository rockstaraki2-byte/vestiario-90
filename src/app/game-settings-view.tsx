"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, Gauge, Save, Settings, UsersRound, Zap } from "lucide-react";
import { responsibilitiesForManagementMode, type GamePreferences, type MatchSpeedPreference } from "@/game-engine/game-preferences";
import {
  loadGlobalGameSettings,
  saveGlobalGameSettings,
  type GlobalGameSettings,
} from "./global-game-settings";
import styles from "./game-settings-view.module.css";

type Props={preferences:GamePreferences;onChange:(next:GamePreferences)=>void;onSaveNow:()=>void};
const speedLabels:Record<MatchSpeedPreference,string>={slow:"Lento",normal:"Normal",fast:"Rápido",very_fast:"Muito rápido"};
const staff=["Treinador","Adjunto"] as const;
const football=["Treinador","Diretor de futebol"] as const;
const youth=["Treinador","Responsável pela base"] as const;

export default function GameSettingsView({preferences,onChange,onSaveNow}:Props){
 const [mode,setModeState]=useState<GlobalGameSettings["managementMode"]>("complete");
 useEffect(()=>{
  const timer=window.setTimeout(()=>{
   const settings=loadGlobalGameSettings();
   setModeState(settings.managementMode);
   if(settings.managementMode==="direct"){
    const responsibilities=responsibilitiesForManagementMode(settings.managementMode);
    if(!sameResponsibilities(preferences.responsibilities,responsibilities))onChange({...preferences,responsibilities});
   }
  },0);
  return()=>window.clearTimeout(timer);
 },[onChange,preferences]);
 const setResponsibility=<K extends keyof GamePreferences["responsibilities"]>(key:K,value:GamePreferences["responsibilities"][K])=>onChange({...preferences,responsibilities:{...preferences.responsibilities,[key]:value}});
 const setMatch=<K extends keyof GamePreferences["match"]>(key:K,value:GamePreferences["match"][K])=>onChange({...preferences,match:{...preferences.match,[key]:value}});
 const setMode=(nextMode:GlobalGameSettings["managementMode"])=>{
  if(nextMode===mode)return;
  const current=loadGlobalGameSettings();
  saveGlobalGameSettings({...current,managementMode:nextMode});
  onChange({...preferences,responsibilities:responsibilitiesForManagementMode(nextMode)});
  setModeState(nextMode);
 };
 return <div className={styles.shell}>
  <section className={styles.hero}><div><span>CONFIGURAÇÕES DA CARREIRA</span><h2>Responsabilidades e preferências esportivas</h2><p>Aqui ficam somente decisões que pertencem a esta carreira. Autosave, tela inicial e atualização da base de dados agora ficam nas Configurações do Jogo, antes de entrar em um save.</p></div><Settings/></section>

  <section className={`${styles.panel} ${styles.modePanel}`}>
    <header><Zap/><div><b>RITMO DA CARREIRA</b><small>O modo fica neste dispositivo e define as delegações ao criar ou abrir qualquer carreira. O formato do save permanece igual.</small></div></header>
    <div className={styles.modeChoices} role="group" aria-label="Modo da carreira">
      <button type="button" aria-pressed={mode==="direct"} className={mode==="direct"?styles.modeActive:""} onClick={()=>setMode("direct")}>
        <span className={styles.modeTag}>BRASFOOT</span><b>Direto</b><small>O adjunto toca treino, scouting, coletivas, renovações simples e base. Você mantém escalação, tática, contratações e decisões importantes.</small>
      </button>
      <button type="button" aria-pressed={mode==="complete"} className={mode==="complete"?styles.modeActive:""} onClick={()=>setMode("complete")}>
        <span className={styles.modeTag}>FM</span><b>Completo</b><small>Você assume manualmente todas as rotinas da carreira.</small>
      </button>
    </div>
  </section>

  <section className={styles.panel}><header><UsersRound/><div><b>RESPONSABILIDADES DA EQUIPE TÉCNICA</b><small>O modo define os responsáveis: Completo mantém você nas rotinas; Direto delega treino, scouting, coletivas, renovações simples e base.</small></div></header>
   <div className={styles.rows}>
    <Responsibility title="Escalação e banco" detail="A escalação e o banco ficam com você nos dois modos." value={preferences.responsibilities.matchSelection} options={staff} disabled onChange={v=>setResponsibility("matchSelection",v)}/>
    <Responsibility title="Planejamento de treino" detail="No modo Direto, o adjunto aplica o plano recomendado conforme condição, fadiga e jovens." value={preferences.responsibilities.training} options={staff} disabled onChange={v=>setResponsibility("training",v)}/>
    <Responsibility title="Coletivas de imprensa" detail="No modo Direto, as coletivas pendentes são conduzidas pelo adjunto." value={preferences.responsibilities.pressConferences} options={staff} disabled onChange={v=>setResponsibility("pressConferences",v)}/>
    <Responsibility title="Palestra no intervalo" detail="No modo Direto, o adjunto escolhe a mensagem ao elenco de acordo com o placar." value={preferences.responsibilities.teamTalks} options={staff} disabled onChange={v=>setResponsibility("teamTalks",v)}/>
    <Responsibility title="Alvos de contratação" detail="As decisões sobre alvos de contratação continuam com você nos dois modos." value={preferences.responsibilities.transferTargets} options={football} disabled onChange={v=>setResponsibility("transferTargets",v)}/>
    <Responsibility title="Prioridades de renovação" detail="No modo Direto, a diretoria cuida das renovações simples." value={preferences.responsibilities.contractRenewals} options={football} disabled onChange={v=>setResponsibility("contractRenewals",v)}/>
    <Responsibility title="Saídas e empréstimos" detail="As decisões sobre saídas e empréstimos continuam com você nos dois modos." value={preferences.responsibilities.outgoingTransfers} options={football} disabled onChange={v=>setResponsibility("outgoingTransfers",v)}/>
    <Responsibility title="Scouting e relatórios" detail="No modo Direto, o diretor mantém a busca alinhada às carências do elenco." value={preferences.responsibilities.scouting} options={football} disabled onChange={v=>setResponsibility("scouting",v)}/>
    <Responsibility title="Desenvolvimento da base" detail="No modo Direto, o responsável pela base cuida das prioridades dos jovens." value={preferences.responsibilities.youthDevelopment} options={youth} disabled onChange={v=>setResponsibility("youthDevelopment",v)}/>
   </div>
  </section>

  <section className={styles.panel}><header><Gauge/><div><b>PREFERÊNCIAS DE PARTIDA</b><small>Estas opções podem ser diferentes em cada carreira.</small></div></header>
    <label className={styles.label}>VELOCIDADE PRÉ-SELECIONADA</label><div className={styles.choiceGrid}>{(["slow","normal","fast","very_fast"] as MatchSpeedPreference[]).map(speed=><button key={speed} className={preferences.match.defaultSpeed===speed?styles.active:""} onClick={()=>setMatch("defaultSpeed",speed)}><b>{speedLabels[speed]}</b><small>{speed==="slow"?"Mais tempo para leitura":speed==="normal"?"Leitura detalhada":speed==="fast"?"Ritmo rápido":"Simulação acelerada"}</small></button>)}</div>
    <Toggle title="Mostrar sugestões da comissão" detail="Exibe leitura tática, trocas e recomendações de planos de jogo antes e durante a partida." checked={preferences.match.showStaffAdvice} onChange={v=>setMatch("showStaffAdvice",v)}/>
  </section>

  <section className={styles.saveBar}><div><BadgeCheck/><span><b>Configuração desta carreira</b><small>Velocidade e sugestões ficam no save; o modo define os responsáveis neste dispositivo.</small></span></div><button onClick={onSaveNow}><Save/> SALVAR AGORA</button></section>
 </div>;
}

function sameResponsibilities(a:GamePreferences["responsibilities"],b:GamePreferences["responsibilities"]){return Object.keys(b).every(key=>a[key as keyof typeof a]===b[key as keyof typeof b]);}
function Responsibility<T extends string>({title,detail,value,options,disabled=false,onChange}:{title:string;detail:string;value:T;options:readonly T[];disabled?:boolean;onChange:(value:T)=>void}){return <article className={styles.responsibility}><div><b>{title}</b><small>{detail}</small></div><select disabled={disabled} value={value} onChange={e=>onChange(e.target.value as T)}>{options.map(option=><option key={option}>{option}</option>)}</select></article>}
function Toggle({title,detail,checked,onChange}:{title:string;detail:string;checked:boolean;onChange:(value:boolean)=>void}){return <button className={styles.toggle} onClick={()=>onChange(!checked)}><span><b>{title}</b><small>{detail}</small></span><i className={checked?styles.on:""}><em/></i></button>}
