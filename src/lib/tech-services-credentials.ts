import {validPassword} from './password';
export const techServicesSlug='tech-services-yea-2026';
export function eventFallbackPassword(slug:string,role:string,env:NodeJS.ProcessEnv=process.env){
 if(slug!==techServicesSlug||role==='ORGANIZER'||env.TECH_SERVICES_SHARED_FALLBACK!=='yes')return undefined;
 const value=role==='PARTICIPANT'?env.TECH_SERVICES_PARTICIPANT_PASSWORD:role==='FACILITATOR'?env.TECH_SERVICES_STAFF_PASSWORD:undefined;
 if(!value||!validPassword(value))throw Error('Configure the Tech Services fallback password (12–128 characters).');
 return value;
}
export function rosterSex(value?:string){const s=value?.trim().toLowerCase();return s==='male'||s==='m'?'M':s==='female'||s==='f'?'F':undefined;}
