import { parseJsonBody as sfuBody, normalizeRoomCode as sfuCode } from '../functions/_shared/cf.ts';
import { getRoomSummary as sfuSummary } from '../functions/_shared/store.ts';
import { CORS_HEADERS, jsonResponse, type PagesContext, type PagesEnv } from '../functions/_shared/cf.ts';
import { onRequest as apiMiddleware } from '../functions/api/_middleware.ts';
import { onRequest as healthHandler } from '../functions/api/health.ts';
import { onRequestGet as turnHandler } from '../functions/api/turn.ts';
import { onRequest as saludHandler } from '../functions/api/salud.ts';
import { onRequestGet as authStatusHandler } from '../functions/api/auth/status.ts';
import { onRequestGet as authMeHandler } from '../functions/api/auth/me.ts';
import { onRequestPost as authUpdateNameHandler } from '../functions/api/auth/update-name.ts';
import { onRequestGet as authGoogleConfigHandler, onRequestPost as authGoogleLoginHandler } from '../functions/api/auth/firebase.ts';
import { onRequestPost as callsSessionHandler } from '../functions/api/calls/session.ts';
import { onRequestPost as callsTracksPostHandler, onRequestPut as callsTracksPutHandler } from '../functions/api/calls/tracks.ts';
import { onRequestPut as callsRenegotiateHandler } from '../functions/api/calls/renegotiate.ts';
import { onRequestPost as geminiSuperKeyHandler } from '../functions/api/gemini/super-key.ts';
import { onRequestGet as adminMetricsHandler } from '../functions/api/admin/metrics.ts';
import { onRequestPost as adminUserCreateHandler } from '../functions/api/admin/users/create.ts';
import { onRequestPost as adminUserRoleHandler } from '../functions/api/admin/users/role.ts';
import { onRequestPost as adminRoomActionHandler } from '../functions/api/admin/rooms/[code]/action.ts';
import { onRequestGet as roomGetHandler, onRequestPost as roomPostHandler } from '../functions/api/room/[code].ts';
import { onRequest as roomWsHandler } from '../functions/api/room/[code]/ws.ts';

export { RoomDurableObject } from '../functions/durable/RoomDurableObject.ts';

interface AssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface WorkerEnv extends PagesEnv {
  ASSETS?: AssetsFetcher;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

// Video: el teléfono habla aquí y aquí se habla con Cloudflare Calls
async function sfuRoute(request: Request, env: any): Promise<Response> {
  const fail = (error: string, status: number) => jsonResponse({ ok: false, error }, status);
  const id = String(env.CLOUDFLARE_CALLS_APP_ID || '').trim();
  const secret = String(env.CLOUDFLARE_CALLS_APP_SECRET || '').trim();
  if (!id || !secret) return fail('Faltan las claves de Cloudflare Calls', 503);
  const b: any = await sfuBody(request);
  const room = sfuCode(b.roomCode || '');
  // La base y la sala se consultan al mismo tiempo (antes era una después de otra)
  const fromDb = sfuSummary(env, room).then((r: any) => r.participants as number).catch(() => 0);
  const fromRoom: Promise<number> = env.ROOM_DO
    ? (async () => {
        try {
          const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(room));
          const snap: any = await (await stub.fetch(`https://room-do/snapshot?room=${encodeURIComponent(room)}`)).json();
          return Number(snap.participants) || 0;
        } catch {
          return 0; // se usa el conteo de la base
        }
      })()
    : Promise.resolve(0);
  const people = Math.max(...(await Promise.all([fromDb, fromRoom])));
  if (people < 1) return fail('Primero entra a la sala', 403);

