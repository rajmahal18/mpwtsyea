export function staffRole(role:string){return role==='ORGANIZER'||role==='FACILITATOR';}
export function staffChannel(self:string,peer:string){return peer==='group'?'group':JSON.stringify([self,peer].sort());}
export function staffMessageVisible(m:{channel:string;senderId:string;recipientId:string|null},self:string){return m.channel==='group'?m.recipientId===null:m.senderId===self||m.recipientId===self;}
