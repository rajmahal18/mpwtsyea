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
    <div className="entry-content">
      <div className="hero">
        <div className="section-heading"><span className="eyebrow">Field operations</span><ThemeToggle/></div>
        <h1>Spy Chase</h1>
        <p>Sign in to open your event and view your assignment.</p>
        <div className="hero-actions">
          {results&&<Link className="button" href={results.href}>View results</Link>}
          <Link className={`button${results?' secondary':''}`} href="/login">Sign in</Link>
        </div>
      </div>

    </div>

  </main>;
}

export const metadata = { title: "Field operations | Spy Chase" };
