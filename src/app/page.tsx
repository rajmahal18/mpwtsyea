import {currentUser,defaultEntryPath} from "@/lib/auth";
import {redirect} from "next/navigation";
import {ThemeToggle} from "@/components/ThemeToggle";
import Link from "next/link";
import {publicResultsEntry} from '@/server/public-results';
export const dynamic='force-dynamic';

export default async function Home(){
  const user=await currentUser();
  if(user)redirect(user.mustChangePassword&&!user.accountSwitch?"/account/password":user.accountSwitch?`/events/${user.accountSwitch.eventId}`:await defaultEntryPath(user.id));
  const results=await publicResultsEntry();
  return <main className="entry entry-themed">
    <div className="entry-backdrop" aria-hidden="true"/>
    <div className="classification classification-lockup"><ThemeToggle/>
      <span>OPERATION: CLASSIFIED / FIELD NETWORK</span>
      <img className="inline-emblem" src="/theme/app-logo.png" alt="" width={42} height={42}/>
    </div>
    <div className="entry-content">
      <div className="hero">
        <span className="eyebrow">YOUR NEXT ASSIGNMENT AWAITS</span>
        <h1>SPY<br/><span>CHASE.</span></h1>
        <p>Real-world challenges.<br/>One coordinated operation.</p>
        <div className="hero-actions">
          {results&&<Link className="button" href={results.href}>View results <span aria-hidden="true">↗</span></Link>}
          <Link className={`button${results?' secondary':''}`} href="/login">Enter operation <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
      <aside className="hero-aside" aria-label="Operation visuals">
        <div className="hero-visual-card">
          <img src="/theme/spy-command-center.png" alt="" width={1672} height={941}/>
        </div>
        <div className="hero-visual-card compact">
          <img src="/theme/spy-icon-grid.png" alt="" width={1448} height={1086}/>
        </div>
      </aside>
    </div>
    <footer>
      <span>SECURE FIELD ACCESS</span>
      <span>OPERATION / SPY CHASE</span>
    </footer>
  </main>;
}
