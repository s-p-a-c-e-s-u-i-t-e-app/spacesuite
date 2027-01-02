import { cleanSocials } from '../_shared/socials.ts';
import {
  getInitial,
  MAX_ROOM_PARTICIPANTS,
  normalizeRoomCode,
  type ChatMessage,
  type ChatMedia,
  type PeerInfo,
  type RoomBroadcastState,
  type RoomInteractiveState,
  type RoomMeta,
  type WaitingGuest,
} from '../_shared/cf.ts';
import { trackRoom, type OpenLog } from '../_shared/room-log.ts';
import { closeUsage, openUsage } from '../_shared/usage.ts';
import { canUseVideo } from '../_shared/video-access.ts';
import { FREE_MS, FREE_PEERS, FREE_WARN_MS, PASS_PEERS, passPeers, suitesOn, isAdminUser, OWNER_PEERS } from '../_shared/suites.ts';
import { alertsAllowed, cleanSub, sendPush, type PushNote, type PushSub } from '../_shared/push.ts';
import { fileReport, isBanned, REPORT_REASONS } from '../_shared/reports.ts';
import { addAuditEvent, findSuiteOwnerId, verifyAuthToken } from '../_shared/store.ts';

// Tope de peticiones de video por persona cada minuto (una sala llena usa mucho menos)
const VIDEO_CALLS_PER_MINUTE = 240;

const BANNED_MESSAGE = 'Tu acceso a spaceSUITE fue suspendido.';

interface StoredRoomSnapshot {
  meta: RoomMeta;
  peers: PeerInfo[];
  waiting: WaitingGuest[];
  messages: ChatMessage[];
  blockedClientIds: string[];
  admittedClientIds: string[];
  // Se guardan por teléfono para que recargar no quite el bloqueo ni la petición
  heldClientIds?: string[];
  askedCamClientIds?: string[];
  // Mandados a sala de espera: esperan aunque la entrada sea directa o recarguen
  benchedClientIds?: string[];
  // Dueño original de la sala: si regresa, recupera el mando aunque otro lo haya tomado
  hostClientId?: string | null;
  // Cuenta de Google dueña de la sala: nadie más puede tomar el mando
  ownerUserId?: string | null;
  // Cuenta de quien entró con Google (por teléfono). No se envía a nadie; sirve para vetar
  accounts?: Record<string, string>;
  // Redes visibles por persona; se guardan aparte para no perderlas en la sala de espera
  socials?: Record<string, Record<string, string>>;
  // Inicio de la reunión (para los 20 min de Suite One) y si ya se avisó
  meetingAt?: number;
  warned?: boolean;
  // Anotación abierta en el historial de salas
  log?: OpenLog | null;
  ended: boolean;
}

function defaultBroadcast(): RoomBroadcastState {
  return {
    emitterPeerId: null,
    emitterName: null,
    status: 'idle',
    sourceType: 'none',
    mediaTitle: null,
    callsSessionId: null,
    videoTrackName: null,
    audioTrackName: null,
    updatedAt: Date.now(),
  };
}

interface CloudflareWebSocket extends WebSocket {
  accept?: () => void;
}

interface DurableObjectStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(time: number): Promise<void>;
}

interface DurableObjectState {
  storage: DurableObjectStorage;
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}

// El clientId es la llave de sesión de cada persona: no se envía a nadie
const hideKeys = (key: string, value: unknown) => (key === 'clientId' || key === 'guestPass' ? '' : value);

// Lo que ve cada persona de la sala: nunca la clave de la cuenta del anfitrión ni la clave temporal
// (la clave temporal solo la recibe el anfitrión con "room:key")
const publicMeta = (meta: RoomMeta): RoomMeta => ({ ...meta, pass: undefined, guestPass: undefined });

// Clave temporal de invitación: 8 horas; caracteres sin confusiones (sin 0, O, 1, I, L)
const GUEST_PASS_MS = 8 * 60 * 60 * 1000;
const GUEST_PASS_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

type SocketMeta = { peerId: string; status: 'active' | 'waiting'; seen?: number };

// Cada celular manda "ping" cada 8 s. Si pasa este tiempo sin saber de él
// (se apagó, perdió señal), se le saca de la sala para que nadie vea un "fantasma".
const GHOST_AFTER_MS = 35000;
const SWEEP_EVERY_MS = 10000;
// Quien se va sin despedirse (segundo plano, sin señal) queda "ausente" este tiempo antes de salir de verdad
const AWAY_GRACE_MS = 90000;

type HibernatableSocket = WebSocket & {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
};

export class RoomDurableObject {
  private uploads = new Map<string, { peerId: string; next: number; total: number; at: number; to: string | null; replyTo: string | null; media: ChatMedia }>();
  private budget = new Map<string, { since: number; bytes: number }>();
  private ctx: DurableObjectState;
  private state: StoredRoomSnapshot | null = null;
  private videoUse = new Map<string, { since: number; count: number }>();
  // Para no repetir el aviso cuando alguien recarga o pierde señal
  private joinNoted = new Map<string, number>();

  private env: any;
  private liveSig: string | null = null;
  private liveReady = false;

  constructor(ctx: DurableObjectState, env?: unknown) {
    this.ctx = ctx;
    this.env = env;
  }

