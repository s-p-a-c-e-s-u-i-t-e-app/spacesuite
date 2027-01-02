export interface D1PreparedStatement {
  bind(...values: Array<string | number | null>): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: Record<string, unknown>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<Array<D1Result<T>>>;
  exec(query: string): Promise<unknown>;
}

export interface DurableObjectId {
  toString(): string;
}

export interface DurableObjectStub {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}

export interface PagesEnv {
  DB?: D1Database;
  D1?: D1Database;
  ROOM_DO?: DurableObjectNamespace;
  CLOUDFLARE_CALLS_APP_ID?: string;
  CLOUDFLARE_CALLS_APP_SECRET?: string;
  AUTH_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_NAME?: string;
  ADMIN_SETUP_KEY?: string;
  [key: string]: unknown;
}

export interface PagesContext<Params = Record<string, string>> {
  request: Request;
  env: PagesEnv;
  params: Params;
  waitUntil?: (promise: Promise<unknown>) => void;
  next: () => Promise<Response>;
}

export const MAX_ROOM_PARTICIPANTS = 50;

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Room-Code, X-Peer-Id, X-Client-Id',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

export async function parseJsonBody<T extends Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

export function normalizeRoomCode(raw: string): string {
  let value = String(raw || '').trim();
  if (value.includes('room=')) {
    const m = /[?&#]room=([^&#]+)/i.exec(value);
    if (m && m[1]) {
      try {
        value = decodeURIComponent(m[1]);
      } catch {
        value = m[1];
      }
    }
  }
  const cleaned = value
    .trim()
    .toUpperCase()
    .replace(/^HTTPS?:\/\/[^/]+\/?/i, '')
    .replace(/^\/?SALA\//i, '')
    .replace(/^SS-SALA-/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return cleaned || 'ORBIT6';
}

export type PeerRole = 'host' | 'guest';

export interface PublishedTrackRef {
  sessionId: string;
  trackName: string;
  kind: 'video' | 'audio';
}

export interface PeerInfo {
  status?: string;
  // Redes que la persona decidió mostrar en su video
  socials?: Record<string, string>;
  // El anfitrión bloqueó su micrófono / le pidió encender la cámara
  micHeld?: boolean;
  camAsked?: boolean;
  peerId: string;
  clientId: string;
  name: string;
  initial: string;
  role: PeerRole;
  micOn: boolean;
  micLocked: boolean;
  camOn: boolean;
  isEmitter: boolean;
  handRaised: boolean;
  screenSharing: boolean;
  speaking: boolean;
  callsSessionId?: string | null;
  camTrackName?: string | null;
  // Ausente: la app quedó en segundo plano o perdió señal; el cuadro se queda unos minutos
  away?: boolean;
  awayAt?: number;
  joinedAt: number;
}

export interface WaitingGuest {
  peerId: string;
  clientId: string;
  name: string;
  initial: string;
  micOn?: boolean;
  camOn?: boolean;
  requestedAt: number;
}

export interface SuiteProfile {
  title?: string;
  description?: string;
  coverImage?: string;
  coverVideo?: string;
  updatedBy?: string;
  updatedAt?: number;
}

export interface RoomPollOption {
  id: string;
  label: string;
  votes: string[];
}

export interface RoomInteractiveState {
  mood?: 'cosmos' | 'emerald' | 'amber' | 'indigo' | null;
  suiteProfile?: SuiteProfile | null;
  card?: {
    id: string;
    category: string;
    prompt: string;
    byName: string;
  } | null;
  poll?: {
    id: string;
    question: string;
    options: RoomPollOption[];
    byName: string;
  } | null;
  timer?: {
    endsAt: number;
    label: string;
    byName: string;
  } | null;
}

export type BroadcastStatus = 'idle' | 'preparing' | 'live';
export type BroadcastSourceType = 'none' | 'screen' | 'media';

export interface RoomBroadcastState {
  emitterPeerId: string | null;
  emitterName: string | null;
  status: BroadcastStatus;
  sourceType: BroadcastSourceType;
  mediaTitle?: string | null;
  callsSessionId?: string | null;
  videoTrackName?: string | null;
  audioTrackName?: string | null;
  updatedAt: number;
}

export interface RoomMeta {
  cap?: number;
  code: string;
  pass?: string;
  // Clave temporal de invitación (anfitrión con plan); caduca a las 8 h. No se envía a los invitados.
  guestPass?: string;
  guestPassExpiresAt?: number;
  locked: boolean;
  waitingRoom: boolean;
  // Pausa con anuncio y audio de la sala apagado
  pause?: boolean;
  audioOff?: boolean;
  hostId: string | null;
  startedAt: number;
  spotlightPeerId: string | null;
  emitterPeerId: string | null;
  broadcast: RoomBroadcastState;
  suiteProfile?: SuiteProfile | null;
  interactive?: RoomInteractiveState;
  mode?: 'normal' | 'broadcast';
}

export interface ChatMedia {
  kind: 'photo' | 'video' | 'note';
  mime: string;
  dur: number;
}

export interface ChatMessage {
  media?: ChatMedia;
  id: string;
  roomCode: string;
  fromPeerId: string;
  fromName: string;
  toPeerId?: string | null;
  text: string;
  timestamp: number;
  replyTo?: { id: string; name: string; text: string } | null;
  deleted?: boolean;
  reactions?: Record<string, string[]>;
  seenBy?: string[];
}

export interface WaveEvent {
  id: string;
  fromPeerId: string;
  fromName: string;
  toPeerId?: string | null;
  timestamp: number;
}

export function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'S';
}
