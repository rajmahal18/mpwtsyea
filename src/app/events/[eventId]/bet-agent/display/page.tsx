import { requireMembership } from '@/lib/auth';
import { notFound } from 'next/navigation';
import { BetGames } from '@/components/BetGames';
import '../../mind-games/mind.css';
import '../bet.css';
export const metadata = { title: 'Bet on Your Agent display | Spy Chase' };
export default async function Display({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params,
    { user, m } = await requireMembership(eventId);
  if (m.role !== 'ORGANIZER' || m.event.archivedAt || user.accountSwitch) notFound();
  return <BetGames eventId={eventId} audience="display" />;
}
