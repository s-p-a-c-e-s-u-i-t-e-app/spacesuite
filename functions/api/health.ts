import { jsonResponse, MAX_ROOM_PARTICIPANTS, type PagesContext } from '../_shared/cf.ts';
import { getActiveRoomsCount } from '../_shared/store.ts';

export async function onRequest(context: PagesContext): Promise<Response> {
  const activeRooms = await getActiveRoomsCount(context.env);
  return jsonResponse({
    ok: true,
    status: 'ok',
    runtime: 'cloudflare-pages',
    storage: (context.env.DB || context.env.D1) ? 'd1' : 'memory',
    activeRooms,
    turn: Boolean(
      (context.env.TURN_USERNAME && context.env.TURN_CREDENTIAL) ||
      (context.env.CLOUDFLARE_TURN_TOKEN_ID && context.env.CLOUDFLARE_TURN_API_TOKEN) ||
      (context.env.METERED_DOMAIN && (context.env.METERED_SECRET_KEY || (context.env as any).METERED_SECRET))
    ),
    maxParticipants: MAX_ROOM_PARTICIPANTS,
    timestamp: Date.now(),
  });
}
