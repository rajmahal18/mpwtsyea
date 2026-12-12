import {playerAccessPath,validPlayerCode} from './player-access';

export function accountQrUrl(userId:string,originValue:string){
 if(!validPlayerCode(userId))throw new Error('A valid account ID is required.');
 let origin:URL;try{origin=new URL(originValue);}catch{throw new Error('APP_ORIGIN must be a valid absolute URL.');}
 if(!['https:','http:'].includes(origin.protocol)||origin.username||origin.password)throw new Error('APP_ORIGIN must be an HTTP or HTTPS origin without credentials.');
 return new URL(playerAccessPath(userId),origin).toString();
}
export function accountQrFilename(name:string,extension:'png'|'svg'='png'){
 const safe=name.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70)||'participant';
 return `${safe}-account-qr.${extension}`;
}