  // Resumen de la sala para Administración. Solo se escribe cuando algo cambia.
  private async publishLive(): Promise<void> {
    const room = this.state;
    const db = this.env?.DB;
    if (!room || !db) return;
    const empty = room.ended || (room.peers.length === 0 && room.waiting.length === 0);
    const summary = {
      code: room.meta.code,
      participants: room.peers.length,
      waiting: room.waiting.length,
      locked: room.meta.locked,
      waitingRoom: room.meta.waitingRoom,
      hasPass: Boolean(room.meta.pass),
      startedAt: room.meta.startedAt,
      hostName: room.peers.find((p) => p.peerId === room.meta.hostId)?.name || 'Sin anfitrión',
      people: room.peers.map((p) => ({ name: p.name, role: p.role, account: Boolean(room.accounts?.[p.clientId]) })),
    };
    const sig = empty ? '' : JSON.stringify(summary);
    if (sig === this.liveSig) return;
    try {
      if (!this.liveReady) {
        await db.prepare('CREATE TABLE IF NOT EXISTS live_rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
        this.liveReady = true;
      }
      if (empty) {
        await db.prepare('DELETE FROM live_rooms WHERE code = ?').bind(room.meta.code).run();
      } else {
        await db
          .prepare('INSERT OR REPLACE INTO live_rooms (code, data, updated_at) VALUES (?, ?, ?)')
          .bind(room.meta.code, JSON.stringify({ ...summary, messagesCount: room.messages.length }), Date.now())
          .run();
      }
      this.liveSig = sig;
    } catch {
      // Administración es secundaria: la sala sigue funcionando
    }
  }

  private async subs(): Promise<Record<string, PushSub>> {
    return (await this.ctx.storage.get<Record<string, PushSub>>('subs')) || {};
  }

  // Campana: guarda el teléfono de quien pidió avisos de esta sala
  private async saveSub(clientId: string, sub: PushSub | null): Promise<void> {
    const all = await this.subs();
    // Un teléfono cuenta una sola vez aunque cambie de identificador
    for (const [id, s] of Object.entries(all)) if (id === clientId || s.endpoint === sub?.endpoint) delete all[id];
    if (sub) all[clientId] = sub;
    const ids = Object.keys(all);
    // Tope por sala: sale el más antiguo, pero nunca el dueño
    const hostId = this.state?.hostClientId;
    for (const id of ids.filter((i) => i !== hostId).slice(0, Math.max(0, ids.length - 40))) delete all[id];
    await this.ctx.storage.put('subs', all);
  }

  // Los avisos van aparte: la sala nunca espera por ellos
  private alert(targets: string[], note: (en: boolean) => PushNote): void {
    void this.sendAlerts(targets, note).catch(() => {});
  }

  private async sendAlerts(targets: string[], note: (en: boolean) => PushNote): Promise<void> {
    const room = await this.loadState();
    const all = await this.subs();
    const list = targets.filter((id) => all[id]);
    if (!list.length || !(await alertsAllowed(this.env, room.ownerUserId))) return;
    const gone: string[] = [];
    await Promise.all(
      list.map(async (id) => {
        const sub = all[id];
        const ok = await sendPush(this.env, sub, note(sub.lang === 'en')).catch(() => true);
        if (!ok) gone.push(id);
      }),
    );
    for (const id of gone) await this.saveSub(id, null);
  }

  // "Alguien entró" o "quiere entrar": solo al dueño de la sala
  private alertHost(room: StoredRoomSnapshot, clientId: string, name: string, waiting: boolean): void {
    const host = room.hostClientId;
    if (!host || host === clientId || Date.now() - (this.joinNoted.get(clientId + waiting) || 0) < 3 * 60_000) return;
    this.joinNoted.set(clientId + waiting, Date.now());
    const code = room.meta.code;
    this.alert([host], (en) => ({
      type: 'join',
      title: waiting ? (en ? 'Someone wants to join' : 'Quieren entrar a tu sala') : en ? 'Someone joined' : 'Alguien entró a tu sala',
      body: waiting ? (en ? `${name} is in the waiting room` : `${name} está en la sala de espera`) : en ? `${name} is now inside` : `${name} ya está dentro`,
      url: `/?room=${encodeURIComponent(code)}`,
      tag: `ss-join-${code}`,
    }));
  }

  // Mensaje nuevo: a quien tiene la app cerrada o en segundo plano. No lleva el texto del mensaje.
  private alertChat(room: StoredRoomSnapshot, msg: ChatMessage): void {
    const sender = room.peers.find((p) => p.peerId === msg.fromPeerId);
    const targets = room.peers
      .filter((p) => p.away && p.peerId !== msg.fromPeerId && (!msg.toPeerId || p.peerId === msg.toPeerId))
      .map((p) => p.clientId);
    // El dueño que ya salió por inactividad también se entera de lo que llega a la sala
    const host = room.hostClientId;
    if (!msg.toPeerId && host && host !== sender?.clientId && !room.peers.some((p) => p.clientId === host)) targets.push(host);
    const code = room.meta.code;
    this.alert(targets, (en) => ({
      type: 'chat',
      title: en ? `${msg.fromName} sent a message` : `${msg.fromName} te escribió`,
      body: msg.media ? (en ? 'New photo or video' : msg.text) : en ? 'New message in your room' : 'Mensaje nuevo en la sala',
      url: `/?room=${encodeURIComponent(code)}&open=chat`,
      tag: `ss-chat-${code}`,
    }));
  }

  // "La sala se abrió": a quienes ya estuvieron y activaron la campana
  private async alertOpen(room: StoredRoomSnapshot, hostClientId: string, hostName: string): Promise<void> {
    const last = (await this.ctx.storage.get<number>('openedAt')) || 0;
    if (Date.now() - last < 10 * 60_000) return;
    await this.ctx.storage.put('openedAt', Date.now());
    const out = [hostClientId, ...room.blockedClientIds, ...(room.benchedClientIds || [])];
    const code = room.meta.code;
    this.alert(
      Object.keys(await this.subs()).filter((id) => !out.includes(id)),
      (en) => ({
        type: 'open',
        title: en ? 'The room is open' : 'La sala se abrió',
        body: en ? `${hostName} opened their room. Tap to join.` : `${hostName} abrió su sala. Toca para entrar.`,
        url: `/?room=${encodeURIComponent(code)}`,
        tag: `ss-open-${code}`,
      }),
    );
  }

  // Cuántas personas caben según la Suite del dueño
  private async capacity(room: StoredRoomSnapshot): Promise<number> {
    // El dueño de la app (administrador) no tiene tope en sus salas
    if (await isAdminUser(this.env, room.ownerUserId)) return OWNER_PEERS;
    if (!suitesOn(this.env)) return MAX_ROOM_PARTICIPANTS;
    const peers = await passPeers(this.env, room.ownerUserId);
    return peers === null ? PASS_PEERS : peers || FREE_PEERS;
  }

  private fullMessage(cap: number): string {
    return cap === FREE_PEERS
      ? `Suite One es para ${cap} personas y ya está llena.`
      : `La sala alcanzó el límite máximo de ${cap} participantes.`;
  }

  // Suite One: aviso a los 17 minutos y cierre a los 20
  private async freeClock(): Promise<void> {
    if (!suitesOn(this.env)) return;
    const room = await this.loadState();
    if (room.ended || !room.peers.length || !room.meetingAt) return;
    const age = Date.now() - room.meetingAt;
    if (age < FREE_WARN_MS || (age < FREE_MS && room.warned)) return;
    if ((await passPeers(this.env, room.ownerUserId)) !== 0) return;
    // Si el pase venció a media reunión, primero se avisa y se dan 3 minutos
    if (age >= FREE_MS && !room.warned) room.meetingAt = Date.now() - FREE_WARN_MS;
    if (age >= FREE_MS && room.warned) {
      this.endRoom(room, 'Terminaron los 20 minutos de Suite One. Puedes abrir otra.');
    } else {
      room.warned = true;
      this.broadcastAll({ type: 'suite:aviso', message: 'Quedan 3 minutos de tu Suite One.' });
    }
    await this.saveState();
  }

  // Órdenes desde Administración (solo llegan desde el propio servidor)
  private async adminAction(action: string, value: boolean): Promise<boolean> {
    const room = await this.loadState();
    if (room.ended || (room.peers.length === 0 && room.waiting.length === 0)) {
      this.liveSig = null;
      await this.publishLive();
      return false;
    }
    if (action === 'lock') room.meta.locked = value;
    else if (action === 'waitingRoom') room.meta.waitingRoom = value;
    else if (action === 'muteAll') {
      for (const p of room.peers) if (p.role !== 'host') this.holdMic(room, p, true);
      for (const p of room.peers) p.micOn = false;
      this.broadcastAll({ type: 'host:mute', byName: 'Administración' });
    } else if (action === 'endRoom') {
      this.endRoom(room, 'La sala fue cerrada por el administrador.');
    }
    await this.saveState();
    this.broadcastState();
    return true;
  }

  // Veto desde Administración: sale de la sala en ese momento
  private async removeBanned(clientId: string, userId: string | null): Promise<void> {
    const room = await this.loadState();
    const out = [...room.peers, ...room.waiting].filter(
      (p) => p.clientId === clientId || (userId && room.accounts?.[p.clientId] === userId),
    );
    await this.saveSub(clientId, null);
    for (const p of out) {
      for (const s of this.socketsOf(p.peerId)) {
        this.sendWs(s, { type: 'room:rejected', reason: 'blocked', message: BANNED_MESSAGE });
        this.setMeta(s, { peerId: p.peerId, status: 'waiting', seen: Date.now() });
      }
      await this.removePeerAndBroadcast(p.peerId);
    }
  }

  private newGuestPass(room: StoredRoomSnapshot): void {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    room.meta.guestPass = Array.from(bytes, (b) => GUEST_PASS_CHARS[b % GUEST_PASS_CHARS.length]).join('');
    room.meta.guestPassExpiresAt = Date.now() + GUEST_PASS_MS;
  }

  // Al quedar vacía la sala se olvida la reunión (chat, admitidos y candado)
  private forgetMeeting(room: StoredRoomSnapshot): void {
    room.messages = [];
    room.admittedClientIds = [];
    room.heldClientIds = [];
    room.askedCamClientIds = [];
    room.benchedClientIds = [];
    room.meta.pause = false;
    room.meta.audioOff = false;
    room.accounts = {};
    room.meta.locked = false;
    room.meta.waitingRoom = true;
  }

  private endRoom(room: StoredRoomSnapshot, message: string): void {
    const payload = JSON.stringify({ type: 'room:rejected', reason: 'ended', message });
    for (const s of this.ctx.getWebSockets()) {
      try {
        s.send(payload);
      } catch {
        // ya estaba cerrado
      }
    }
    room.ended = true;
    room.peers = [];
    room.waiting = [];
    room.messages = [];
    room.meta.emitterPeerId = null;
    room.meta.broadcast = defaultBroadcast();
  }

  // La identidad vive en el propio socket para sobrevivir a la hibernación
  private metaOf(ws: WebSocket): SocketMeta | undefined {
    return ((ws as HibernatableSocket).deserializeAttachment() as SocketMeta | null) || undefined;
  }

  private setMeta(ws: WebSocket, meta: SocketMeta): void {
    (ws as HibernatableSocket).serializeAttachment(meta);
  }

  // Anota que este celular sigue vivo
  private touch(ws: WebSocket): void {
    const m = this.metaOf(ws);
    if (m) this.setMeta(ws, { ...m, seen: Date.now() });
  }

  private async scheduleSweep(): Promise<void> {
    try {
      if ((await this.ctx.storage.getAlarm()) == null) {
        await this.ctx.storage.setAlarm(Date.now() + SWEEP_EVERY_MS);
      }
    } catch {
      // sin alarma solo se pierde la limpieza de fantasmas
    }
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const alive = new Set<string>();
    const stale = new Set<string>();
    let remaining = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.metaOf(ws);
      if (!m) continue;
      if (now - (m.seen ?? now) > GHOST_AFTER_MS) {
        stale.add(m.peerId);
        try {
          ws.close(1001, 'sin señal');
        } catch {
          // ya estaba cerrado
        }
      } else {
        alive.add(m.peerId);
        remaining++;
      }
    }
    for (const peerId of stale) {
      if (alive.has(peerId)) continue;
      await this.loadState();
      await this.dropOrAway(peerId);
    }
    // Los ausentes que no regresaron a tiempo salen de la sala
    const room = await this.loadState();
    const expired = room.peers.filter((p) => p.away && now - (p.awayAt ?? now) > AWAY_GRACE_MS && !alive.has(p.peerId));
    for (const p of expired) await this.removePeerAndBroadcast(p.peerId);
    await this.freeClock();
    const anyAway = room.peers.some((p) => p.away);
    if (remaining > 0 || anyAway) await this.ctx.storage.setAlarm(Date.now() + SWEEP_EVERY_MS);
  }

