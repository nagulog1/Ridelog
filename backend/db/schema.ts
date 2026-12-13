import { pgTable, text, timestamp, boolean, doublePrecision, jsonb, index, integer, bigint, primaryKey } from 'drizzle-orm/pg-core';

/* Better Auth core tables (user, session, account, verification). */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  // Profile: set from the Profile page through PATCH /api/me (never from sign-up).
  username: text('username').unique(),
  bio: text('bio'),
  vehicle: text('vehicle'),
  city: text('city'),
  units: text('units').notNull().default('km'),
  weeklyGoalKm: integer('weekly_goal_km').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (t) => [index('session_user_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('account_user_idx').on(t.userId)]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/* Better Auth's rate-limit counters (rateLimit.storage = 'database'), shared by every serverless instance. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/* Fixed-window counters for the RideLog API (see server/limit.ts). windowStart is epoch ms. */
export const apiRateLimit = pgTable('api_rate_limit', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: bigint('window_start', { mode: 'number' }).notNull(),
});

/* Profile photos live outside the user row so every session check stays small. data is base64. */
export const avatar = pgTable('avatar', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  mime: text('mime').notNull(),
  data: text('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/* One row per recorded ride. points: [lat, lng, secondsFromStart, kmh][]. */
export const ride = pgTable('ride', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull().default('Ride'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
  distanceM: doublePrecision('distance_m').notNull(),
  movingS: doublePrecision('moving_s').notNull(),
  elapsedS: doublePrecision('elapsed_s').notNull(),
  maxKmh: doublePrecision('max_kmh').notNull(),
  avgKmh: doublePrecision('avg_kmh').notNull(),
  points: jsonb('points').$type<[number, number, number, number][]>().notNull(),
  // Kept alongside points so the per-rider storage quota is a cheap sum.
  pointCount: integer('point_count').notNull().default(0),
  preview: jsonb('preview').$type<[number, number][]>().notNull(),
  brakes: jsonb('brakes').$type<Brake[]>().notNull(),
  demo: boolean('demo').notNull().default(false),
  // Weather at ride time from Open-Meteo, looked up by the app after the ride. Null until then.
  weather: jsonb('weather').$type<RideWeather>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('ride_user_started_idx').on(t.userId, t.startedAt)]);

/** °C, km/h, mm, WMO weather code, wind from-direction in degrees. */
export type RideWeather = { t: number; feels?: number | null; code: number; wind: number; gust?: number | null; dir: number; rain: number; day: boolean };
export type Brake = { lat: number; lng: number; s: number; from: number; to: number; g: number; jolt: boolean };

/* Social: who follows whom, and kudos on rides. A follower sees the rides of riders they follow. */
export const follow = pgTable('follow', {
  followerId: text('follower_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  followeeId: text('followee_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.followerId, t.followeeId] }), index('follow_followee_idx').on(t.followeeId)]);

export const kudos = pgTable('kudos', {
  rideId: text('ride_id').notNull().references(() => ride.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.rideId, t.userId] }), index('kudos_user_idx').on(t.userId)]);

/* Friends: one row per pair. A request is 'pending' until the other rider accepts; declining deletes it.
   Only accepted friends see each other's rides, key stats and shared places. */
export const friendship = pgTable('friendship', {
  requesterId: text('requester_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  addresseeId: text('addressee_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  status: text('status').$type<'pending' | 'accepted'>().notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.requesterId, t.addresseeId] }), index('friendship_addressee_idx').on(t.addresseeId)]);

/* Pinned places: a spot and a caption. shared = friends can see it. */
export const place = pgTable('place', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  caption: text('caption').notNull().default(''),
  shared: boolean('shared').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('place_user_idx').on(t.userId, t.createdAt)]);

/* RideLog Device (the standalone handlebar unit in firmware/). A rider pairs one with a 6-digit code shown on the
   Profile page; the device then uploads rides with a bearer token. Only SHA-256 hashes of codes and tokens are kept. */
export const device = pgTable('device', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull().default('RideLog Device'),
  tokenHash: text('token_hash').notNull().unique(),
  firmware: text('firmware'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
}, (t) => [index('device_user_idx').on(t.userId)]);

/* Pairing codes: one live code per rider, valid for 10 minutes, deleted when used. */
export const devicePairCode = pgTable('device_pair_code', {
  codeHash: text('code_hash').primaryKey(),
  userId: text('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
