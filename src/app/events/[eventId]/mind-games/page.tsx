import { requireMembership } from '@/lib/auth';
import { notFound, redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { MindGames } from '@/components/MindGames';
import './mind.css';

export const metadata = { title: 'Operation: Mind Games | Spy Chase' };
export default async function MindPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params,
    { user, m } = await requireMembership(eventId);
  if ((user.accountSwitch && m.role === 'ORGANIZER') || m.event.archivedAt || !['PARTICIPANT', 'ORGANIZER'].includes(m.role))
    notFound();
  if (m.role === 'PARTICIPANT' && m.event.participantMode !== 'MIND') redirect('/events/' + eventId);
  return (
    <Shell eventId={eventId} title="Operation: Mind Games" role={m.role} name={user.name}>
      <MindGames eventId={eventId} audience={m.role === 'ORGANIZER' ? 'admin' : 'player'} />
    </Shell>
  );
}
