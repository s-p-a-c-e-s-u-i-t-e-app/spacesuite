import { jsonResponse, type PagesContext } from '../_shared/cf.ts';

const STUN = { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] };
const METERED_URLS = [
  'turn:global.relay.metered.ca:80',
  'turn:global.relay.metered.ca:80?transport=tcp',
  'turn:global.relay.metered.ca:443',
  'turns:global.relay.metered.ca:443?transport=tcp',
];

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const username = text(context.env.TURN_USERNAME);
  const credential = text(context.env.TURN_CREDENTIAL);
  const custom = text(context.env.TURN_URLS).split(',').map((u) => u.trim()).filter(Boolean);
  const turn = Boolean(username && credential);
  return jsonResponse({
    ok: true,
    turn,
    iceServers: turn ? [STUN, { urls: custom.length ? custom : METERED_URLS, username, credential }] : [STUN],
  });
}
