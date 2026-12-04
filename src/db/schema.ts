import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
} from 'drizzle-orm/pg-core';

export const appKv = pgTable('app_kv', {
  k: text('k').primaryKey(),
  v: text('v').notNull(),
});

export const turnCache = pgTable('turn_cache', {
  id: integer('id').primaryKey(),
  data: text('data').notNull(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  uid: text('uid')
    .notNull()
    .unique()
    .default(sql`gen_random_uuid()::text`),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull().default(''),
  passwordSalt: text('password_salt').notNull().default(''),
  role: text('role').notNull().default('user'),
  verified: integer('verified').notNull().default(0),
  verificationCode: text('verification_code'),
  verificationExpiresAt: bigint('verification_expires_at', { mode: 'number' }).notNull().default(0),
  lastCodeSentAt: bigint('last_code_sent_at', { mode: 'number' }).notNull().default(0),
  suiteCode: text('suite_code').notNull(),
  suitePass: text('suite_pass').notNull(),
  plan: text('plan').notNull().default('Prueba gratis'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  lastLoginAt: bigint('last_login_at', { mode: 'number' }).notNull(),
});

export const rooms = pgTable('rooms', {
  code: text('code').primaryKey(),
  pass: text('pass'),
  locked: integer('locked').notNull().default(0),
  waitingRoom: integer('waiting_room').notNull().default(0),
  hostId: text('host_id'),
  spotlightPeerId: text('spotlight_peer_id'),
  emitterPeerId: text('emitter_peer_id'),
  broadcastJson: text('broadcast_json').notNull().default('{}'),
  startedAt: bigint('started_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  blockedClientIds: text('blocked_client_ids').notNull().default('[]'),
  admittedClientIds: text('admitted_client_ids').notNull().default('[]'),
  interactiveJson: text('interactive_json').notNull().default('{}'),
  ended: integer('ended').notNull().default(0),
});

export const roomParticipants = pgTable(
  'room_participants',
  {
    roomCode: text('room_code')
      .notNull()
      .references(() => rooms.code, { onDelete: 'cascade' }),
    peerId: text('peer_id').notNull(),
    clientId: text('client_id').notNull(),
    name: text('name').notNull(),
    initial: text('initial').notNull(),
    role: text('role').notNull(),
    status: text('status').notNull(),
    micOn: integer('mic_on').notNull().default(0),
    camOn: integer('cam_on').notNull().default(1),
    isEmitter: integer('is_emitter').notNull().default(0),
    handRaised: integer('hand_raised').notNull().default(0),
    screenSharing: integer('screen_sharing').notNull().default(0),
    speaking: integer('speaking').notNull().default(0),
    callsSessionId: text('calls_session_id'),
    camTrackName: text('cam_track_name'),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
    lastSeenAt: bigint('last_seen_at', { mode: 'number' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.roomCode, table.peerId] })],
);

export const roomMessages = pgTable('room_messages', {
  id: text('id').primaryKey(),
  roomCode: text('room_code')
    .notNull()
    .references(() => rooms.code, { onDelete: 'cascade' }),
  fromPeerId: text('from_peer_id').notNull(),
  fromName: text('from_name').notNull(),
  toPeerId: text('to_peer_id'),
  text: text('text').notNull(),
  timestamp: bigint('timestamp', { mode: 'number' }).notNull(),
});

export const roomEvents = pgTable('room_events', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull(),
  targetPeerId: text('target_peer_id'),
  fromPeerId: text('from_peer_id'),
  eventType: text('event_type').notNull(),
  payload: text('payload').notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const auditEvents = pgTable('audit_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  detail: text('detail').notNull(),
  timestamp: bigint('timestamp', { mode: 'number' }).notNull(),
});

export const roomsRelations = relations(rooms, ({ many }) => ({
  participants: many(roomParticipants),
  messages: many(roomMessages),
}));

export const roomParticipantsRelations = relations(roomParticipants, ({ one }) => ({
  room: one(rooms, {
    fields: [roomParticipants.roomCode],
    references: [rooms.code],
  }),
}));

export const roomMessagesRelations = relations(roomMessages, ({ one }) => ({
  room: one(rooms, {
    fields: [roomMessages.roomCode],
    references: [rooms.code],
  }),
}));
