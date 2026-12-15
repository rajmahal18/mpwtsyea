import { requireMembership } from '@/lib/auth';
import { notFound, redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import {eventModeStatus} from '@/server/event-mode';
import { BetGames } from '@/components/BetGames';
import '../mind-games/mind.css';
import './bet.css';

export const metadata = { title: 'Operation: Bet on Your Agent | Spy Chase' };
export default async function BetPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params,
    { user, m } = await requireMembership(eventId);
  if (
    (user.accountSwitch && m.role === 'ORGANIZER') ||
    m.event.archivedAt ||
    !['PARTICIPANT', 'FACILITATOR', 'ORGANIZER'].includes(m.role)
  )
    notFound();
  if(m.role!=='ORGANIZER'){
    const status=await eventModeStatus(user.id,eventId);
    if(status.destination!==`/events/${eventId}/bet-agent`)redirect(`/events/${eventId}`);
  }
  return (
    <Shell eventId={eventId} title="Operation: Bet on Your Agent" role={m.role} name={user.name}>
      <BetGames eventId={eventId} audience={m.role === 'ORGANIZER' ? 'admin' : 'player'} />
    </Shell>
  );
}
