'use strict';
require('dotenv').config();
const { z } = require('zod');

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().min(1),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

  /** "Today" and "this week" (queue numbering, revenue) follow the shop's clock. */
  APP_TIMEZONE: z.string().default('Asia/Bangkok'),

  // ---- seed script only ----
  ADMIN_GMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  SEED_DEMO: flag,
  SEED_PASSWORD: z.string().optional(),
  SEED_LAT: z.coerce.number().min(-90).max(90).default(17.4860),
  SEED_LNG: z.coerce.number().min(-180).max(180).default(101.7223),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const i of parsed.error.issues) console.error(`  - ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}
const env = parsed.data;

if (env.NODE_ENV === 'production' && /replace_with|change_me/i.test(env.JWT_SECRET)) {
  console.error('Refusing to start: JWT_SECRET is still the placeholder from .env.example.');
  process.exit(1);
}
try {
  new Intl.DateTimeFormat('en', { timeZone: env.APP_TIMEZONE });
} catch {
  console.error(`Invalid APP_TIMEZONE: ${env.APP_TIMEZONE}`);
  process.exit(1);
}

module.exports = Object.freeze(env);
