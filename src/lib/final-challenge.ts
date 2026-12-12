export type DefusalTeam={id:string;name:string;status:'WAITING'|'ALERT'|'DEFUSED'|'EXPIRED';attempts:number;defusedAt:string|null;pinConfigured?:boolean;color?:string};
export type DefusalData={enabled:boolean;organizer:boolean;runRevision:number;revision:number;ready:boolean;readyTeams:number;teamCount:number;durationSeconds:number|null;startedAt:string|null;deadlineAt:string|null;endedAt:string|null;checkedAt:string;blocked:boolean;terminalRequired?:boolean;terminalAuthorized?:boolean;terminalReference?:string;teams:DefusalTeam[]};
export function validDefusalPin(pin:unknown):pin is string{return typeof pin==='string'&&/^\d{6}$/.test(pin);}

// Universal mode never silently falls back to the authenticated captain's squad.
export function finalSubmissionTeam(universal:boolean,ownTeam:string|null,selected:unknown,authorized:boolean):string|null {
 if(universal)return authorized&&typeof selected==='string'&&selected.length>0&&selected.length<=128?selected:null;
 return ownTeam&& (selected===undefined||selected===ownTeam)?ownTeam:null;
}
export function finalTerminalModeOpen(mode:string){return mode==='AUTO'||mode==='FINAL';}
