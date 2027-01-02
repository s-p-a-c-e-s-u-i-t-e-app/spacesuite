import { parseJsonBody as sfuBody, normalizeRoomCode as sfuCode } from '../functions/_shared/cf.ts';
import { verifyAuthToken } from '../functions/_shared/store.ts';
import { CORS_HEADERS, jsonResponse, type PagesContext, type PagesEnv } from '../functions/_shared/cf.ts';
import { onRequest as apiMiddleware } from '../functions/api/_middleware.ts';
import { onRequest as menHandler } from '../functions/api/men.ts';
import { onRequest as healthHandler } from '../functions/api/health.ts';
import { onRequestPost as turnHandler } from '../functions/api/turn.ts';
import { onRequest as saludHandler } from '../functions/api/salud.ts';
import { onRequestGet as authStatusHandler } from '../functions/api/auth/status.ts';
import { onRequestGet as authMeHandler } from '../functions/api/auth/me.ts';
import { onRequestPost as authUpdateNameHandler } from '../functions/api/auth/update-name.ts';
import { onRequestGet as zoneGetHandler, onRequestPost as zonePostHandler } from '../functions/api/auth/zone.ts';
import { onRequestGet as socialsGetHandler, onRequestPost as socialsPostHandler } from '../functions/api/auth/socials.ts';
import { onRequestGet as adminUsageHandler } from '../functions/api/admin/usage.ts';
import { onRequestPost as adminLaunchMailHandler } from '../functions/api/admin/launch-mail.ts';
import { onRequestPost as emailCodeHandler } from '../functions/api/auth/email-code.ts';
import { extraAuth } from '../functions/api/auth/extra.ts';
import { onRequestGet as authGoogleConfigHandler, onRequestPost as authGoogleLoginHandler } from '../functions/api/auth/firebase.ts';
import { onRequestPost as geminiSuperKeyHandler, onRequestGet as geminiSuperKeyCheck } from '../functions/api/gemini/super-key.ts';
import { onRequestGet as adminMetricsHandler } from '../functions/api/admin/metrics.ts';
import { onRequestPost as adminUserCreateHandler } from '../functions/api/admin/users/create.ts';
import { onRequestPost as adminUserRoleHandler } from '../functions/api/admin/users/role.ts';
import { onRequestGet as plansHandler } from '../functions/api/plans.ts';
import { onRequestPost as adminUserPassHandler } from '../functions/api/admin/users/pass.ts';
import { onRequestGet as adminReportsHandler, onRequestPost as adminReportActionHandler } from '../functions/api/admin/reports.ts';
import { onRequestGet as adminControlHandler, onRequestPost as adminControlActionHandler } from '../functions/api/admin/control.ts';
import { onRequestPost as adminRoomActionHandler } from '../functions/api/admin/rooms/[code]/action.ts';
import { onRequest as roomWsHandler } from '../functions/api/room/[code]/ws.ts';

import { onRequestGet as adminShareHandler, onRequestPost as adminShareActionHandler } from '../functions/api/admin/share-photos.ts';
import { vapidKeys } from '../functions/_shared/push.ts';
import { activeShareId, sharePhotoResponse } from '../functions/_shared/share-photos.ts';

import { pickSlot, slotImageResponse } from '../functions/_shared/share-slots.ts';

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

type VideoWho = { peerId: string; clientId: string; op: string; sid: string; ticket: string };

// La única sala que vale es la sala en vivo
async function videoAccess(env: any, room: string, who: VideoWho): Promise<'ok' | 'no' | 'busy'> {
  if (!env.ROOM_DO || !room) return 'no';
  try {
    const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(room));
    const res = await stub.fetch(`https://room-do/video-access?room=${encodeURIComponent(room)}`, {
      method: 'POST',
      body: JSON.stringify(who),
    });
    const { access }: any = await res.json();
    return access === 'ok' || access === 'busy' ? access : 'no';
  } catch {
    return 'no';
  }
}

// KI: con sesión de Google o estando dentro de una sala, y con tope por minuto
const superKeyUse = new Map<string, { since: number; count: number }>();

