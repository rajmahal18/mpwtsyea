export type DefusalTeam={id:string;name:string;status:'WAITING'|'ALERT'|'DEFUSED'|'EXPIRED';attempts:number;defusedAt:string|null;pinConfigured?:boolean;color?:string};
export type DualPending={role:'captain'|'partner';at:number};
export type DualState={captainId?:string;unlocked?:boolean;pending?:DualPending;pendingActorId?:string;feedback?:string;lastCaptainAttemptAt?:number;memberAttempts?:Record<string,number>};
export type DualConfig={commonHash:string;boxPin:string;keys:Record<string,{code1Hash:string;code2Hash:string}>;windowMs:number};
export type DualView={role:'captain'|'partner';unlocked:boolean;boxPin?:string;pending?:DualPending;feedback?:string};
export function syncDual(pending:DualPending|undefined,role:DualPending['role'],at:number,windowMs:number){
 if(!pending)return {pending:{role,at},success:false,message:'Correct key. Awaiting partner.'};
 if(Math.abs(at-pending.at)>windowMs)return {pending:{role,at},success:false,message:'Synchronization failed: previous window expired. New activation awaiting partner.'};
 if(pending.role===role)return {pending,success:false,message:'Key already accepted. Awaiting partner.'};
 return {success:true,message:'Threat neutralized. Both keys synchronized.'};
}
export type DualCodes={unlockPin:string;boxPin:string;keys:Record<string,{code1:string;code2:string}>;windowMs:number};
export function normalizeFinalCode(v:string){return v.trim().toUpperCase().replace(/\s*-\s*/g,'-');}
export function validFinalCode(v:unknown):v is string{return typeof v==='string'&&v.length<=64&&/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(normalizeFinalCode(v))&&normalizeFinalCode(v).length>=3;}
export function validDualCodes(v:unknown):v is DualCodes{
 if(!v||typeof v!=='object')return false;const x=v as Record<string,unknown>;
 if(!validDefusalPin(x.unlockPin)||typeof x.boxPin!=='string'||!/^\d{4}$/.test(x.boxPin)||!x.keys||typeof x.keys!=='object'||Array.isArray(x.keys)||typeof x.windowMs!=='number'||!Number.isInteger(x.windowMs)||x.windowMs<3000||x.windowMs>10000)return false;
 const all=Object.values(x.keys as Record<string,unknown>);const codes=new Set<string>();
 for(const row of all){if(!row||typeof row!=='object')return false;const {code1,code2}=row as Record<string,unknown>;if(!validFinalCode(code1)||!validFinalCode(code2))return false;for(const code of [code1,code2]){const canonical=normalizeFinalCode(code);if(canonical===x.unlockPin||codes.has(canonical))return false;codes.add(canonical);}}
 return all.length>0;
}
export type DefusalData={dualEnabled?:boolean;dualWindowMs?:number;dual?:DualView;enabled:boolean;organizer:boolean;runRevision:number;revision:number;ready:boolean;readyTeams:number;teamCount:number;durationSeconds:number|null;startedAt:string|null;deadlineAt:string|null;endedAt:string|null;checkedAt:string;blocked:boolean;terminalRequired?:boolean;terminalAuthorized?:boolean;terminalReference?:string;teams:DefusalTeam[]};
export function validDefusalPin(pin:unknown):pin is string{return typeof pin==='string'&&/^\d{6}$/.test(pin);}

// Universal mode never silently falls back to the authenticated captain's squad.
export function finalSubmissionTeam(universal:boolean,ownTeam:string|null,selected:unknown,authorized:boolean):string|null {
 if(universal)return authorized&&typeof selected==='string'&&selected.length>0&&selected.length<=128?selected:null;
 return ownTeam&& (selected===undefined||selected===ownTeam)?ownTeam:null;
}
export function finalTerminalModeOpen(mode:string){return mode==='AUTO'||mode==='FINAL';}
