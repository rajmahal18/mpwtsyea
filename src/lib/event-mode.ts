export const eventModes=['AUTO','STANDBY','RACE','JUDGING','VOTING','FINAL','MIND','SPLIT','BRIDGE','BET','RESULTS'] as const;
export type EventMode=typeof eventModes[number];
export function isEventMode(value:unknown):value is EventMode{return typeof value==='string'&&(eventModes as readonly string[]).includes(value);}
export const modeLabels:Record<EventMode,string>={AUTO:'Automatic (legacy)',STANDBY:'Standby',RACE:'Amazing Race',JUDGING:'Judging',VOTING:'Voting',FINAL:'Final Mission',MIND:'Operation: Mind Games',SPLIT:'Operation: Split Decision',BRIDGE:'Mission: Bridge Drop',BET:'Operation: Bet on Your Agent',RESULTS:'Awarding'};
export function modeDestination(eventId:string,role:string,mode:EventMode,assignedJudge:boolean,access:{captain?:boolean;selected?:boolean;quartermaster?:boolean;betJudge?:boolean}={}){
 const base=`/events/${eventId}`;
 if(role==='ORGANIZER'||mode==='AUTO')return null;
 if(mode==='BRIDGE')return (role==='PARTICIPANT'&&access.captain||role==='FACILITATOR'&&access.quartermaster)?base+'/bridge-building':base;
 if(mode==='BET')return (role==='PARTICIPANT'&&(access.captain||access.selected)||role==='FACILITATOR'&&access.betJudge)?base+'/bet-agent':base;
 if(mode==='SPLIT')return role==='PARTICIPANT'?base+'/split-decision':base;
 if(mode==='MIND')return role==='PARTICIPANT'?base+'/mind-games':base;
 if(mode==='STANDBY')return role==='PARTICIPANT'?`${base}/standby`:base;
 if(mode==='VOTING')return `${base}/voting`;
 if(mode==='RESULTS')return `${base}/results`;
 if(mode==='JUDGING')return role==='FACILITATOR'&&assignedJudge?`${base}/judging`:base;
 return base;
}
export function effectiveMode(event:{participantMode?:string;facilitatorMode?:string;archivedAt?:unknown},role:string):EventMode{
 if(event.archivedAt)return 'AUTO';const value=role==='PARTICIPANT'?event.participantMode:role==='FACILITATOR'?event.facilitatorMode:'AUTO';return isEventMode(value)?value:'AUTO';
}
export function organizerModePath(mode:EventMode){return ({AUTO:'',STANDBY:'',RACE:'/field',JUDGING:'/judging',VOTING:'/voting',FINAL:'/final-challenge',MIND:'/mind-games',SPLIT:'/split-decision',BRIDGE:'/bridge-building',BET:'/bet-agent',RESULTS:'/results'} as const)[mode];}
