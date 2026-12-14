import {ReturnTop} from './ReturnTop';
import {eventModeStatus} from "@/server/event-mode";
import {ThemeToggle} from "./ThemeToggle";
import {AccountSession} from "./AccountSession";
import {RoleLabel} from "./RoleLabel";
import {ScreenAwakeControl} from "./ScreenAwake";
import {avatarUrl} from "@/lib/avatar";
import {PersonName,Avatar} from "./Avatar";
import {ControllerAccount} from "./ControllerAccount";
import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {runRevision} from '@/server/run-revision';
import {RunRevisionProvider} from './RunRevision';
import {SignOutForm} from "./RaceAction";
import Link from "next/link";
import { OrganizerNav } from "./OrganizerNav";
import {NavigationLink} from "./NavigationLink";
import {PlayerShell} from "./PlayerShell";

export async function Shell({name,title,role,children,eventId}:{name:string;title:string;role:string;children:React.ReactNode;eventId?:string}){
  const account=await currentUser();
  const photo=avatarUrl(account?.avatarKey);
  const navigationEvent=eventId?await db().event.findUnique({where:{id:eventId},select:{screenPreviewEnabled:true,participantVotingOnly:true,state:true,archivedAt:true}}):null;
  const previewEnabled=navigationEvent?.screenPreviewEnabled??true;
  const activity=eventId&&account&&["FACILITATOR","PARTICIPANT"].includes(role)?await eventModeStatus(account.id,eventId):undefined;
  const resultsOnly=activity?.recap??false;
  children=<RunRevisionProvider revision={eventId?await runRevision(db(),eventId):0}>{children}<ReturnTop/></RunRevisionProvider>;
  const sessionBar=account?<AccountSession key={`${account.id}:${account.accountSwitch?.sessionId??"normal"}`} userId={account.id} name={account.name} switchId={account.accountSwitch?.sessionId} organizerName={account.accountSwitch?.organizerName}/>:null;
  if(role==="FACILITATOR"){const judging=activity??{judgingEnabled:false,focused:false};return <>{sessionBar}<PlayerShell activity={activity} switching={!!account?.accountSwitch} avatarUrl={photo} previewEnabled={previewEnabled} judgingEnabled={judging.judgingEnabled} judgingFocused={judging.focused} resultsOnly={resultsOnly} mode="facilitator" name={name} title={title} eventId={eventId}>{children}</PlayerShell></>;}
  if(role==="PARTICIPANT"||role==="AGENT")return <>{sessionBar}<PlayerShell activity={activity} switching={!!account?.accountSwitch} avatarUrl={photo} resultsOnly={resultsOnly} votingOnly={activity?.voting??false} name={name} title={title} eventId={eventId}>{children}</PlayerShell></>;
  const roleLabel=role.replaceAll("_"," ");
  return <>{sessionBar}<div className={`shell themed-shell ${role==="PARTICIPANT"?"participant-shell":role==="FACILITATOR"?"facilitator-shell":""}`}>
    <aside>
      <div className="sidebar-aura" aria-hidden="true"/>
      <Link prefetch={false} className="brand-lockup" href="/workspace">
        <img className="brand-emblem" src="/theme/app-logo.png" alt="" width={52} height={52}/>
        <div className="brand-copy">
          <span className="wordmark">SC / HQ</span>
          <small>Operation Spy Chase</small>
        </div>
      </Link>
      <div className="rail-label">FIELD NETWORK</div><ThemeToggle/>
      <nav className={`shell-links${role==="ORGANIZER"&&eventId?" organizer-shell-links":""}`} aria-label="Event navigation">
        {role==="ORGANIZER"&&eventId?<OrganizerNav eventId={eventId} previewEnabled={previewEnabled}/>:eventId?<NavigationLink href={`/events/${eventId}`} activePaths={[`/events/${eventId}/${role==="FACILITATOR"?"field":"check-in"}`]}>{role==="FACILITATOR"?"Assigned stations":"Current mission"}</NavigationLink>:null}
        {role==="PARTICIPANT"&&eventId&&<>
          <NavigationLink href={`/events/${eventId}/agents/me`} section={`/events/${eventId}/agents/`}>My agent dossier</NavigationLink>
          <NavigationLink href={`/events/${eventId}/contact`}>Agent Contact</NavigationLink>
          <NavigationLink href={`/events/${eventId}/results`}>Amazing Race Results</NavigationLink>
        </>}
        {role==="FACILITATOR"&&eventId&&<NavigationLink href={`/events/${eventId}/people`}>Teams & agents</NavigationLink>}
        {role==="FACILITATOR"&&eventId&&<NavigationLink href={`/events/${eventId}/voting`}>Voting events</NavigationLink>}
        {role==="FACILITATOR"&&eventId&&<NavigationLink href={`/events/${eventId}/results`}>Final results</NavigationLink>}
        {eventId&&role!=="ORGANIZER"&&<NavigationLink href={`/events/${eventId}/overall`}>Team Building Overall Ranking</NavigationLink>}
        {eventId&&<NavigationLink href={`/events/${eventId}/program`}>Event Program</NavigationLink>}
        <NavigationLink href="/workspace?list=1">My events</NavigationLink>
      </nav>
      <div className="sidebar-intel-strip" aria-hidden="true">
        <img src="/theme/spy-icon-grid.png" alt="" width={280} height={210}/>
      </div>
      {role==="FACILITATOR"?<details className="staff-account"><summary aria-label="Account" title="Account"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18a7 7 0 0 1 13 0"/></svg></summary><div className="staff-account-menu"><strong>{name}</strong><Link prefetch={false} href="/account/password">Password &amp; access</Link><ScreenAwakeControl/><SignOutForm/></div></details>:<ControllerAccount className="player-account organizer-account"><summary aria-label="Account"><Avatar name={name} src={photo} size="small"/><span>Account</span></summary><div className="player-account-menu">
        <PersonName name={name} avatarUrl={photo}/>
        <span className="account-role"><RoleLabel role={role}/></span>
        {eventId&&!account?.accountSwitch&&<Link prefetch={false} href={`/events/${eventId}/switch-account`}>Switch to account</Link>}
        {!account?.accountSwitch&&<Link prefetch={false} className="account-link" href="/account/password">Password & access</Link>}
        <ScreenAwakeControl/><SignOutForm/>
      </div></ControllerAccount>}
    </aside>
    <main className="content">
      <div className="content-hud-layer" aria-hidden="true"/>
      <header>
        <div>
          <div className="eyebrow">CLASSIFIED / {roleLabel}</div>
          <h1>{title}</h1>
        </div>
        <span className="tag access-pill"><span className="status-dot" aria-hidden="true"/>ACCESS VERIFIED</span>
      </header>
      <div className="content-body">{children}</div>
    </main>
  </div></>;
}