async function superKeyDenied(request: Request, env: any): Promise<Response | null> {
  const deny = (reply: string, status: number) => jsonResponse({ ok: false, error: reply, reply }, status);
  const header = request.headers.get('Authorization') || '';
  let who = '';
  try {
    const user = header.startsWith('Bearer ') ? await verifyAuthToken(env, header.slice(7).trim()) : null;
    if (user?.verified) who = `u:${user.id}`;
  } catch {
    // sin sesión válida: se revisa la sala
  }
  if (!who) {
    const peerId = request.headers.get('X-Peer-Id') || '';
    const access = await videoAccess(env, sfuCode(request.headers.get('X-Room-Code') || ''), {
      peerId,
      clientId: request.headers.get('X-Client-Id') || '',
      op: 'join',
      sid: '',
      ticket: '',
    });
    if (access === 'ok') who = `p:${peerId}`;
  }
  if (!who) return deny('Para usar KI entra con Google o espera a que te admitan en la sala.', 401);
  const now = Date.now();
  let use = superKeyUse.get(who);
  if (!use || now - use.since > 60000) use = { since: now, count: 0 };
  use.count++;
  superKeyUse.set(who, use);
  return use.count > 15 ? deny('Vas muy rápido. Espera un minuto y vuelve a escribirme.', 429) : null;
}