  const api = async (path: string, method: string, body?: unknown) => {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/apps/${id}/sessions/${path}`, {
      method,
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json: any = await res.json().catch(() => ({}));
    const bad = json.errorCode || json.tracks?.find((t: any) => t.errorCode)?.errorCode;
    if (!res.ok || bad) throw new Error(`Cloudflare Calls: ${bad || res.status}`);
    return json;
  };

  try {
    if (b.op === 'answer') {
      await api(`${encodeURIComponent(b.sessionId)}/renegotiate`, 'PUT', {
        sessionDescription: { type: 'answer', sdp: b.sdp },
      });
      return jsonResponse({ ok: true });
    }
    if (b.op !== 'join' && b.op !== 'pull') return fail('Operación desconocida', 400);
    const { sessionId } = await api('new', 'POST');
    if (b.op === 'join') {
      const tracks = Object.entries(b.mids || {})
        .filter(([, mid]) => mid != null)
        .map(([kind, mid]) => ({ location: 'local', mid, trackName: `${kind[0]}-${crypto.randomUUID()}` }));
      const out = await api(`${sessionId}/tracks/new`, 'POST', {
        sessionDescription: { type: 'offer', sdp: b.sdp },
        tracks,
      });
      return jsonResponse({
        ok: true,
        sessionId,
        ticket: tracks.map((t) => t.trackName).join('|'),
        sdp: out.sessionDescription.sdp,
      });
    }
    const out = await api(`${sessionId}/tracks/new`, 'POST', {
      tracks: String(b.ticket || '')
        .split('|')
        .filter(Boolean)
        .map((trackName) => ({ location: 'remote', sessionId: b.remoteSid, trackName })),
    });
    return jsonResponse({ ok: true, sessionId, sdp: out.sessionDescription.sdp });
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Error de video', 502);
  }
}

async function routeApi(request: Request, env: WorkerEnv, execCtx: WorkerExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  const makeCtx = <P extends Record<string, string>>(params: P, next: () => Promise<Response>): PagesContext<P> => ({
    request,
    env,
    params,
    waitUntil: (p) => execCtx.waitUntil(p),
    next,
  });

  // WebSocket upgrade route must return raw 101 response untouched
  const wsMatch = /^\/api\/room\/([^/]+)\/ws\/?$/.exec(path);
  if (wsMatch) {
    return roomWsHandler(makeCtx({ code: decodeURIComponent(wsMatch[1]) }, async () => jsonResponse({ ok: false }, 404)));
  }

  return apiMiddleware(
    makeCtx({}, async () => {
      if (path === '/api/calls/sfu' && method === 'POST') return sfuRoute(request, env);
      if (path === '/api/health') {
        const base = await healthHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
        const data: any = await base.json();
        const e: any = env;
        return jsonResponse({ ...data, calls: Boolean(e.CLOUDFLARE_CALLS_APP_ID && e.CLOUDFLARE_CALLS_APP_SECRET) });
      }
      if (path === '/api/turn' && method === 'GET') return turnHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      if (path === '/api/salud') return saludHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));

      if (path === '/api/auth/status' && method === 'GET') {
        return authStatusHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      // El acceso con correo y contraseña se retiró: solo Google.
      if (/^\/api\/auth\/(register|verify-email|resend-code|login)$/.test(path)) {
        return jsonResponse({ ok: false, error: 'Ahora se entra con Google.' }, 410);
      }
      if (path === '/api/auth/me' && method === 'GET') {
        return authMeHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/update-name' && method === 'POST') {
        return authUpdateNameHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }

      if (path === '/api/auth/firebase' && method === 'GET') {
        return authGoogleConfigHandler();
      }
      if (path === '/api/auth/firebase' && method === 'POST') {
        return authGoogleLoginHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }

      if (path === '/api/calls/session' && method === 'POST') {
        return callsSessionHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/calls/tracks' && method === 'POST') {
        return callsTracksPostHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/calls/tracks' && method === 'PUT') {
        return callsTracksPutHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/calls/renegotiate' && method === 'PUT') {
        return callsRenegotiateHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }

      if (path === '/api/gemini/super-key' && method === 'POST') {
        return geminiSuperKeyHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }

      if (path === '/api/admin/metrics' && method === 'GET') {
        return adminMetricsHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/users/create' && method === 'POST') {
        return adminUserCreateHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/users/role' && method === 'POST') {
        return adminUserRoleHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      const adminRoomMatch = /^\/api\/admin\/rooms\/([^/]+)\/action\/?$/.exec(path);
      if (adminRoomMatch && method === 'POST') {
        return adminRoomActionHandler(
          makeCtx({ code: decodeURIComponent(adminRoomMatch[1]) }, async () => jsonResponse({ ok: false }, 404)),
        );
      }

      const roomMatch = /^\/api\/room\/([^/]+)\/?$/.exec(path);
      if (roomMatch) {
        const roomParams = { code: decodeURIComponent(roomMatch[1]) };
        if (method === 'GET') return roomGetHandler(makeCtx(roomParams, async () => jsonResponse({ ok: false }, 404)));
        if (method === 'POST') return roomPostHandler(makeCtx(roomParams, async () => jsonResponse({ ok: false }, 404)));
      }

      return jsonResponse({ ok: false, error: 'Ruta API no encontrada' }, 404);
    }),
  );
}

export default {
  async fetch(request: Request, env: WorkerEnv, execCtx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      return routeApi(request, env, execCtx);
    }

    if (!env.ASSETS) {
      return new Response('ASSETS binding missing', { status: 500 });
    }

    // Serve static asset, with SPA fallback to index.html for deep room links (/sala/...)
    let assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 404 && !url.pathname.includes('.')) {
      const indexUrl = new URL('/', url.origin);
      assetRes = await env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }

    const contentType = assetRes.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      return assetRes;
    }

    const html = await assetRes.text();
    const updated = html.replaceAll('https://spacesuite.pages.dev', url.origin);
    const headers = new Headers(assetRes.headers);
    headers.delete('content-length');
    return new Response(updated, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
