'use strict';
const { z } = require('zod');
const env = require('../config/env');
const { isCalendarDate, todayInTz } = require('../utils/time');

// ------------------------------------------------------------ primitives
const dateStr = z.string().refine(isCalendarDate, 'Expected a real date as YYYY-MM-DD');
const id = z.coerce.number().int().positive();
const idParams = z.object({ id });

/** Query-string numbers arrive as text; an empty string must NOT silently become 0 (a real coordinate). */
const coord = (min, max) => z.preprocess(
  (v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v),
  z.number({ required_error: 'Required', invalid_type_error: 'Must be a number' }).finite().min(min).max(max),
);
const lat = coord(-90, 90);
const lng = coord(-180, 180);

const gmail = z.string().trim().toLowerCase().max(254)
  .regex(/^[a-z0-9._%+-]+@gmail\.com$/, 'Use a Gmail address (name@gmail.com)');
// bcrypt only reads the first 72 BYTES, so cap bytes (not characters).
const password = z.string().min(8, 'At least 8 characters').max(72)
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password must be at most 72 bytes')
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), 'Password needs at least one letter and one number');
// \p{L} + \p{M} so Thai names (vowel and tone marks are combining marks) validate.
const personName = z.string().trim().min(1, 'Required').max(60)
  .regex(/^\p{L}[\p{L}\p{M}' .-]*$/u, 'Letters, spaces, apostrophes, dots and hyphens only');
const nationalId = z.string().trim().regex(/^\d{13}$/, 'National ID must be exactly 13 digits');
const birthDate = dateStr
  .refine((v) => v >= '1900-01-01', 'Birth date is too far in the past')
  .refine((v) => v <= todayInTz(env.APP_TIMEZONE), 'Birth date cannot be in the future');

/** http(s) URL, site-relative path like /samples/cut.svg, or compressed base64 image data URL (<= 700 KB). */
const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const imageRef = z.string().trim().max(750000).refine((v) => {
  if (DATA_IMAGE_RE.test(v)) return true;
  if (v.length <= 2048 && /^\/(?!\/)[\w./%~-]+$/.test(v) && !v.includes('..')) return true;
  if (v.length <= 2048) {
    try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; }
  }
  return false;
}, 'Expected an http(s) URL, a site-relative path, or an uploaded image');

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};

// ------------------------------------------------------------------ auth
const register = z.object({
  gmail, password, first_name: personName, last_name: personName, birth_date: birthDate,
}).strict();
// Login is deliberately loose: a wrong/unknown account must look the same (401), not leak format hints.
const login = z.object({
  gmail: z.string().trim().toLowerCase().min(3).max(254),
  password: z.string().min(1).max(200),
}).strict();

// --------------------------------------------------------- customer side
const bookingNote = z.string().trim().max(200).optional().default('');
const nearbyQuery = z.object({ lat, lng });
const joinQueue = z.object({ barber_id: id, haircut_id: id, lat, lng, note: bookingNote }).strict();
const reviewBody = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).default('') }).strict();
const messageBody = z.object({
  message: z.string().trim().max(500).default(''),
  image_data: imageRef.nullable().optional(),
}).strict().refine((v) => v.message.length > 0 || !!v.image_data, 'Message or photo is required');

// ----------------------------------------------------------- barber side
const statusBody = z.object({ status: z.enum(['cutting', 'almost_done', 'completed', 'cancelled']) }).strict();
const locationBody = z.object({ lat, lng }).strict();
const breakBody = z.object({ is_on_break: z.boolean() }).strict();
const avatarBody = z.object({ avatar_url: imageRef.nullable() }).strict();
const walkInBody = z.object({ haircut_id: id, customer_name: z.string().trim().max(60).optional(), note: bookingNote }).strict();
const scheduleBody = z.object({
  days: z.array(z.object({ date: dateStr, is_available: z.boolean() }).strict()).min(1).max(62),
}).strict();
const scheduleQuery = z.object({ from: dateStr.optional(), to: dateStr.optional() });
const earningsQuery = z.object({ date: dateStr.optional() });
const transactionsQuery = z.object({ ...pagination, from: dateStr.optional(), to: dateStr.optional() });
const skillParams = z.object({ haircutId: id });
const skillBody = z.object({ portfolio_image_url: imageRef.nullable().optional() }).strict();

// ----------------------------------------------------------------- admin
const haircutFields = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).default(''),
  price: z.number().min(0).max(100000),
  duration_minutes: z.number().int().min(5).max(480),
  image_url: imageRef.nullable().optional(),
};
const createHaircut = z.object(haircutFields).strict();
const updateHaircut = z.object(haircutFields).partial().strict();
const createBarber = z.object({
  gmail, password, first_name: personName, last_name: personName, birth_date: birthDate, national_id: nationalId,
}).strict();
const timeHm = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM format');
const updateBarberShop = z.object({
  lat: lat.nullable().optional(),
  lng: lng.nullable().optional(),
  shop_name: z.string().trim().max(100).optional(),
  open_time: timeHm,
  close_time: timeHm,
}).strict();
const shopSettingsBody = z.object({
  promptpay_id: z.string().trim().regex(/^[0-9-]{9,17}$/, 'Use a 10-digit phone number or 13-digit PromptPay ID'),
  shop_name: z.string().trim().min(1).max(80).optional(),
}).strict();

const createReport = z.object({
  barber_id: id,
  booking_id: id.nullable().optional(),
  reason: z.enum(['overcharge', 'rude_behavior', 'no_show', 'hygiene', 'other']),
  extra_amount: z.number().min(0).max(100000).nullable().optional(),
  details: z.string().trim().min(5, 'Please provide at least 5 characters').max(1500),
}).strict();
const updateReport = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  admin_note: z.string().trim().max(1000).optional(),
}).strict();

module.exports = {
  idParams, register, login, nearbyQuery, joinQueue, reviewBody, messageBody, breakBody, avatarBody, walkInBody,
  statusBody, locationBody, scheduleBody, scheduleQuery, earningsQuery, transactionsQuery,
  skillParams, skillBody, createHaircut, updateHaircut, createBarber, updateBarberShop, shopSettingsBody, createReport, updateReport,
};
