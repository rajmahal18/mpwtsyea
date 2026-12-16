import {InputError} from './validation';
import {maxAudioBytes} from "./comms-limits";
export function commsScope(m:{role:string;active:boolean;userActive:boolean;isCaptain:boolean;teamId:string|null;finalAssigned:boolean;archived:boolean}){
 if(!m.active||!m.userActive||m.archived)return null;
 if(m.role==='ORGANIZER'||m.role==='FACILITATOR'&&m.finalAssigned)return 'ALL';
 if(m.role==='PARTICIPANT'&&m.isCaptain&&m.teamId)return m.teamId;
 return null;
}
export function canReadChannel(scope:string|null,teamId:string){return scope!==null&&(scope==='ALL'||scope===teamId);}
export function parseCommsMessage(raw:Record<string,unknown>){
 if(typeof raw.teamId!=='string'||!raw.teamId||raw.teamId.length>120||typeof raw.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(raw.id))throw new InputError('Invalid channel or message ID.');
 if(raw.text!==undefined&&typeof raw.text!=='string')throw new InputError('Invalid message text.');
 const text=typeof raw.text==='string'?raw.text.trim():'';
 if(text.length>1000)throw new InputError('Message is limited to 1000 characters.');
 if(raw.audio!==undefined){
  if(text||typeof raw.audio!=='string'||raw.audio.length>Math.ceil(maxAudioBytes/3)*4||! /^[A-Za-z0-9+/]+={0,2}$/.test(raw.audio))throw new InputError('Invalid voice recording.');
  const bytes=Buffer.from(raw.audio,'base64');
  if(!bytes.length||bytes.length>maxAudioBytes)throw new InputError('Voice recording is too large.',413);
  const mime=raw.mime;
  const valid=mime==='audio/webm'&&bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))||mime==='audio/mp4'&&bytes.subarray(4,8).toString()==='ftyp'||mime==='audio/ogg'&&bytes.subarray(0,4).toString()==='OggS';
  if(!valid||typeof mime!=='string')throw new InputError('Unsupported audio recording.',415);
  return {teamId:raw.teamId,id:raw.id,text:null,audio:new Uint8Array(bytes),mime};
 }
 if(!text)throw new InputError('Enter a message.');
 return {teamId:raw.teamId,id:raw.id,text,audio:null,mime:null};
}
/** Single byte range for mobile audio seeking. null = full body; false = unsatisfiable. */
export function commsByteRange(header:string|null,length:number):{start:number;end:number}|null|false{
 if(!header)return null;
 const match=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!match||(!match[1]&&!match[2])||length<=0)return false;
 if(!match[1]){const count=Number(match[2]);if(!Number.isSafeInteger(count)||count<=0)return false;return {start:Math.max(0,length-count),end:length-1};}
 const start=Number(match[1]),end=match[2]?Number(match[2]):length-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=length||end<start)return false;
 return {start,end:Math.min(end,length-1)};
}
