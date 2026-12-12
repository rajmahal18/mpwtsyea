import 'server-only';
import {cookies} from 'next/headers';
import {sessionCookie} from '@/lib/session-cookies';
import {readSession} from './session-access';
export async function finalTerminalIdentity(){
 const s=await readSession((await cookies()).get(sessionCookie)?.value);
 return s?{sessionId:s.id,userId:s.userId,switched:!!s.parentSessionId,expiresAt:s.expiresAt,actingEventId:s.actingEventId}:null;
}
