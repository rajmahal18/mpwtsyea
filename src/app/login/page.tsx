import {cookies} from "next/headers";
import {organizerCookie} from "@/lib/session-cookies";
import {currentUser,defaultEntryPath} from "@/lib/auth";
import {redirect} from "next/navigation";
import {ThemeToggle} from "@/components/ThemeToggle";

import {ErrorNotice} from '@/components/ErrorNotice';
import {safeReturnPath} from "@/lib/race";
import {EmailLogin} from "@/components/EmailLogin";
import Link from 'next/link';
import {publicResultsEntry} from '@/server/public-results';

export default async function Login({searchParams}:{searchParams:Promise<{error?:string;changed?:string;returnTo?:string}>}){
  const {error,changed,returnTo:raw}=await searchParams;
  const returnTo=safeReturnPath(raw);
  const user=await currentUser();
  if(user)redirect(user.mustChangePassword&&!user.accountSwitch?"/account/password":user.accountSwitch?`/events/${user.accountSwitch.eventId}`:returnTo||await defaultEntryPath(user.id));
  const recovery=!!(await cookies()).get(organizerCookie)?.value;
  const results=await publicResultsEntry();
  return <main className="login spy-login">
    <section className="login-stage">
      <div className="login-brand-panel">
        <a className="wordmark" href="/">Spy Chase</a><ThemeToggle/>
      </div>
      <section className="dossier">
        <span className="eyebrow">Identity check</span>
        <h1>Agent access</h1>
        <p>Use the individual account issued by your organizer.</p>
        {results&&<p><Link className="button secondary" href={results.href}>View results</Link></p>}
        {changed&&<div className="notice" role="status">Password saved. Sign in with your new password.</div>}
        {error&&<ErrorNotice>{error==="rate"?"Too many attempts. Wait 15 minutes, then try again.":"Unable to sign in. Check your email and password."}</ErrorNotice>}
        {recovery&&<form method="post" action="/api/auth/switch-account/return"><button type="submit">Return to organizer session</button></form>}
        <EmailLogin returnTo={returnTo}/>
        <details open={!!error||!!changed}><summary>Sign in with password</summary>
        <form action="/api/auth/login" method="post">
          {returnTo&&<input type="hidden" name="returnTo" value={returnTo}/>}
          <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128}/></label>
          <button>Sign in</button>
        </form>
        </details>
        <p className="fine">Need access or a password reset? Contact your event organizer. Public signup is not enabled.</p>
      </section>
    </section>
  </main>;
}

export const metadata = { title: "Login | Spy Chase" };
