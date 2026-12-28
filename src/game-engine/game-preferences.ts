export type MatchSpeedPreference="slow"|"normal"|"fast"|"very_fast";
export type StaffOwner="Treinador"|"Adjunto";
export type FootballOwner="Treinador"|"Diretor de futebol";
export type YouthOwner="Treinador"|"Responsável pela base";
export type LandingScreen="Visão geral"|"Caixa de entrada"|"Calendário"|"Clube";
export type ManagementMode="direct"|"complete";

export type GamePreferences={
 responsibilities:{
  matchSelection:StaffOwner;
  training:StaffOwner;
  pressConferences:StaffOwner;
  teamTalks:StaffOwner;
  transferTargets:FootballOwner;
  contractRenewals:FootballOwner;
  outgoingTransfers:FootballOwner;
  scouting:FootballOwner;
  youthDevelopment:YouthOwner;
 };
 match:{
  defaultSpeed:MatchSpeedPreference;
  showStaffAdvice:boolean;
 };
 general:{
  autoSave:boolean;
  landingScreen:LandingScreen;
  autoOpenDecisions:boolean;
  autoOpenPressConferences:boolean;
 };
};

export const DEFAULT_GAME_PREFERENCES:GamePreferences={
 responsibilities:{
  matchSelection:"Treinador",
  training:"Treinador",
  pressConferences:"Treinador",
  teamTalks:"Treinador",
  transferTargets:"Diretor de futebol",
  contractRenewals:"Diretor de futebol",
  outgoingTransfers:"Diretor de futebol",
  scouting:"Diretor de futebol",
  youthDevelopment:"Responsável pela base",
 },
 match:{defaultSpeed:"normal",showStaffAdvice:true},
 general:{autoSave:true,landingScreen:"Visão geral",autoOpenDecisions:true,autoOpenPressConferences:true},
};

export const GLOBAL_GAME_SETTINGS_STORAGE_KEY="v90:global-game-settings:1";

type StoredGlobalGameSettings={general?:Partial<GamePreferences["general"]>;managementMode?:unknown};
type GlobalGameSettingsValues={general:Partial<GamePreferences["general"]>;managementMode:ManagementMode};

export function normalizeManagementMode(value:unknown):ManagementMode{
 return value==="direct"?"direct":"complete";
}

function readGlobalGameSettings():GlobalGameSettingsValues{
 if(typeof window==="undefined"||typeof localStorage==="undefined")return{general:{},managementMode:"complete"};
 try{
  const parsed=JSON.parse(localStorage.getItem(GLOBAL_GAME_SETTINGS_STORAGE_KEY)??"{}") as StoredGlobalGameSettings;
  return{general:parsed.general??{},managementMode:normalizeManagementMode(parsed.managementMode)};
 }catch{return{general:{},managementMode:"complete"}}
}

export function responsibilitiesForManagementMode(mode:ManagementMode):GamePreferences["responsibilities"]{
 if(mode==="direct")return{
  matchSelection:"Treinador",
  training:"Adjunto",
  pressConferences:"Adjunto",
  teamTalks:"Adjunto",
  transferTargets:"Treinador",
  contractRenewals:"Diretor de futebol",
  outgoingTransfers:"Treinador",
  scouting:"Diretor de futebol",
  youthDevelopment:"Responsável pela base",
 };
 return{
  matchSelection:"Treinador",
  training:"Treinador",
  pressConferences:"Treinador",
  teamTalks:"Treinador",
  transferTargets:"Treinador",
  contractRenewals:"Treinador",
  outgoingTransfers:"Treinador",
  scouting:"Treinador",
  youthDevelopment:"Treinador",
 };
}

export function createGamePreferences():GamePreferences{
 const global=readGlobalGameSettings();
 return{
  responsibilities:responsibilitiesForManagementMode(global.managementMode),
  match:{...DEFAULT_GAME_PREFERENCES.match},
  general:{...DEFAULT_GAME_PREFERENCES.general,...global.general},
 };
}
export function hydrateGamePreferences(value?:Partial<GamePreferences>):GamePreferences{
 const global=readGlobalGameSettings();
 return{
  responsibilities:responsibilitiesForManagementMode(global.managementMode),
  match:{...DEFAULT_GAME_PREFERENCES.match,...(value?.match??{})},
  general:{...DEFAULT_GAME_PREFERENCES.general,...(value?.general??{}),...global.general},
 };
}
