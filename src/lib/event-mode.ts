export const eventModes=['AUTO','STANDBY','RACE','JUDGING','VOTING','FINAL','MIND','BET','RESULTS'] as const;
export type EventMode=typeof eventModes[number];
export function isEventMode(value:unknown):value is EventMode{return typeof value==='string'&&(eventModes as readonly string[]).includes(value);}
export const modeLabels:Record<EventMode,string>={AUTO:'Automatic (legacy)',STANDBY:'Standby',RACE:'Amazing Race',JUDGING:'Judging',VOTING:'Voting',FINAL:'Final Mission',MIND:'Operation: Mind Games',BET:'Operation: Bet on Your Agent',RESULTS:'Awarding'};
export function modeDestination(eventId:string,role:string,mode:EventMode,assignedJudge:boolean){
 const base=`/events/${eventId}`;
 if(role==='ORGANIZER'||mode==='AUTO')return null;
 if(mode==='BET')return base+'/bet-agent';
 if(mode==='MIND')return role==='PARTICIPANT'?base+'/mind-games':base+'/standby';
 if(mode==='STANDBY')return `${base}/standby`;
 if(mode==='VOTING')return `${base}/voting`;
 if(mode==='RESULTS')return `${base}/results`;
 if(mode==='JUDGING')return role==='FACILITATOR'&&assignedJudge?`${base}/judging`:`${base}/standby`;
 // Final Mission uses existing participant mission until universal terminal phase.
 return base;
}
export function effectiveMode(event:{participantMode?:string;facilitatorMode?:string;archivedAt?:unknown},role:string):EventMode{
 if(event.archivedAt)return 'AUTO';const value=role==='PARTICIPANT'?event.participantMode:role==='FACILITATOR'?event.facilitatorMode:'AUTO';return isEventMode(value)?value:'AUTO';
}