// Video: el teléfono habla aquí y aquí se habla con Cloudflare Calls
async function sfuRoute(request: Request, env: any): Promise<Response> {
  const fail = (error: string, status: number) => jsonResponse({ ok: false, error }, status);
  const id = String(env.CLOUDFLARE_CALLS_APP_ID || '').trim();
  const secret = String(env.CLOUDFLARE_CALLS_APP_SECRET || '').trim();
  if (!id || !secret) return fail('Faltan las claves de Cloudflare Calls', 503);
  const b: any = await sfuBody(request);
  // Solo quien está dentro de la sala (con su llave de sesión) puede usar el video
  const room = sfuCode(b.roomCode || '');
  const who = {
    peerId: String(b.peerId || ''),
    clientId: String(b.clientId || ''),
    op: String(b.op || ''),
    sid: String(b.op === 'pull' ? b.remoteSid || '' : b.sessionId || ''),
    ticket: String(b.ticket || ''),
  };
  if (!who.peerId || !who.clientId) return fail('Primero entra a la sala', 403);
  const access = await videoAccess(env, room, who);
  if (access === 'busy') return fail('Demasiados intentos de video. Espera un momento.', 429);
  if (access !== 'ok') return fail('Primero entra a la sala', 403);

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
    // "Solo audio": las pistas de audio se llaman a-…
    const names = String(b.ticket || '').split('|').filter(Boolean);
    const audio = b.audioOnly ? names.filter((n) => n.startsWith('a-')) : [];
    const out = await api(`${sessionId}/tracks/new`, 'POST', {
      tracks: (audio.length ? audio : names)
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
      if (path === '/api/men' || path.startsWith('/api/men/')) {
        return menHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/health') {
        const base = await healthHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
        const data: any = await base.json();
        const e: any = env;
        return jsonResponse({ ...data, calls: Boolean(e.CLOUDFLARE_CALLS_APP_ID && e.CLOUDFLARE_CALLS_APP_SECRET) });
      }
      if (path === '/api/turn' && method === 'POST') {
        // El relevo de video cuesta: solo se entrega a quien está dentro de una sala
        const b: any = await sfuBody(request);
        const access = await videoAccess(env, sfuCode(b.roomCode || ''), {
          peerId: String(b.peerId || ''),
          clientId: String(b.clientId || ''),
          op: 'join',
          sid: '',
          ticket: '',
        });
        if (access !== 'ok') return jsonResponse({ ok: false, error: 'Primero entra a la sala' }, access === 'busy' ? 429 : 403);
        return turnHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/salud') return saludHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));

      if (path === '/api/auth/status' && method === 'GET') {
        return authStatusHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/email-code' && method === 'POST') {
        return emailCodeHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      const extra = await extraAuth(env as any, request);
      if (extra) return extra;
      // El acceso con correo y contraseña se retiró.
      if (/^\/api\/auth\/(register|verify-email|resend-code|login)$/.test(path)) {
        return jsonResponse({ ok: false, error: 'Ese acceso ya no existe.' }, 410);
      }
      if (path === '/api/push/key' && method === 'GET') {
        const keys = await vapidKeys(env);
        return jsonResponse({ ok: Boolean(keys), key: keys?.publicKey || '' });
      }
      if (path === '/api/plans' && method === 'GET') {
        return plansHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/zone' && method === 'GET') {
        return zoneGetHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/zone' && method === 'POST') {
        return zonePostHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/socials' && method === 'GET') {
        return socialsGetHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/auth/socials' && method === 'POST') {
        return socialsPostHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/usage' && method === 'GET') {
        return adminUsageHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/launch-mail' && method === 'POST') {
        return adminLaunchMailHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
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

      if (path === '/api/gemini/super-key' && method === 'GET') {
        return geminiSuperKeyCheck(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/gemini/super-key' && method === 'POST') {
        const denied = await superKeyDenied(request, env);
        if (denied) return denied;
        return geminiSuperKeyHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }

      if (path === '/api/admin/metrics' && method === 'GET') {
        return adminMetricsHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/users/create' && method === 'POST') {
        return adminUserCreateHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/users/pass' && method === 'POST') {
        return adminUserPassHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/users/role' && method === 'POST') {
        return adminUserRoleHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/control' && method === 'GET') {
        return adminControlHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/control' && method === 'POST') {
        return adminControlActionHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/reports' && method === 'GET') {
        return adminReportsHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/reports' && method === 'POST') {
        return adminReportActionHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/share-photos' && method === 'GET') {
        return adminShareHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      if (path === '/api/admin/share-photos' && method === 'POST') {
        return adminShareActionHandler(makeCtx({}, async () => jsonResponse({ ok: false }, 404)));
      }
      // Pública: la leen WhatsApp, X y demás al armar la vista previa
      const share = /^\/api\/share\/([0-9a-f-]{36})\.jpg$/.exec(path);
      if (share && (method === 'GET' || method === 'HEAD')) return sharePhotoResponse(env, share[1]);

      const slot = /^\/api\/share\/slot\/([a-z]+)\.jpg$/.exec(path);
      if (slot && (method === 'GET' || method === 'HEAD')) return slotImageResponse(env, slot[1]);

      const adminRoomMatch = /^\/api\/admin\/rooms\/([^/]+)\/action\/?$/.exec(path);
      if (adminRoomMatch && method === 'POST') {
        return adminRoomActionHandler(
          makeCtx({ code: decodeURIComponent(adminRoomMatch[1]) }, async () => jsonResponse({ ok: false }, 404)),
        );
      }

      // La antigua sala de respaldo partía las reuniones en dos: se retiró
      if (/^\/api\/room\/[^/]+\/?$/.test(path)) {
        return jsonResponse({ ok: false, error: 'Actualiza la app para entrar a la sala.' }, 410);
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
    let page = html;
    // Portada del botón usado; si no hay, la general del dueño; si la base falla, queda la original
    const chosen = await pickSlot(env, url.searchParams.get('s')).catch(() => ({ image: null, title: '' }));
    let image = chosen.image;
    if (!image) {
      const shareId = await activeShareId(env).catch(() => null);
      if (shareId) image = `/api/share/${shareId}.jpg`;
    }
    if (image) {
      page = page.replace(
        /https:\/\/spacesuite\.pages\.dev\/assets\/brand\/lema-(enlace-1200x630|x-1200x675)\.jpg/g,
        () => url.origin + image,
      );
    }
    if (chosen.title) {
      const safe = chosen.title.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      page = page.replace(/((?:og|twitter):title" content=")[^"]*/g, (_m, head) => head + safe);
    }
    const updated = page.replaceAll('https://spacesuite.pages.dev', url.origin);
    const headers = new Headers(assetRes.headers);
    headers.delete('content-length');
    return new Response(updated, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