  // Sale sin despedirse: el cuadro se queda como "ausente" y no se pierde el lugar ni el mando
  private async dropOrAway(peerId: string): Promise<void> {
    const room = await this.loadState();
    const peer = room.peers.find((p) => p.peerId === peerId);
    if (!peer) {
      await this.removePeerAndBroadcast(peerId); // si estaba en espera, se quita de la lista
      return;
    }
    if (!peer.away) {
      peer.away = true;
      peer.awayAt = Date.now();
      await this.saveState();
      this.broadcastState();
    }
    await this.scheduleSweep();
  }

  private socketsOf(peerId: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => this.metaOf(ws)?.peerId === peerId);
  }

  private async loadState(roomCode = 'ORBIT6'): Promise<StoredRoomSnapshot> {
    if (this.state) return this.state;
    const saved = await this.ctx.storage.get<StoredRoomSnapshot>('room');
    if (saved) {
      this.state = saved;
      return saved;
    }
    this.state = {
      meta: {
        code: roomCode,
        locked: false,
        waitingRoom: true,
        hostId: null,
        startedAt: Date.now(),
        spotlightPeerId: null,
        emitterPeerId: null,
        broadcast: defaultBroadcast(),
        interactive: {},
      },
      peers: [],
      waiting: [],
      messages: [],
      blockedClientIds: [],
      admittedClientIds: [],
      ended: false,
    };
    return this.state;
  }

  private async saveState(): Promise<void> {
    if (!this.state) return;
    await trackRoom(this.env, this.state);
    await this.ctx.storage.put('room', this.state);
    await this.publishLive();
  }

  private sendWs(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload, hideKeys));
    } catch {
      // ignore closed socket
    }
  }

  private broadcastAll(payload: unknown, onlyPeerIds?: Set<string>): void {
    const raw = JSON.stringify(payload, hideKeys);
    const allSockets = this.ctx.getWebSockets();
    for (const ws of allSockets) {
      const meta = this.metaOf(ws);
      if (!meta || meta.status !== 'active') continue;
      if (onlyPeerIds && !onlyPeerIds.has(meta.peerId)) continue;
      try {
        ws.send(raw);
      } catch {
        // ignore closed
      }
    }
  }

  // Fotos y videos: se pasan trozo por trozo a quien corresponde y no se guardan
  private async relayMedia(ws: WebSocket, room: StoredRoomSnapshot, sender: PeerInfo, peerId: string, body: Record<string, unknown>): Promise<void> {
    const id = String(body.id || '');
    const fail = (message: string) => {
      this.uploads.delete(id);
      this.sendWs(ws, { type: 'chat:media_error', id, message });
    };
    const seq = Number(body.seq);
    const data = typeof body.data === 'string' ? body.data : '';
    if (!/^[\w-]{8,40}$/.test(id) || !data || data.length > 66000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
    if (seq === 0) {
      const total = Number(body.total);
      const kind = String(body.kind || '') as ChatMedia['kind'];
      const mime = String(body.mime || '');
      const okMime = kind === 'photo' ? mime === 'image/jpeg' : (kind === 'video' || kind === 'note') && /^video\/(mp4|webm|quicktime)$/.test(mime);
      const to = typeof body.toPeerId === 'string' && body.toPeerId ? body.toPeerId : null;
      if (!okMime || !Number.isInteger(total) || total < 1 || total > 350) return fail('Ese archivo no se puede enviar.');
      if (room.messages.some((m) => m.id === id) || (to && !room.peers.some((p) => p.peerId === to))) return fail('No se pudo enviar.');
      const now = Date.now();
      const used = this.budget.get(peerId);
      const bytes = (used && now - used.since < 60_000 ? used.bytes : 0) + total * 48_000;
      if (bytes > 40_000_000) return fail('Enviaste mucho seguido. Espera un minuto.');
      this.budget.set(peerId, { since: used && now - used.since < 60_000 ? used.since : now, bytes });
      for (const [key, u] of this.uploads) if (u.peerId === peerId || now - u.at > 120_000) this.uploads.delete(key);
      const dur = Math.max(0, Math.min(600, Number(body.dur) || 0));
      const replyTo = typeof body.replyTo === 'string' ? body.replyTo : null;
      this.uploads.set(id, { peerId, next: 0, total, at: now, to, replyTo, media: { kind, mime, dur } });
    }
    const up = this.uploads.get(id);
    if (!up || up.peerId !== peerId || up.next !== seq) return fail('Se cortó el envío. Intenta otra vez.');
    up.next += 1;
    const targets = new Set(up.to ? [up.to] : room.peers.filter((p) => p.peerId !== peerId).map((p) => p.peerId));
    this.broadcastAll({ type: 'chat:chunk', id, seq, total: up.total, data }, targets);
    if (up.next < up.total) return;
    this.uploads.delete(id);
    const quoted = room.messages.find((m) => m.id === up.replyTo && (!m.toPeerId ||
      (m.fromPeerId === peerId && m.toPeerId === up.to) || (m.fromPeerId === up.to && m.toPeerId === peerId)));
    const msg: ChatMessage = {
      replyTo: quoted ? { id: quoted.id, name: quoted.fromName, text: quoted.text.slice(0, 80) } : null,
      id,
      roomCode: room.meta.code,
      fromPeerId: peerId,
      fromName: sender.name,
      toPeerId: up.to,
      text: up.media.kind === 'photo' ? 'Foto' : up.media.kind === 'video' ? 'Video' : 'Videomensaje',
      media: up.media,
      timestamp: Date.now(),
    };
    room.messages.push(msg);
    if (room.messages.length > 120) room.messages.splice(0, room.messages.length - 120);
    await this.saveState();
    this.broadcastAll({ type: 'chat:message', message: msg }, up.to ? new Set([peerId, up.to]) : undefined);
    this.alertChat(room, msg);
  }

  private holdMic(room: StoredRoomSnapshot, p: PeerInfo, held: boolean): void {
    const rest = (room.heldClientIds || []).filter((id) => id !== p.clientId);
    room.heldClientIds = held ? [...rest, p.clientId] : rest;
    p.micHeld = held || undefined;
    if (held) p.micOn = false;
  }

  private askCam(room: StoredRoomSnapshot, p: PeerInfo, asked: boolean): void {
    const rest = (room.askedCamClientIds || []).filter((id) => id !== p.clientId);
    room.askedCamClientIds = asked ? [...rest, p.clientId] : rest;
    p.camAsked = asked || undefined;
  }

  private broadcastState(): void {
    if (!this.state) return;
    const { peers, meta, waiting } = this.state;
    const activePayload = JSON.stringify({
      type: 'room:state',
      peers,
      meta: publicMeta(meta),
    }, hideKeys);
    const allSockets = this.ctx.getWebSockets();
    for (const ws of allSockets) {
      const info = this.metaOf(ws);
      if (!info) continue;
      if (info.status === 'active') {
        try {
          ws.send(activePayload);
          const peerObj = peers.find((p) => p.peerId === info.peerId);
          if (peerObj?.role === 'host') {
            ws.send(JSON.stringify({ type: 'room:waiting_list', waiting }, hideKeys));
          }
        } catch {
          // ignore
        }
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = normalizeRoomCode(url.searchParams.get('room') || request.headers.get('X-Room-Code') || '');
    const room = await this.loadState(roomCode);

    // Consulta interna del Worker: ¿esta persona puede usar el video de la sala?
    if (url.pathname === '/video-access') {
      const who = (await request.json()) as Parameters<typeof canUseVideo>[1];
      let access = canUseVideo(room.peers, who) ? 'ok' : 'no';
      if (access === 'ok') {
        const now = Date.now();
        let use = this.videoUse.get(who.peerId);
        if (!use || now - use.since > 60000) use = { since: now, count: 0 };
        use.count++;
        this.videoUse.set(who.peerId, use);
        if (use.count > VIDEO_CALLS_PER_MINUTE) access = 'busy';
      }
      return new Response(JSON.stringify({ access }), { headers: { 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/admin') {
      const { action, value, clientId, userId } = (await request.json()) as {
        action: string;
        value?: boolean;
        clientId?: string;
        userId?: string | null;
      };
      if (action === 'ban') {
        await this.removeBanned(String(clientId || ''), userId || null);
        return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
      }
      const ok = await this.adminAction(action, Boolean(value));
      return new Response(JSON.stringify({ ok }), { headers: { 'Content-Type': 'application/json' } });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response(
        JSON.stringify({
          ok: true,
          code: room.meta.code,
          participants: room.peers.length,
          maxParticipants: MAX_ROOM_PARTICIPANTS,
          emitterPeerId: room.meta.emitterPeerId,
        }),
        { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    const pair = new (globalThis as unknown as { WebSocketPair: new () => { 0: WebSocket; 1: CloudflareWebSocket } }).WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    const text = typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    const signalType = typeof body.type === 'string' ? body.type : '';
    this.touch(ws);
    if (signalType === 'ping') {
      this.sendWs(ws, { type: 'pong', ts: Date.now() });
      return;
    }

    const roomCode = normalizeRoomCode(typeof body.roomCode === 'string' ? body.roomCode : '');
    const room = await this.loadState(roomCode);

    if (signalType === 'room:join') {
      const peerId = (typeof body.peerId === 'string' ? body.peerId.trim() : '') || crypto.randomUUID();
      const clientId = (typeof body.clientId === 'string' ? body.clientId.trim() : '') || crypto.randomUUID();
      const cleanPass = typeof body.pass === 'string' ? body.pass.trim().toUpperCase().slice(0, 8) : '';
      const cleanName = (typeof body.name === 'string' ? body.name : 'Invitado').trim().slice(0, 32) || 'Invitado';
      const wantHost = Boolean(body.wantHost);

      if (room.ended && room.peers.length === 0) {
        room.ended = false;
        room.meta.locked = false;
        room.meta.waitingRoom = true;
        room.meta.hostId = null;
        room.hostClientId = null;
        room.meta.emitterPeerId = null;
        room.meta.broadcast = defaultBroadcast();
        room.blockedClientIds = [];
        room.admittedClientIds = [];
        room.heldClientIds = [];
        room.askedCamClientIds = [];
        room.benchedClientIds = [];
        room.meta.pause = false;
        room.meta.audioOff = false;
        room.messages = [];
      }
      // Sala vacía = reunión nueva: no se hereda el chat ni los admitidos de la anterior
      if (room.peers.length === 0) this.forgetMeeting(room);

      if (room.blockedClientIds.includes(clientId)) {
        this.sendWs(ws, {
          type: 'room:rejected',
          reason: 'blocked',
          message: 'El anfitrión bloqueó el acceso a esta sala.',
        });
        return;
      }

      let account: string | null = null;
      if (typeof body.authToken === 'string' && body.authToken) {
        try {
          const u = await verifyAuthToken(this.env, body.authToken);
          if (u?.verified) account = u.id;
        } catch {
          account = null;
        }
      }
      if (await isBanned(this.env, clientId, account)) {
        this.sendWs(ws, { type: 'room:rejected', reason: 'blocked', message: BANNED_MESSAGE });
        return;
      }
      if (account) room.accounts = { ...(room.accounts || {}), [clientId]: account };

      // Una pestaña que ya fue reemplazada no vuelve a sacar a la nueva
      const snapshot = room as typeof room & { replacedPeerIds?: string[] };
      if (snapshot.replacedPeerIds?.includes(peerId)) {
        this.sendWs(ws, { type: 'room:rejected', reason: 'replaced', message: 'Abriste la sala en otra pestaña.' });
        return;
      }

      // La misma persona (mismo teléfono) vuelve a entrar: se reemplaza su entrada anterior, no se duplica
      const olds = [...room.peers, ...room.waiting].filter((p) => p.clientId === clientId && p.peerId !== peerId);
      const previous = room.peers.find((p) => p.clientId === clientId && p.peerId !== peerId);
      if (olds.length) {
        const oldIds = olds.map((p) => p.peerId);
        for (const oldId of oldIds) {
          for (const s of this.socketsOf(oldId)) {
            this.sendWs(s, { type: 'room:rejected', reason: 'replaced', message: 'Abriste la sala en otra pestaña.' });
          }
        }
        room.peers = room.peers.filter((p) => !oldIds.includes(p.peerId));
        room.waiting = room.waiting.filter((p) => !oldIds.includes(p.peerId));
        snapshot.replacedPeerIds = [...(snapshot.replacedPeerIds || []), ...oldIds].slice(-200);
        if (room.meta.emitterPeerId && oldIds.includes(room.meta.emitterPeerId)) {
          room.meta.emitterPeerId = null;
          room.meta.broadcast = defaultBroadcast();
        }
      }

      const existing = room.peers.find((p) => p.peerId === peerId);
      if (existing && existing.clientId !== clientId) {
        this.sendWs(ws, { type: 'room:rejected', reason: 'session', message: 'Sesión no válida.' });
        return;
      }
      const cap = await this.capacity(room);
      room.meta.cap = cap;
      const isOwner = Boolean(room.hostClientId && room.hostClientId === clientId);
      if (!existing && !isOwner && room.peers.length >= cap) {
        this.sendWs(ws, {
          type: 'room:rejected',
          reason: 'full',
          message: this.fullMessage(cap),
        });
        return;
      }

      const isOriginalHost = Boolean(room.hostClientId && room.hostClientId === clientId);
      // El dueño que vuelve a su sala (link "Volver a entrar", sin pedir ser anfitrión) entra como anfitrión.
      // Vale para su Mi SUITE y para las salas que él abrió con otro código.
      const ownerJoin =
        !wantHost && Boolean(account) && ((await findSuiteOwnerId(this.env, room.meta.code)) || room.ownerUserId) === account;
      let shouldBeHost =
        (!room.meta.hostId && (wantHost || ownerJoin)) ||
        (room.peers.length === 0 && (wantHost || ownerJoin)) ||
        existing?.role === 'host' ||
        previous?.role === 'host' ||
        isOriginalHost;

      // Abrir una sala o tomar el mando exige haber entrado con Google; los invitados no
      const knownHost = existing?.role === 'host' || previous?.role === 'host' || isOriginalHost;
      if (shouldBeHost && !knownHost) {
        let user = null;
        try {
          user = await verifyAuthToken(this.env, typeof body.authToken === 'string' ? body.authToken : '');
        } catch {
          user = null;
        }
        if (!user?.verified) {
          this.sendWs(ws, {
            type: 'room:rejected',
            reason: 'login',
            message: 'Para abrir una sala, vuelve a iniciar sesión.',
          });
          return;
        }
        // Sala de otra persona: entra como invitado (con clave y permiso del anfitrión)
        const ownerId = (await findSuiteOwnerId(this.env, room.meta.code)) || room.ownerUserId;
        if (ownerId && ownerId !== user.id) shouldBeHost = false;
        else room.ownerUserId = user.id;
      }

      // La clave temporal nunca se guarda como clave fija de la sala
      if (shouldBeHost && cleanPass && !room.meta.pass && cleanPass !== room.meta.guestPass) {
        room.meta.pass = cleanPass;
      }
      // Anfitrión con plan: clave temporal de invitación (nueva si no hay o ya caducó; o con "Nueva clave")
      const keyLive = Boolean(room.meta.guestPass) && Date.now() < (room.meta.guestPassExpiresAt || 0);
      if (shouldBeHost && account && !keyLive && Number(await passPeers(this.env, account)) > 0) {
        this.newGuestPass(room);
      }

      if (room.meta.locked && !shouldBeHost) {
        this.sendWs(ws, {
          type: 'room:rejected',
          reason: 'locked',
          message: 'El anfitrión bloqueó la sala.',
        });
        return;
      }

      // Entran con la clave de la cuenta (enlaces ya compartidos) o con la clave temporal vigente
      const guestKeyLive = Boolean(room.meta.guestPass) && Date.now() < (room.meta.guestPassExpiresAt || 0);
      const keyMatches =
        cleanPass !== '' &&
        ((Boolean(room.meta.pass) && cleanPass === room.meta.pass) ||
          (guestKeyLive && cleanPass === room.meta.guestPass));
      const keyRequired = Boolean(room.meta.pass || room.meta.guestPass);
      if (!shouldBeHost && keyRequired && !keyMatches && !room.admittedClientIds.includes(clientId)) {
        const expired = Boolean(room.meta.guestPass) && cleanPass === room.meta.guestPass;
        this.sendWs(ws, {
          type: 'room:rejected',
          reason: expired ? 'pass_expired' : 'pass',
          message: expired
            ? 'La clave de esta sala caducó. Pide una nueva al anfitrión.'
            : 'La clave de esta sala no coincide.',
        });
        return;
      }


      (room.socials ||= {})[clientId] = cleanSocials(body.socials);
      const benched = Boolean(room.benchedClientIds?.includes(clientId));
      if (!shouldBeHost && (benched || (room.meta.waitingRoom && !room.admittedClientIds.includes(clientId)))) {
        this.setMeta(ws, { peerId, status: 'waiting', seen: Date.now() });
        await this.scheduleSweep();
        if (!room.waiting.some((w) => w.peerId === peerId)) {
          if (!room.waiting.some((w) => w.clientId === clientId)) this.alertHost(room, clientId, cleanName, true);
          room.waiting.push({
            peerId,
            clientId,
            name: cleanName,
            initial: getInitial(cleanName),
            micOn: false,
            camOn: Boolean(body.camOn),
            requestedAt: Date.now(),
          });
        }
        await this.saveState();
        this.sendWs(ws, { type: 'room:waiting', roomCode: room.meta.code, name: cleanName });
        this.broadcastState();
        return;
      }

      const requestedMode = body.mode === 'normal' ? 'normal' : body.mode === 'broadcast' ? 'broadcast' : null;
      if (shouldBeHost && requestedMode) {
        room.meta.mode = requestedMode;
      } else if (!room.meta.mode) {
        room.meta.mode = 'broadcast';
      }
      const isNormal = room.meta.mode === 'normal';

      const role: PeerInfo['role'] = shouldBeHost ? 'host' : 'guest';
      if (role === 'host') {
        room.meta.hostId = peerId;
        if (!room.hostClientId) room.hostClientId = clientId;
        // Si otro tomó el mando mientras el dueño no estaba, se lo devuelve
        for (const p of room.peers) if (p.peerId !== peerId && p.role === 'host') p.role = 'guest';
      }
      if (!room.admittedClientIds.includes(clientId)) room.admittedClientIds.push(clientId);
      room.benchedClientIds = (room.benchedClientIds || []).filter((id) => id !== clientId);

      const isEmitter = room.meta.emitterPeerId === peerId;
      const peerInfo: PeerInfo = {
        peerId,
        clientId,
        name: cleanName,
        initial: getInitial(cleanName),
        role,
        micOn: isNormal ? Boolean(body.micOn) : false,
        micLocked: isNormal ? false : true,
        camOn: isEmitter ? false : Boolean(body.camOn),
        isEmitter,
        handRaised: existing?.handRaised ?? false,
        screenSharing: isEmitter,
        speaking: false,
        // Al reconectar siempre se sube video nuevo: la sesión vieja ya no sirve
        socials: room.socials?.[clientId],
        callsSessionId: typeof body.callsSessionId === 'string' ? body.callsSessionId : null,
        camTrackName: typeof body.camTrackName === 'string' ? body.camTrackName : null,
        joinedAt: existing?.joinedAt ?? Date.now(),
      };
      if (role !== 'host' && room.heldClientIds?.includes(clientId)) {
        peerInfo.micHeld = true;
        peerInfo.micOn = false;
      }
      if (role !== 'host' && !peerInfo.camOn && room.askedCamClientIds?.includes(clientId)) peerInfo.camAsked = true;

      const opening = room.peers.length === 0;
      if (opening) {
        room.meetingAt = Date.now();
        room.warned = false;
      }

      const idx = room.peers.findIndex((p) => p.peerId === peerId);
      if (idx >= 0) room.peers[idx] = peerInfo;
      else {
        room.peers.push(peerInfo);
        const account = room.accounts?.[clientId];
        if (account) await openUsage(this.env, account, room.meta.code, peerId, room.peers.length - 1);
      }

      this.setMeta(ws, { peerId, status: 'active', seen: Date.now() });
      await this.scheduleSweep();
      await this.saveState();

      const visibleMessages = room.messages.filter(
        (m) => !m.toPeerId || m.toPeerId === peerId || m.fromPeerId === peerId,
      );
      this.sendWs(ws, {
        type: 'room:joined',
        self: peerInfo,
        peers: room.peers,
        waiting: role === 'host' ? room.waiting : [],
        messages: visibleMessages,
        meta: publicMeta(room.meta),
      });
      // Solo el anfitrión recibe la clave temporal vigente
      if (role === 'host' && room.meta.guestPass) {
        this.sendWs(ws, { type: 'room:key', pass: room.meta.guestPass, expiresAt: room.meta.guestPassExpiresAt });
      }
      this.broadcastState();
      // El anfitrión puede apagar el aviso "La sala se abrió" antes de entrar
      if (opening && role === 'host' && body.notifyOpen !== false) await this.alertOpen(room, clientId, cleanName);
      else if (!existing && !previous) this.alertHost(room, clientId, cleanName, false);
      return;
    }

    const sockMeta = this.metaOf(ws);
    const peerId = sockMeta?.peerId || '';
    if (!peerId) return;

    if (signalType === 'room:leave') {
      await this.removePeerAndBroadcast(peerId);
      return;
    }

    const sender = room.peers.find((p) => p.peerId === peerId);
    if (!sender) return;

    if (signalType === 'push:sub') {
      const push = cleanSub(body.sub);
      if (push || body.sub === null) await this.saveSub(sender.clientId, push);
      return;
    }

    if (signalType === 'peer:report') {
      const target = room.peers.find((p) => p.peerId === body.targetPeerId);
      const reason = String(body.reason || '');
      let message = 'Esa persona ya salió de la sala.';
      if (target && target.clientId !== sender.clientId && Object.hasOwn(REPORT_REASONS, reason)) {
        const result = await fileReport(this.env, {
          room: room.meta.code,
          reporterName: sender.name,
          reporterKey: sender.clientId,
          targetName: target.name,
          targetKey: target.clientId,
          targetUser: room.accounts?.[target.clientId] || null,
          reason,
        });
        message =
          result === 'ok'
            ? 'Reporte enviado. Gracias por avisar.'
            : result === 'limit'
              ? 'Ya enviaste varios reportes. Espera unos minutos.'
              : 'No se pudo enviar el reporte. Intenta otra vez.';
      }
      this.sendWs(ws, { type: 'report:done', message });
      return;
    }

    if (signalType === 'peer:state') {
      const rawPatch = (body.patch && typeof body.patch === 'object' ? body.patch : {}) as Partial<PeerInfo>;
      if (typeof rawPatch.camOn === 'boolean') {
        sender.camOn = room.meta.emitterPeerId === peerId ? false : rawPatch.camOn;
      }
      if (typeof rawPatch.status === 'string' && ['', 'Vuelvo enseguida', 'En pausa', 'No disponible'].includes(rawPatch.status)) sender.status = rawPatch.status;
      if (rawPatch.camOn === true) sender.status = '';
      if (rawPatch.socials !== undefined) {
        sender.socials = cleanSocials(rawPatch.socials);
        (room.socials ||= {})[sender.clientId] = sender.socials;
      }
      if (typeof rawPatch.handRaised === 'boolean') sender.handRaised = rawPatch.handRaised;
      if (typeof rawPatch.away === 'boolean') {
        sender.away = rawPatch.away;
        sender.awayAt = rawPatch.away ? Date.now() : undefined;
        if (rawPatch.away) await this.scheduleSweep();
      }
      if (typeof rawPatch.callsSessionId === 'string' || rawPatch.callsSessionId === null) {
        sender.callsSessionId = rawPatch.callsSessionId;
      }
      if (typeof rawPatch.camTrackName === 'string' || rawPatch.camTrackName === null) {
        sender.camTrackName = rawPatch.camTrackName;
      }
      if (typeof rawPatch.name === 'string' && rawPatch.name.trim()) {
        sender.name = rawPatch.name.trim().slice(0, 32);
        sender.initial = getInitial(sender.name);
      }
      const isNormal = room.meta.mode === 'normal';
      sender.micLocked = isNormal ? false : true;
      if (typeof rawPatch.micOn === 'boolean') {
        sender.micOn = isNormal && !sender.micHeld ? rawPatch.micOn : false;
      }
      if (rawPatch.camOn === true) this.askCam(room, sender, false);
      await this.saveState();
      this.broadcastState();
      return;
    }

    if (signalType === 'emitter:claim') {
      if (room.meta.emitterPeerId && room.meta.emitterPeerId !== peerId) {
        this.sendWs(ws, {
          type: 'emitter:denied',
          emitterPeerId: room.meta.emitterPeerId,
          message: 'Otro participante ya está emitiendo en este momento.',
        });
        return;
      }
      const sourceType = body.sourceType === 'media' ? 'media' : 'screen';
      const nextStatus = body.status === 'live' ? 'live' : 'preparing';
      room.meta.emitterPeerId = peerId;
      room.meta.broadcast = {
        emitterPeerId: peerId,
        emitterName: sender.name,
        status: nextStatus,
        sourceType,
        mediaTitle: typeof body.mediaTitle === 'string' ? body.mediaTitle.slice(0, 80) : null,
        callsSessionId: typeof body.callsSessionId === 'string' ? body.callsSessionId : sender.callsSessionId || null,
        videoTrackName: typeof body.videoTrackName === 'string' ? body.videoTrackName : null,
        audioTrackName: typeof body.audioTrackName === 'string' ? body.audioTrackName : null,
        updatedAt: Date.now(),
      };
      sender.isEmitter = true;
      sender.screenSharing = true;
      sender.camOn = false;
      // El emisor no puede usar cámara: se cancela la petición para que no quede atorado
      this.askCam(room, sender, false);
      await this.saveState();
      this.sendWs(ws, { type: 'emitter:granted', meta: publicMeta(room.meta) });
      this.broadcastState();
      return;
    }

    if (signalType === 'broadcast:state') {
      if (room.meta.emitterPeerId !== peerId) {
        this.sendWs(ws, { type: 'emitter:denied', emitterPeerId: room.meta.emitterPeerId, message: 'No tienes el turno de emisión.' });
        return;
      }
      const nextStatus = body.status === 'live' ? 'live' : body.status === 'idle' ? 'idle' : 'preparing';
      if (nextStatus === 'idle') {
        room.meta.emitterPeerId = null;
        room.meta.broadcast = defaultBroadcast();
        sender.isEmitter = false;
        sender.screenSharing = false;
      } else {
        room.meta.broadcast = {
          ...room.meta.broadcast,
          emitterPeerId: peerId,
          emitterName: sender.name,
          status: nextStatus,
          sourceType: body.sourceType === 'media' ? 'media' : body.sourceType === 'screen' ? 'screen' : room.meta.broadcast.sourceType,
          mediaTitle: typeof body.mediaTitle === 'string' ? body.mediaTitle.slice(0, 80) : room.meta.broadcast.mediaTitle || null,
          callsSessionId: typeof body.callsSessionId === 'string' ? body.callsSessionId : room.meta.broadcast.callsSessionId || null,
          videoTrackName: typeof body.videoTrackName === 'string' ? body.videoTrackName : room.meta.broadcast.videoTrackName || null,
          audioTrackName: body.audioTrackName !== undefined ? (body.audioTrackName ? String(body.audioTrackName) : null) : room.meta.broadcast.audioTrackName || null,
          updatedAt: Date.now(),
        };
      }
      await this.saveState();
      this.broadcastState();
      return;
    }

    if (signalType === 'emitter:release') {
      if (room.meta.emitterPeerId === peerId || sender.role === 'host') {
        const prevEmitter = room.peers.find((p) => p.peerId === room.meta.emitterPeerId);
        if (prevEmitter) {
          prevEmitter.isEmitter = false;
          prevEmitter.screenSharing = false;
        }
        room.meta.emitterPeerId = null;
        room.meta.broadcast = defaultBroadcast();
        await this.saveState();
        this.broadcastState();
      }
      return;
    }

    if (signalType === 'chat:chunk') {
      await this.relayMedia(ws, room, sender, peerId, body);
      return;
    }

    if (signalType === 'chat:send') {
      const chatText = (typeof body.text === 'string' ? body.text : '').trim().slice(0, 500);
      if (!chatText) return;
      const toPeerId = typeof body.toPeerId === 'string' && body.toPeerId ? body.toPeerId : null;
      // La cita sale del historial: nadie puede inventarla ni citar un privado ajeno
      const quoted = room.messages.find((m) => m.id === body.replyTo && (!m.toPeerId ||
        (m.fromPeerId === peerId && m.toPeerId === toPeerId) || (m.fromPeerId === toPeerId && m.toPeerId === peerId)));
      const msg: ChatMessage = {
        replyTo: quoted ? { id: quoted.id, name: quoted.fromName, text: quoted.text.slice(0, 80) } : null,
        id: crypto.randomUUID(),
        roomCode: room.meta.code,
        fromPeerId: peerId,
        fromName: sender.name,
        toPeerId,
        text: chatText,
        timestamp: Date.now(),
      };
      room.messages.push(msg);
      if (room.messages.length > 120) room.messages.splice(0, room.messages.length - 120);
      await this.saveState();
      if (toPeerId) {
        this.broadcastAll({ type: 'chat:message', message: msg }, new Set([peerId, toPeerId]));
      } else {
        this.broadcastAll({ type: 'chat:message', message: msg });
      }
      this.alertChat(room, msg);
      return;
    }

    if (signalType === 'chat:seen') {
      const end = room.messages.findIndex((x) => x.id === body.id);
      const last = room.messages[end];
      if (!last || last.fromPeerId === peerId || (last.toPeerId && last.toPeerId !== peerId)) return;
      const ids: string[] = [];
      const authors = new Set<string>([peerId]);
      for (const m of room.messages.slice(0, end + 1)) {
        const same = last.toPeerId ? m.toPeerId === peerId && m.fromPeerId === last.fromPeerId : !m.toPeerId;
        if (!same || m.fromPeerId === peerId || m.seenBy?.includes(peerId)) continue;
        (m.seenBy ||= []).push(peerId);
        ids.push(m.id);
        authors.add(m.fromPeerId);
      }
      if (!ids.length) return;
      await this.saveState();
      this.broadcastAll({ type: 'chat:seen', peerId, ids }, authors);
      return;
    }

    if (signalType === 'chat:delete') {
      // Solo quien lo escribió puede borrarlo; se quita el texto del historial y de las citas
      const target = room.messages.find((x) => x.id === body.id);
      if (!target || target.fromPeerId !== peerId || target.deleted) return;
      Object.assign(target, { text: '', deleted: true, reactions: {}, replyTo: null });
      const changed = [target];
      for (const m of room.messages) {
        if (m.replyTo?.id !== target.id) continue;
        m.replyTo.text = 'Mensaje eliminado';
        changed.push(m);
      }
      await this.saveState();
      for (const m of changed) {
        this.broadcastAll({ type: 'chat:update', message: m }, m.toPeerId ? new Set([m.fromPeerId, m.toPeerId]) : undefined);
      }
      return;
    }

    if (signalType === 'chat:react') {
      const m = room.messages.find((x) => x.id === body.id);
      const kind = String(body.kind || '');
      if (!m || m.deleted || !['heart', 'spark', 'pulse', 'orbit', 'toast'].includes(kind)) return;
      if (m.toPeerId && m.toPeerId !== peerId && m.fromPeerId !== peerId) return;
      const all = (m.reactions ||= {});
      const who = all[kind] || [];
      all[kind] = who.includes(peerId) ? who.filter((id) => id !== peerId) : [...who, peerId];
      if (!all[kind].length) delete all[kind];
      await this.saveState();
      this.broadcastAll({ type: 'chat:update', message: m }, m.toPeerId ? new Set([m.fromPeerId, m.toPeerId]) : undefined);
      return;
    }

    if (signalType === 'chat:typing') {
      const toPeerId = typeof body.toPeerId === 'string' && body.toPeerId ? body.toPeerId : null;
      const payload = {
        type: 'chat:typing',
        peerId,
        name: sender.name,
        isTyping: Boolean(body.isTyping),
        toPeerId,
      };
      if (toPeerId) {
        this.broadcastAll(payload, new Set([toPeerId]));
      } else {
        const targets = new Set(room.peers.filter((p) => p.peerId !== peerId).map((p) => p.peerId));
        this.broadcastAll(payload, targets);
      }
      return;
    }

    if (signalType === 'wave:send') {
      const toPeerId = typeof body.toPeerId === 'string' && body.toPeerId ? body.toPeerId : null;
      const wave = { id: crypto.randomUUID(), fromPeerId: peerId, fromName: sender.name, toPeerId, timestamp: Date.now() };
      const targets = toPeerId
        ? new Set([toPeerId])
        : new Set(room.peers.filter((p) => p.peerId !== peerId).map((p) => p.peerId));
      this.broadcastAll({ type: 'wave:received', wave }, targets);
      return;
    }

    if (signalType === 'reaction:send') {
      const allowedKinds = new Set(['pulse', 'spark', 'heart', 'heartbeat', 'orbit', 'toast']);
      const rawKind = typeof body.kind === 'string' ? body.kind.trim() : '';
      const kind = allowedKinds.has(rawKind) ? rawKind : 'heartbeat';
      const reaction = { id: crypto.randomUUID(), peerId, name: sender.name, kind, timestamp: Date.now() };
      const targets = new Set(room.peers.filter((p) => p.peerId !== peerId).map((p) => p.peerId));
      this.broadcastAll({ type: 'reaction:received', reaction }, targets);
      return;
    }

    if (signalType === 'subtitle:broadcast') {
      const subText = String(body.text || '').trim().slice(0, 300);
      if (subText) {
        const subtitle = { id: crypto.randomUUID(), peerId, name: sender.name, text: subText, timestamp: Date.now() };
        const targets = new Set(room.peers.filter((p) => p.peerId !== peerId).map((p) => p.peerId));
        this.broadcastAll({ type: 'subtitle:received', subtitle }, targets);
      }
      return;
    }

    if (signalType === 'room:interactive') {
      const act = typeof body.action === 'string' ? body.action.trim() : '';
      const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
      const interactive: RoomInteractiveState = { ...(room.meta.interactive || {}) };
      if (act === 'mood:set') {
        const allowed = new Set(['cosmos', 'emerald', 'amber', 'indigo']);
        interactive.mood = typeof payload.mood === 'string' && allowed.has(payload.mood)
          ? (payload.mood as RoomInteractiveState['mood'])
          : null;
      } else if (act === 'card:deal') {
        const prompt = String(payload.prompt || '').trim().slice(0, 180);
        if (prompt) {
          interactive.card = {
            id: String(payload.id || crypto.randomUUID()).slice(0, 48),
            category: String(payload.category || 'Carta Cósmica').trim().slice(0, 32) || 'Carta Cósmica',
            prompt,
            byName: sender.name,
          };
        }
      } else if (act === 'card:clear') {
        interactive.card = null;
      } else if (act === 'poll:start') {
        const question = String(payload.question || '').trim().slice(0, 120);
        const rawOptions = Array.isArray(payload.options) ? payload.options : [];
        const cleanOpts = rawOptions.map((o) => (typeof o === 'string' ? o.trim().slice(0, 48) : '')).filter(Boolean).slice(0, 4);
        if (question && cleanOpts.length >= 2) {
          interactive.poll = {
            id: crypto.randomUUID(),
            question,
            options: cleanOpts.map((label, idx) => ({ id: String(idx), label, votes: [] })),
            byName: sender.name,
          };
        }
      } else if (act === 'poll:vote') {
        const optId = typeof payload.optionId === 'string' ? payload.optionId : '';
        if (interactive.poll && optId) {
          interactive.poll = {
            ...interactive.poll,
            options: interactive.poll.options.map((opt) => {
              const withoutSelf = (opt.votes || []).filter((id) => id !== peerId);
              return opt.id === optId ? { ...opt, votes: [...withoutSelf, peerId] } : { ...opt, votes: withoutSelf };
            }),
          };
        }
      } else if (act === 'poll:close') {
        interactive.poll = null;
      } else if (act === 'timer:start') {
        const mins = Math.max(1, Math.min(60, Math.round(Number(payload.minutes) || 5)));
        interactive.timer = {
          endsAt: Date.now() + mins * 60_000,
          label: String(payload.label || `Focus ${mins} min`).trim().slice(0, 40),
          byName: sender.name,
        };
      } else if (act === 'timer:stop') {
        interactive.timer = null;
      }
      room.meta.interactive = interactive;
      await this.saveState();
      this.broadcastState();
      return;
    }

    if (signalType === 'host:action') {
      if (sender.role !== 'host') return;
      const hostAct = typeof body.action === 'string' ? body.action : '';
      const targetPeerId = typeof body.targetPeerId === 'string' ? body.targetPeerId : null;

      // El micrófono queda bloqueado hasta que el anfitrión lo permita; la cámara se pide y el invitado decide
      if (hostAct === 'muteMic' || hostAct === 'allowMic' || hostAct === 'askCam') {
        const targets = room.peers.filter((p) => p.peerId !== peerId && (targetPeerId ? p.peerId === targetPeerId : hostAct !== 'askCam'));
        if (!targets.length) return;
        for (const p of targets) {
          if (hostAct === 'askCam') this.askCam(room, p, !p.camOn && room.meta.emitterPeerId !== p.peerId);
          else this.holdMic(room, p, hostAct === 'muteMic');
        }
        if (hostAct === 'muteMic') this.broadcastAll({ type: 'host:mute' }, new Set(targets.map((p) => p.peerId)));
        if (hostAct === 'askCam') this.broadcastAll({ type: 'host:askcam' }, new Set(targets.map((p) => p.peerId)));
      } else if (hostAct === 'lock') {
        room.meta.locked = Boolean(body.value);
      } else if (hostAct === 'waitingRoom') {
        room.meta.waitingRoom = Boolean(body.value);
      } else if (hostAct === 'pause') {
        room.meta.pause = Boolean(body.value);
      } else if (hostAct === 'audioOff') {
        room.meta.audioOff = Boolean(body.value);
      } else if (hostAct === 'spotlight') {
        room.meta.spotlightPeerId = targetPeerId;
      } else if (hostAct === 'grantEmitter') {
        const prev = room.peers.find((p) => p.peerId === room.meta.emitterPeerId);
        if (prev && prev.peerId !== targetPeerId) {
          prev.isEmitter = false;
          prev.screenSharing = false;
        }
        if (targetPeerId) {
          const target = room.peers.find((p) => p.peerId === targetPeerId);
          if (target) {
            target.isEmitter = true;
            target.screenSharing = true;
            target.camOn = false;
            this.askCam(room, target, false);
            this.holdMic(room, target, false); // si el anfitrión lo pone a emitir, puede hablar
            room.meta.emitterPeerId = targetPeerId;
            room.meta.broadcast = {
              ...defaultBroadcast(),
              emitterPeerId: targetPeerId,
              emitterName: target.name,
              status: 'preparing',
              sourceType: 'screen',
            };
            this.broadcastAll({ type: 'emitter:assigned', byName: sender.name }, new Set([targetPeerId]));
          }
        } else {
          room.meta.emitterPeerId = null;
          room.meta.broadcast = defaultBroadcast();
        }
      } else if (hostAct === 'admit' && targetPeerId) {
        await this.admitGuest(room, targetPeerId);
      } else if (hostAct === 'admitAll') {
        // Los que ya no caben se quedan esperando, no se rechazan
        const cap = await this.capacity(room);
        for (const w of [...room.waiting]) {
          if (room.peers.length >= cap) break;
          await this.admitGuest(room, w.peerId);
        }
      } else if (hostAct === 'toWaiting') {
        this.sendToWaiting(room, peerId, targetPeerId);
      } else if (hostAct === 'reject' && targetPeerId) {
        const wIdx = room.waiting.findIndex((w) => w.peerId === targetPeerId);
        if (wIdx >= 0) {
          const waitGuest = room.waiting[wIdx];
          room.waiting.splice(wIdx, 1);
          if (body.block && !room.blockedClientIds.includes(waitGuest.clientId)) {
            room.blockedClientIds.push(waitGuest.clientId);
          }
          const socks = this.socketsOf(targetPeerId);
          if (socks) {
            for (const s of socks) {
              this.sendWs(s, {
                type: 'room:rejected',
                reason: body.block ? 'blocked' : 'rejected',
                message: body.block ? 'El anfitrión bloqueó el acceso a esta sala.' : 'El anfitrión no aceptó tu solicitud.',
              });
            }
          }
        }
      } else if (hostAct === 'kick' && targetPeerId) {
        const tIdx = room.peers.findIndex((p) => p.peerId === targetPeerId);
        if (tIdx >= 0 && targetPeerId !== peerId) {
          const target = room.peers[tIdx];
          room.peers.splice(tIdx, 1);
          if (room.meta.emitterPeerId === targetPeerId) {
            room.meta.emitterPeerId = null;
            room.meta.broadcast = defaultBroadcast();
          }
          if (body.block && !room.blockedClientIds.includes(target.clientId)) {
            room.blockedClientIds.push(target.clientId);
          }
          const socks = this.socketsOf(targetPeerId);
          if (socks) {
            for (const s of socks) {
              this.sendWs(s, {
                type: 'room:rejected',
                reason: body.block ? 'blocked' : 'kicked',
                message: body.block ? 'Fuiste bloqueado de esta sala por el anfitrión.' : 'El anfitrión te quitó de esta sala.',
              });
            }
          }
        }
      } else if (hostAct === 'newGuestPass') {
        // Solo con plan: el dueño de la sala tiene que tener pase vigente
        if (!(Number(await passPeers(this.env, room.ownerUserId)) > 0)) {
          this.sendWs(ws, { type: 'room:key', pass: '', expiresAt: 0 });
          return;
        }
        this.newGuestPass(room);
        await addAuditEvent(this.env as never, 'room', sender.name, `Nueva clave en ${room.meta.code}`);
        this.sendWs(ws, { type: 'room:key', pass: room.meta.guestPass, expiresAt: room.meta.guestPassExpiresAt });
      } else if (hostAct === 'endRoom') {
        this.endRoom(room, 'El anfitrión cerró la sala.');
      }
      await this.saveState();
      this.broadcastState();
    }
  }

  private async admitGuest(room: StoredRoomSnapshot, targetPeerId: string): Promise<void> {
    const wIdx = room.waiting.findIndex((w) => w.peerId === targetPeerId);
    if (wIdx < 0) return;
    const waitGuest = room.waiting[wIdx];
    room.waiting.splice(wIdx, 1);
    const socks = this.socketsOf(targetPeerId);
    const cap = await this.capacity(room);
    if (room.peers.length >= cap) {
      if (socks) {
        for (const s of socks) {
          this.sendWs(s, {
            type: 'room:rejected',
            reason: 'full',
            message: this.fullMessage(cap),
          });
        }
      }
    } else {
      if (!room.admittedClientIds.includes(waitGuest.clientId)) {
        room.admittedClientIds.push(waitGuest.clientId);
      }
      const info: PeerInfo = {
        peerId: waitGuest.peerId,
        clientId: waitGuest.clientId,
        name: waitGuest.name,
        initial: waitGuest.initial,
        role: 'guest',
        micOn: false,
        micLocked: true,
        camOn: Boolean(waitGuest.camOn),
        isEmitter: false,
        handRaised: false,
        screenSharing: false,
        speaking: false,
        joinedAt: Date.now(),
      };
      info.socials = room.socials?.[info.clientId];
      info.micHeld = room.heldClientIds?.includes(info.clientId) || undefined;
      info.camAsked = (!info.camOn && room.askedCamClientIds?.includes(info.clientId)) || undefined;
      room.benchedClientIds = (room.benchedClientIds || []).filter((id) => id !== info.clientId);
      room.peers.push(info);
      const admittedAccount = room.accounts?.[info.clientId];
      if (admittedAccount) await openUsage(this.env, admittedAccount, room.meta.code, targetPeerId, room.peers.length - 1);
      if (socks) {
        for (const s of socks) {
          this.setMeta(s, { peerId: targetPeerId, status: 'active', seen: Date.now() });
          this.sendWs(s, {
            type: 'room:joined',
            self: info,
            peers: room.peers,
            waiting: [],
            messages: room.messages.filter((m) => !m.toPeerId || m.toPeerId === targetPeerId),
            meta: publicMeta(room.meta),
          });
        }
      }
    }
  }

  // Uno (targetPeerId) o todos menos el anfitrión
  private sendToWaiting(room: StoredRoomSnapshot, hostPeerId: string, targetPeerId: string | null): void {
    const targets = room.peers.filter((p) => p.peerId !== hostPeerId && (!targetPeerId || p.peerId === targetPeerId));
    if (!targets.length) return;
    for (const p of targets) {
      room.benchedClientIds = [...(room.benchedClientIds || []).filter((id) => id !== p.clientId), p.clientId];
      room.peers = room.peers.filter((x) => x.peerId !== p.peerId);
      if (room.meta.emitterPeerId === p.peerId) {
        room.meta.emitterPeerId = null;
        room.meta.broadcast = defaultBroadcast();
      }
      if (room.meta.spotlightPeerId === p.peerId) room.meta.spotlightPeerId = null;
      // Si está ausente (sin conexión) no se lista: al volver cae en la sala de espera
      const socks = this.socketsOf(p.peerId);
      if (!socks.length) continue;
      room.waiting.push({
        peerId: p.peerId,
        clientId: p.clientId,
        name: p.name,
        initial: p.initial,
        micOn: false,
        camOn: p.camOn,
        requestedAt: Date.now(),
      });
      for (const s of socks) {
        this.setMeta(s, { peerId: p.peerId, status: 'waiting', seen: Date.now() });
        this.sendWs(s, { type: 'room:waiting', roomCode: room.meta.code, name: p.name });
      }
    }
  }

  private async removePeerAndBroadcast(peerId: string): Promise<void> {
    const room = await this.loadState();
    const wasPeer = room.peers.some((p) => p.peerId === peerId);
    const wasWaiting = room.waiting.some((w) => w.peerId === peerId);
    room.peers = room.peers.filter((p) => p.peerId !== peerId);
    room.waiting = room.waiting.filter((w) => w.peerId !== peerId);
    if (room.meta.emitterPeerId === peerId) {
      room.meta.emitterPeerId = null;
      room.meta.broadcast = defaultBroadcast();
    }
    if (room.meta.spotlightPeerId === peerId) {
      room.meta.spotlightPeerId = null;
    }
    if (room.meta.hostId === peerId) {
      const nextHost = room.peers.find((p) => !p.away) || room.peers[0];
      if (nextHost) {
        nextHost.role = 'host';
        this.holdMic(room, nextHost, false);
        this.askCam(room, nextHost, false);
        room.meta.hostId = nextHost.peerId;
      } else {
        room.meta.hostId = null;
      }
    }
    if (wasPeer) await closeUsage(this.env, room.meta.code, peerId);
    if (wasPeer || wasWaiting) {
      if (room.peers.length === 0) this.forgetMeeting(room);
      await this.saveState();
      this.broadcastState();
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const meta = this.metaOf(ws);
    if (!meta) return;
    const others = this.socketsOf(meta.peerId).filter((s) => s !== ws);
    if (others.length === 0) {
      await this.loadState();
      await this.dropOrAway(meta.peerId);
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}
