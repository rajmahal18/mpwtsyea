import { gameReport } from '@/server/game-report';
import { currentUser } from '@/lib/auth';
import { isSameOrigin } from '@/lib/policy';
import { InputError } from '@/lib/validation';
import { ensure } from '@/lib/mind-games';
import { jsonRequest, privateHeaders } from '@/server/json-request';
import { joinMind, manageMind, readMind, submitMind } from '@/server/mind-games';

type Context = { params: Promise<{ eventId: string }> };
const limits = new Map<string, { until: number; count: number }>();
function limit(id: string) {
  const now = Date.now(),
    entry = limits.get(id);
  if (entry && entry.until > now) {
    ensure(++entry.count <= 30, 'Too many requests. Retry shortly.', 429);
    return;
  }
  if (limits.size >= 4096) limits.delete(limits.keys().next().value!);
  limits.set(id, { until: now + 10000, count: 1 });
}
async function handle(request: Request, { params }: Context, write: boolean) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: privateHeaders });
  try {
    const { eventId } = await params,
      url = new URL(request.url);
    const audience = url.searchParams.get('view') ?? 'player';
    ensure(audience === 'player' || audience === 'display' || audience === 'admin', 'Invalid audience.');
    if (write) {
      const origin = process.env.APP_ORIGIN;
      ensure(
        origin && isSameOrigin(request.headers.get('origin'), origin) && audience !== 'display',
        'Forbidden.',
        403,
      );
    }
    const user = await currentUser();
    ensure(
      user && (user.accountSwitch
        ? user.accountSwitch.eventId === eventId && audience === 'player'
        : !user.mustChangePassword),
      'Sign in with your own account.',
      403,
    );
    if (!write && url.searchParams.has('report')) {
      ensure(audience === 'admin', 'Organizer only.', 403);
      const data = await gameReport(
        eventId,
        user.id,
        false,
        url.searchParams.get('report')!,
        url.searchParams.get('id'),
      );
      return typeof data === 'string'
        ? new Response(data, {
            headers: {
              ...privateHeaders,
              'Content-Type': 'text/csv;charset=utf-8',
              'Content-Disposition': 'attachment; filename="mind-results.csv"',
            },
          })
        : reply(data);
    }
    if (!write) return reply(await readMind(eventId, user.id, audience, url.searchParams.get('known')));
    limit(user.id);
    const body = await jsonRequest(request, audience === 'admin' ? 524288 : 2048);
    ensure(body && typeof body === 'object' && !Array.isArray(body), 'Invalid request.');
    const command = body as Record<string, unknown>;
    if (audience === 'admin') return reply(await manageMind(eventId, user.id, command));
    if(command.action==='join')return reply(await joinMind(eventId,user.id,command));
    ensure(command.action === 'submit', 'Participant submission only.', 403);
    return reply(await submitMind(eventId, user.id, command));
  } catch (err) {
    return err instanceof InputError
      ? reply({ error: err.message }, err.status)
      : reply({ error: 'Unable to synchronize. Retry shortly.' }, 503);
  }
}
export const GET = (req: Request, ctx: Context) => handle(req, ctx, false);
export const POST = (req: Request, ctx: Context) => handle(req, ctx, true);
