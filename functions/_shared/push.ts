// Avisos con la app cerrada (Web Push). Las llaves se crean solas la primera vez y se guardan en D1.
import { PASS_PEERS, passPeers, suitesOn } from './suites.ts';

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
  lang: 'es' | 'en';
}

export interface PushNote {
  type: 'open' | 'join' | 'chat';
  title: string;
  body: string;
  url: string;
  tag: string;
}

const TRIAL_MS = 7 * 24 * 60 * 60 * 1000;
// Solo se envía a los servicios de avisos de los navegadores, nunca a una dirección cualquiera
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const enc = new TextEncoder();
const b64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export function cleanSub(raw: any): PushSub | null {
  const endpoint = String(raw?.endpoint || '');
  const p256dh = String(raw?.keys?.p256dh || '');
  const auth = String(raw?.keys?.auth || '');
  if (endpoint.length > 700 || !/^[\w-]{80,100}={0,2}$/.test(p256dh) || !/^[\w-]{16,32}={0,2}$/.test(auth)) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.port || !HOSTS.test(url.hostname)) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth, lang: raw?.lang === 'en' ? 'en' : 'es' };
}

// Avisos incluidos en Suite Deluxe y en los primeros 7 días de la cuenta (con SUITES apagado, para todos)
export async function alertsAllowed(env: any, userId: string | null | undefined): Promise<boolean> {
  if (!suitesOn(env)) return true;
  if (!userId) return false;
  try {
    const user = await env.DB.prepare('SELECT role, created_at FROM users WHERE id = ?').bind(userId).first();
    if (!user) return false;
    if (user.role === 'admin' || Date.now() - Number(user.created_at || 0) < TRIAL_MS) return true;
    const peers = await passPeers(env, userId);
    return peers === null || peers >= PASS_PEERS;
  } catch {
    return true;
  }
}

export async function vapidKeys(env: any): Promise<{ publicKey: string; privateJwk: JsonWebKey } | null> {
  if (!env?.DB) return null;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS app_keys (id TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  const read = () => env.DB.prepare('SELECT value FROM app_keys WHERE id = ?').bind('vapid').first();
  let row = await read();
  if (!row) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const value = JSON.stringify({
      publicKey: b64((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
      privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
    });
    // Si dos la crean a la vez, gana la primera
    await env.DB.prepare('INSERT OR IGNORE INTO app_keys (id, value) VALUES (?, ?)').bind('vapid', value).run();
    row = await read();
  }
  return row ? JSON.parse(String(row.value)) : null;
}

async function hkdf(salt: Uint8Array, ikm: ArrayBuffer | Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, bytes * 8);
  return new Uint8Array(bits);
}

// Cifrado del aviso (RFC 8291): solo el teléfono destino puede leerlo
export async function encryptPush(sub: PushSub, text: string): Promise<Uint8Array> {
  const uaPublic = unb64(sub.p256dh);
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as any, pair.privateKey, 256);
  const ikm = await hkdf(unb64(sub.auth), secret, join(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, key, join(enc.encode(text), new Uint8Array([2])) as BufferSource),
  );
  return join(salt, new Uint8Array([0, 0, 16, 0, asPublic.length]), asPublic, sealed);
}

// Devuelve false cuando el teléfono ya no existe y hay que olvidarlo
export async function sendPush(env: any, sub: PushSub, note: PushNote): Promise<boolean> {
  const keys = await vapidKeys(env);
  if (!keys) return true;
  const head = b64(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64(
    enc.encode(
      JSON.stringify({
        aud: new URL(sub.endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: 'https://github.com/s-p-a-c-e-s-u-i-t-e-app',
      }),
    ),
  );
  const signer = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, enc.encode(`${head}.${claims}`));
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${head}.${claims}.${b64(signature)}, k=${keys.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // Un aviso de sala viejo ya no sirve: se descarta a los 10 minutos
      TTL: '600',
      Urgency: 'high',
    },
    body: (await encryptPush(sub, JSON.stringify(note))) as BodyInit,
    signal: AbortSignal.timeout(5000),
  });
  return res.status !== 404 && res.status !== 410;
}
