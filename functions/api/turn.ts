import { jsonResponse, type PagesContext } from '../_shared/cf.ts';

const STUN = {
  urls: [
    'stun:stun.cloudflare.com:3478',
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
  ],
};
const METERED_URLS = [
  'turn:global.relay.metered.ca:80',
  'turn:global.relay.metered.ca:80?transport=tcp',
  'turn:global.relay.metered.ca:443',
  'turns:global.relay.metered.ca:443?transport=tcp',
];

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function meteredHost(value: string): string {
  const host = value.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
  if (!host) return '';
  const full = host.includes('.') ? host : `${host}.metered.live`;
  return /^[a-z0-9-]+\.metered\.live$/.test(full) ? full : '';
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const env = context.env as Record<string, unknown>;
  const username = text(env.TURN_USERNAME);
  const credential = text(env.TURN_CREDENTIAL);
  const custom = text(env.TURN_URLS).split(',').map((u) => u.trim()).filter(Boolean);

  let cred: { username: string; credential: string } | null = username && credential ? { username, credential } : null;
  let cfIceServers: Array<Record<string, unknown>> | null = null;

  if (!cred) {
    const cfTokenId = text(env.CLOUDFLARE_TURN_TOKEN_ID);
    const cfApiToken = text(env.CLOUDFLARE_TURN_API_TOKEN);
    if (cfTokenId && cfApiToken) {
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl: 86400 }),
          },
        );
        const json = (await res.json()) as { iceServers?: Array<Record<string, unknown>> };
        if (res.ok && Array.isArray(json?.iceServers) && json.iceServers.length > 0) {
          cfIceServers = json.iceServers;
        }
      } catch {
        // Cloudflare TURN fallback
      }
    }
  }

  if (!cred && !cfIceServers) {
    const host = meteredHost(text(env.METERED_DOMAIN));
    const secret = text(env.METERED_SECRET_KEY) || text(env.METERED_SECRET);
    if (host && secret) {
      try {
        const res = await fetch(`https://${host}/api/v1/turn/credential?secretKey=${encodeURIComponent(secret)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiryInSeconds: 86400, label: 'spacesuite' }),
        });
        const json = (await res.json()) as { username?: string; password?: string };
        if (json?.username && json?.password) {
          cred = { username: json.username, credential: json.password };
        }
      } catch {
        // Metered error fallback
      }
    }
  }

  const turn = Boolean(cred || cfIceServers);
  const iceServers = cfIceServers
    ? [STUN, ...cfIceServers]
    : cred
      ? [STUN, { urls: custom.length ? custom : METERED_URLS, username: cred.username, credential: cred.credential }]
      : [STUN];

  return jsonResponse({
    ok: true,
    turn,
    iceServers,
  });
}
