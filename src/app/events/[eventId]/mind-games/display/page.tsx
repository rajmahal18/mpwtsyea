import { requireMembership } from '@/lib/auth';
import { notFound } from 'next/navigation';
import { MindGames } from '@/components/MindGames';
import '../mind.css';
export const metadata = { title: 'Mind Games display | Spy Chase' };
export default async function Display({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params,
    { user, m } = await requireMembership(eventId);
  if (m.role !== 'ORGANIZER' || m.event.archivedAt || user.accountSwitch) notFound();
  return <MindGames eventId={eventId} audience="display" />;
}
