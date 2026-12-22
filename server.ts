import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  createSession,
  getUserByToken,
  logAudit,
  mapUserRow,
  optionalAuth,
  rateLimit,
  requireAdmin,
  requireAuth,
} from './server/auth.ts';
import { db, getAppConfig, hashPassword, setAppConfig, sha256, verifyPassword } from './server/db.ts';
import {
  MEDICAL_DISCLAIMER_EN,
  MEDICAL_DISCLAIMER_TA,
  scoreDonorMatch,
  type PublicDonorCandidate,
} from './server/matching.ts';
import {
  BLOOD_GROUPS,
  COMPATIBLE_DONOR_GROUPS,
  DISTRICT_MAP,
  normalizeLocationQuery,
  resolveLocalityMeta,
  TAMIL_NADU_DISTRICTS,
  TAMIL_NADU_LOCALITIES,
  type BloodGroup,
} from './src/shared/districts.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
  },
});

// Lazy Gemini AI client (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Helper: Push bilingual notification + real-time Socket.IO event
function pushNotification(params: {
  userId: string;
  type: string;
  titleEn: string;
  titleTa: string;
  bodyEn: string;
  bodyTa: string;
  linkView?: string;
  relatedId?: string;
}) {
  const id = `ntf-${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title_en, title_ta, body_en, body_ta, link_view, related_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.type,
    params.titleEn,
    params.titleTa,
    params.bodyEn,
    params.bodyTa,
    params.linkView ?? null,
    params.relatedId ?? null
  );
  io.to(`user:${params.userId}`).emit('notification:new', {
    id,
    type: params.type,
    titleEn: params.titleEn,
    titleTa: params.titleTa,
    bodyEn: params.bodyEn,
    bodyTa: params.bodyTa,
    linkView: params.linkView ?? null,
    relatedId: params.relatedId ?? null,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  return id;
}

function notifyAdmins(params: {
  type: string;
  titleEn: string;
  titleTa: string;
  bodyEn: string;
  bodyTa: string;
  relatedId?: string;
}) {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all() as { id: string }[];
  for (const admin of admins) {
    pushNotification({
      userId: admin.id,
      type: params.type,
      titleEn: params.titleEn,
      titleTa: params.titleTa,
      bodyEn: params.bodyEn,
      bodyTa: params.bodyTa,
      linkView: 'admin',
      relatedId: params.relatedId,
    });
  }
  io.to('role:admin').emit('admin:event', { type: params.type, relatedId: params.relatedId });
}

function safeDisplayName(fullName: string): string {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Donor';
  return `${parts[0]} ${parts[parts.length - 1][0]?.toUpperCase() || ''}.`;
}

function hasAdminAccount(): boolean {
  const count = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as { count: number };
  return count.count > 0 || Boolean(process.env.ADMIN_PASSCODE?.trim());
}

// =========================================================================
// Socket.IO Authenticated Real-Time Channels
// =========================================================================
io.use((socket, next) => {
  const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined;
  const found = getUserByToken(token);
  if (!found) {
    next(new Error('UNAUTHORIZED'));
    return;
  }
  socket.data.user = found.user;
  next();
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  socket.join(`user:${user.id}`);
  if (user.role === 'admin') socket.join('role:admin');

  // Join conversation room only if authorized participant
  socket.on('conversation:join', (conversationId: unknown) => {
    if (typeof conversationId !== 'string') return;
    const conv = db
      .prepare('SELECT participant_a, participant_b FROM conversations WHERE id = ?')
      .get(conversationId) as { participant_a: string; participant_b: string } | undefined;
    if (!conv) return;
    if (conv.participant_a === user.id || conv.participant_b === user.id || user.role === 'admin') {
      socket.join(`conv:${conversationId}`);
    }
  });

  socket.on('conversation:leave', (conversationId: unknown) => {
    if (typeof conversationId === 'string') {
      socket.leave(`conv:${conversationId}`);
    }
  });
});

// =========================================================================
// Public Stats, Districts, Hospitals, Announcements, Feedback
// =========================================================================
app.get('/api/meta/stats', (_req, res) => {
  const totalDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles WHERE consent_given = 1 AND hide_from_directory = 0').get() as { c: number }).c;
  const availableDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles WHERE consent_given = 1 AND hide_from_directory = 0 AND is_available = 1').get() as { c: number }).c;
  const verifiedDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles WHERE consent_given = 1 AND hide_from_directory = 0 AND is_verified = 1').get() as { c: number }).c;
  const districtsCovered = (db.prepare('SELECT COUNT(DISTINCT district) as c FROM donor_profiles WHERE consent_given = 1').get() as { c: number }).c;
  const totalRequests = (db.prepare('SELECT COUNT(*) as c FROM emergency_requests').get() as { c: number }).c;
  const fulfilledRequests = (db.prepare("SELECT COUNT(*) as c FROM emergency_requests WHERE status IN ('fulfilled','completed')").get() as { c: number }).c;
  const activeEmergencyRequests = (db.prepare("SELECT COUNT(*) as c FROM emergency_requests WHERE status IN ('pending','notified','accepted')").get() as { c: number }).c;
  const totalDonations = (db.prepare('SELECT COUNT(*) as c FROM donations').get() as { c: number }).c;

  const districtCounts = db
    .prepare(
      `SELECT district,
              COUNT(*) as total,
              SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) as available,
              SUM(CASE WHEN is_verified = 1 THEN 1 ELSE 0 END) as verified
       FROM donor_profiles
       WHERE consent_given = 1 AND hide_from_directory = 0
       GROUP BY district`
    )
    .all() as { district: string; total: number; available: number; verified: number }[];

  const bloodGroupCounts = db
    .prepare(
      `SELECT blood_group as bloodGroup,
              COUNT(*) as total,
              SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) as available
       FROM donor_profiles
       WHERE consent_given = 1 AND hide_from_directory = 0
       GROUP BY blood_group`
    )
    .all() as { bloodGroup: string; total: number; available: number }[];

  res.json({
    totalDonors,
    availableDonors,
    verifiedDonors,
    districtsCovered,
    totalDistricts: TAMIL_NADU_DISTRICTS.length,
    totalRequests,
    fulfilledRequests,
    activeEmergencyRequests,
    totalDonations,
    districtCounts,
    bloodGroupCounts,
    adminSetupRequired: !hasAdminAccount(),
    aiConfigured: Boolean(getGeminiClient()),
  });
});

app.get('/api/meta/hospitals', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim() : null;
  const rows = district
    ? db.prepare('SELECT * FROM hospitals WHERE district = ? ORDER BY name ASC').all(district)
    : db.prepare('SELECT * FROM hospitals ORDER BY district ASC, name ASC').all();
  res.json({ hospitals: rows });
});

app.get('/api/meta/announcements', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim() : null;
  const rows = district
    ? db.prepare('SELECT * FROM announcements WHERE district IS NULL OR district = ? ORDER BY created_at DESC LIMIT 10').all(district)
    : db.prepare('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 10').all();
  res.json({ announcements: rows });
});

app.get('/api/meta/feedback', (_req, res) => {
  const rows = db.prepare('SELECT id, name, district, rating, comment, created_at FROM feedback ORDER BY created_at DESC LIMIT 12').all();
  res.json({ feedback: rows });
});

app.post('/api/feedback', optionalAuth, rateLimit(10, 60000, 'feedback'), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    district: z.string().trim().max(60).optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(10).max(600),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all feedback fields.', details: parsed.error.flatten() });
    return;
  }
  const id = `fb-${crypto.randomUUID()}`;
  db.prepare('INSERT INTO feedback (id, user_id, name, district, rating, comment) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    req.user?.id ?? null,
    parsed.data.name,
    parsed.data.district || null,
    parsed.data.rating,
    parsed.data.comment
  );
  res.status(201).json({ id, success: true });
});

// =========================================================================
// Auth: Registration, Login, Admin First-Run Claim, Reset, Verification, Profile
// =========================================================================
const registerDonorSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(8).max(20),
  bloodGroup: z.enum(BLOOD_GROUPS),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district'),
  city: z.string().trim().min(2).max(80),
  town: z.string().trim().max(80).optional().or(z.literal('')),
  village: z.string().trim().max(80).optional().or(z.literal('')),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
  isAvailable: z.boolean().default(true),
  preferredLanguage: z.enum(['en', 'ta']).default('en'),
  consentGiven: z.literal(true),
});

const registerRequesterSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(8).max(20),
  district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district'),
  city: z.string().trim().min(2).max(80),
  town: z.string().trim().max(80).optional().or(z.literal('')),
  village: z.string().trim().max(80).optional().or(z.literal('')),
  pincode: z.string().trim().regex(/^\d{6}$/).optional().or(z.literal('')),
  preferredLanguage: z.enum(['en', 'ta']).default('en'),
});

app.get('/api/auth/admin-status', (_req, res) => {
  res.json({
    setupRequired: !hasAdminAccount(),
    envConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
  });
});

app.post('/api/auth/admin-claim', rateLimit(5, 60000, 'admin-claim'), (req, res) => {
  if (hasAdminAccount()) {
    res.status(409).json({ error: 'Administrator account has already been configured.' });
    return;
  }
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    password: z.string().min(8).max(128),
    district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district').default('Chennai'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid administrator setup details.', details: parsed.error.flatten() });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = `adm-${crypto.randomUUID()}`;
  const hash = hashPassword(parsed.data.password);
  const tx = db.transaction(() => {
    const check = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number };
    if (check.c > 0) throw new Error('ALREADY_CLAIMED');
    db.prepare(
      `INSERT INTO users (id, full_name, display_name, email, password_hash, role, district, city, preferred_language, email_verified)
       VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 'en', 1)`
    ).run(id, parsed.data.fullName, parsed.data.fullName, email, hash, parsed.data.district, parsed.data.district);
    setAppConfig('admin_claimed', 'true');
  });

  try {
    tx();
  } catch {
    res.status(409).json({ error: 'Administrator account has already been claimed.' });
    return;
  }

  logAudit(id, 'admin_claimed', 'user', id, { email });
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  const { token } = createSession(id);
  res.status(201).json({ token, user: mapUserRow(userRow), donorProfile: null });
});

app.post('/api/auth/register-donor', rateLimit(10, 60000, 'reg-donor'), (req, res) => {
  const parsed = registerDonorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please verify all donor registration fields.', details: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  // Validate age >= 18 and <= 65 reminder
  const dob = new Date(data.dateOfBirth);
  const ageYears = (Date.now() - dob.getTime()) / (365.25 * 86400000);
  if (Number.isNaN(ageYears) || ageYears < 18 || ageYears > 70) {
    res.status(400).json({ error: 'Donors must be between 18 and 70 years of age to register.' });
    return;
  }

  const email = data.email.toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const dMeta = DISTRICT_MAP[data.district];
  const locMeta = resolveLocalityMeta(data.district, data.town || data.village || data.city);
  const baseLat = locMeta?.lat ?? dMeta.lat;
  const baseLng = locMeta?.lng ?? dMeta.lng;
  const jitterLat = Number((baseLat + (Math.random() - 0.5) * 0.025).toFixed(4));
  const jitterLng = Number((baseLng + (Math.random() - 0.5) * 0.025).toFixed(4));
  const userId = `usr-${crypto.randomUUID()}`;
  const displayName = safeDisplayName(data.fullName);
  const approxArea = data.village?.trim() || data.town?.trim() || data.city.trim();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, full_name, display_name, email, password_hash, role, phone, district, city, town, village, pincode, preferred_language, email_verified)
       VALUES (?, ?, ?, ?, ?, 'donor', ?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(
      userId,
      data.fullName,
      displayName,
      email,
      hashPassword(data.password),
      data.phone,
      data.district,
      data.city,
      data.town || null,
      data.village || null,
      data.pincode,
      data.preferredLanguage
    );

    db.prepare(
      `INSERT INTO donor_profiles (user_id, blood_group, date_of_birth, district, city, town, village, pincode, approximate_location, approx_lat, approx_lng, is_available, is_verified, consent_given, is_sample)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 0)`
    ).run(
      userId,
      data.bloodGroup,
      data.dateOfBirth,
      data.district,
      data.city,
      data.town || null,
      data.village || null,
      data.pincode,
      `${approxArea} Area`,
      jitterLat,
      jitterLng,
      data.isAvailable ? 1 : 0
    );
  });

  tx();

  pushNotification({
    userId,
    type: 'welcome',
    titleEn: 'Welcome to LIFELINE AI',
    titleTa: 'LIFELINE AI-க்கு வரவேற்கிறோம்',
    bodyEn: 'Your donor profile is active. Please verify your email in Account Settings to strengthen trust.',
    bodyTa: 'உங்கள் கொடையாளர் சுயவிவரம் செயலில் உள்ளது. நம்பகத்தன்மையை உயர்த்த மின்னஞ்சலைச் சரிபார்க்கவும்.',
    linkView: 'dashboard',
  });
  notifyAdmins({
    type: 'new_donor',
    titleEn: `New donor registered in ${data.district}`,
    titleTa: `${data.district} மாவட்டத்தில் புதிய கொடையாளர்`,
    bodyEn: `${displayName} (${data.bloodGroup}) awaits verification review.`,
    bodyTa: `${displayName} (${data.bloodGroup}) சரிபார்ப்புக்காகக் காத்திருக்கிறார்.`,
    relatedId: userId,
  });

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  const donorProfile = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(userId);
  const { token } = createSession(userId);
  res.status(201).json({ token, user: mapUserRow(userRow), donorProfile });
});

app.post('/api/auth/register-requester', rateLimit(10, 60000, 'reg-req'), (req, res) => {
  const parsed = registerRequesterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please verify all registration fields.', details: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  const email = data.email.toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO users (id, full_name, display_name, email, password_hash, role, phone, district, city, pincode, preferred_language, email_verified)
     VALUES (?, ?, ?, ?, ?, 'requester', ?, ?, ?, ?, ?, 0)`
  ).run(
    userId,
    data.fullName,
    safeDisplayName(data.fullName),
    email,
    hashPassword(data.password),
    data.phone,
    data.district,
    data.city,
    data.pincode || null,
    data.preferredLanguage
  );

  pushNotification({
    userId,
    type: 'welcome',
    titleEn: 'Welcome to LIFELINE AI',
    titleTa: 'LIFELINE AI-க்கு வரவேற்கிறோம்',
    bodyEn: 'Search donors by district or raise an emergency blood request whenever needed.',
    bodyTa: 'மாவட்ட வாரியாக கொடையாளர்களைத் தேடவும் அல்லது அவசர இரத்தக் கோரிக்கையைப் பதிவு செய்யவும்.',
    linkView: 'dashboard',
  });

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  const { token } = createSession(userId);
  res.status(201).json({ token, user: mapUserRow(userRow), donorProfile: null });
});

app.post('/api/auth/login', rateLimit(15, 60000, 'login'), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
    role: z.enum(['donor', 'requester', 'admin']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();

  // Optional environment-configured admin override
  const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
  const envAdminEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@lifeline.ai').toLowerCase();
  if (
    parsed.data.role === 'admin' &&
    envAdminPasscode &&
    email === envAdminEmail &&
    crypto.timingSafeEqual(
      Buffer.from(sha256(parsed.data.password)),
      Buffer.from(sha256(envAdminPasscode))
    )
  ) {
    let adminRow = db.prepare("SELECT * FROM users WHERE email = ? AND role = 'admin'").get(email) as
      | Record<string, unknown>
      | undefined;
    if (!adminRow) {
      const id = `adm-env-${crypto.randomUUID()}`;
      db.prepare(
        `INSERT INTO users (id, full_name, display_name, email, password_hash, role, district, city, preferred_language, email_verified)
         VALUES (?, 'Platform Administrator', 'Administrator', ?, ?, 'admin', 'Chennai', 'Chennai', 'en', 1)`
      ).run(id, email, hashPassword(envAdminPasscode));
      adminRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
    }
    const { token } = createSession(String(adminRow.id));
    res.json({ token, user: mapUserRow(adminRow), donorProfile: null });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1').get(email) as
    | Record<string, unknown>
    | undefined;
  if (!userRow || !verifyPassword(parsed.data.password, String(userRow.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (parsed.data.role === 'admin' && userRow.role !== 'admin') {
    res.status(403).json({ error: 'This account does not have administrator access.' });
    return;
  }

  const user = mapUserRow(userRow);
  const donorProfile =
    user.role === 'donor'
      ? db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(user.id)
      : null;
  const { token } = createSession(user.id);
  res.json({ token, user, donorProfile });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  res.json({ success: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const donorProfile =
    req.user!.role === 'donor'
      ? db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(req.user!.id)
      : null;
  res.json({ user: req.user, donorProfile });
});

app.post('/api/auth/forgot-password', rateLimit(5, 60000, 'forgot'), (req, res) => {
  const schema = z.object({ email: z.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email.toLowerCase()) as
    | { id: string }
    | undefined;
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      `rst-${crypto.randomUUID()}`,
      user.id,
      sha256(rawToken),
      expires
    );
  }
  // Generic response prevents account enumeration
  res.json({
    success: true,
    message: 'If an account matches that email, password reset instructions have been queued.',
  });
});

app.post('/api/auth/verify-email', requireAuth, (req, res) => {
  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(req.user!.id);
  pushNotification({
    userId: req.user!.id,
    type: 'security',
    titleEn: 'Email Verified',
    titleTa: 'மின்னஞ்சல் சரிபார்க்கப்பட்டது',
    bodyEn: 'Your email address has been verified on your LIFELINE AI account.',
    bodyTa: 'உங்கள் LIFELINE AI கணக்கில் மின்னஞ்சல் முகவரி சரிபார்க்கப்பட்டது.',
  });
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ user: mapUserRow(updated) });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(8).max(20).optional(),
    district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district').optional(),
    city: z.string().trim().min(2).max(80).optional(),
    town: z.string().trim().max(80).optional().or(z.literal('')),
    village: z.string().trim().max(80).optional().or(z.literal('')),
    pincode: z.string().trim().regex(/^\d{6}$/).optional().or(z.literal('')),
    preferredLanguage: z.enum(['en', 'ta']).optional(),
    themePreference: z.enum(['light', 'dark']).optional(),
    isAvailable: z.boolean().optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    lastDonationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
    consentGiven: z.boolean().optional(),
    hideFromDirectory: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update values.', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const userId = req.user!.id;

  const currentUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  const newFullName = d.fullName ?? String(currentUser.full_name);
  const newDistrict = d.district ?? String(currentUser.district);
  const newCity = d.city ?? String(currentUser.city);
  const newTown = d.town !== undefined ? (d.town || null) : (currentUser.town ? String(currentUser.town) : null);
  const newVillage = d.village !== undefined ? (d.village || null) : (currentUser.village ? String(currentUser.village) : null);

  db.prepare(
    `UPDATE users SET full_name = ?, display_name = ?, phone = ?, district = ?, city = ?, town = ?, village = ?, pincode = ?, preferred_language = ?, theme_preference = ?
     WHERE id = ?`
  ).run(
    newFullName,
    req.user!.role === 'admin' ? newFullName : safeDisplayName(newFullName),
    d.phone ?? currentUser.phone,
    newDistrict,
    newCity,
    newTown,
    newVillage,
    d.pincode !== undefined ? (d.pincode || null) : currentUser.pincode,
    d.preferredLanguage ?? currentUser.preferred_language,
    d.themePreference ?? currentUser.theme_preference,
    userId
  );

  let donorProfile = null;
  if (req.user!.role === 'donor') {
    const dp = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(userId) as Record<string, unknown>;
    if (dp) {
      const dMeta = DISTRICT_MAP[newDistrict];
      const locMeta = resolveLocalityMeta(newDistrict, newTown || newVillage || newCity);
      const lat = d.district && d.district !== dp.district ? Number(((locMeta?.lat ?? dMeta.lat) + (Math.random() - 0.5) * 0.025).toFixed(4)) : dp.approx_lat;
      const lng = d.district && d.district !== dp.district ? Number(((locMeta?.lng ?? dMeta.lng) + (Math.random() - 0.5) * 0.025).toFixed(4)) : dp.approx_lng;
      const approxArea = newVillage || newTown || newCity;
      db.prepare(
        `UPDATE donor_profiles
         SET blood_group = ?, district = ?, city = ?, town = ?, village = ?, pincode = ?, approximate_location = ?, approx_lat = ?, approx_lng = ?,
             is_available = ?, consent_given = ?, hide_from_directory = ?, last_donation_date = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        d.bloodGroup ?? dp.blood_group,
        newDistrict,
        newCity,
        newTown,
        newVillage,
        d.pincode !== undefined ? (d.pincode || null) : dp.pincode,
        `${approxArea} Area`,
        lat,
        lng,
        d.isAvailable !== undefined ? (d.isAvailable ? 1 : 0) : dp.is_available,
        d.consentGiven !== undefined ? (d.consentGiven ? 1 : 0) : dp.consent_given,
        d.hideFromDirectory !== undefined ? (d.hideFromDirectory ? 1 : 0) : dp.hide_from_directory,
        d.lastDonationDate !== undefined ? (d.lastDonationDate || null) : dp.last_donation_date,
        userId
      );
    }
    donorProfile = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(userId);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  res.json({ user: mapUserRow(updated), donorProfile });
});

// =========================================================================
// LOCATION AUTOCOMPLETE (DISTRICTS, CITIES, TOWNS, VILLAGES, PINCODES)
// Privacy-safe: returns aggregate donor counts, never personal donor info
// =========================================================================
app.get('/api/locations/suggest', (req, res) => {
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const q = normalizeLocationQuery(rawQ);
  const districtFilter = typeof req.query.district === 'string' && DISTRICT_MAP[req.query.district]
    ? req.query.district
    : '';

  const donorDistrictCounts = new Map<string, number>();
  for (const row of db
    .prepare('SELECT district, COUNT(*) as c FROM donor_profiles WHERE consent_given = 1 AND hide_from_directory = 0 GROUP BY district')
    .all() as { district: string; c: number }[]) {
    donorDistrictCounts.set(row.district, row.c);
  }

  const donorLocalityCounts = new Map<string, number>();
  for (const row of db
    .prepare('SELECT district, city, town, village, pincode, COUNT(*) as c FROM donor_profiles WHERE consent_given = 1 AND hide_from_directory = 0 GROUP BY district, city, town, village, pincode')
    .all() as { district: string; city: string; town: string | null; village: string | null; pincode: string | null; c: number }[]) {
    const cityKey = `${row.district}|${row.city.toLowerCase()}`;
    donorLocalityCounts.set(cityKey, (donorLocalityCounts.get(cityKey) || 0) + row.c);
    if (row.town) {
      const tKey = `${row.district}|${row.town.toLowerCase()}`;
      if (tKey !== cityKey) donorLocalityCounts.set(tKey, (donorLocalityCounts.get(tKey) || 0) + row.c);
    }
    if (row.village) {
      const vKey = `${row.district}|${row.village.toLowerCase()}`;
      if (vKey !== cityKey) donorLocalityCounts.set(vKey, (donorLocalityCounts.get(vKey) || 0) + row.c);
    }
    if (row.pincode) {
      const pKey = `pin|${row.pincode}`;
      donorLocalityCounts.set(pKey, (donorLocalityCounts.get(pKey) || 0) + row.c);
    }
  }

  type Suggestion = {
    type: 'district' | 'city' | 'town' | 'village' | 'pincode';
    label: string;
    tamilLabel: string;
    district: string;
    city?: string;
    pincode?: string;
    approxLat: number;
    approxLng: number;
    donorCount: number;
    rank: number;
  };

  const results: Suggestion[] = [];
  const seen = new Set<string>();

  const matchesText = (target: string, aliases: string[] = [], tamil = '') => {
    if (!q) return true;
    const norm = normalizeLocationQuery(target);
    if (norm.includes(q)) return true;
    if (tamil && tamil.toLowerCase().includes(rawQ.toLowerCase())) return true;
    return aliases.some((a) => normalizeLocationQuery(a).includes(q));
  };

  // Districts
  for (const d of TAMIL_NADU_DISTRICTS) {
    if (districtFilter && d.name !== districtFilter) continue;
    if (matchesText(d.name, d.aliases, d.tamilName)) {
      const key = `dist:${d.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const exactStart = normalizeLocationQuery(d.name).startsWith(q) ? 10 : 0;
      results.push({
        type: 'district',
        label: d.name,
        tamilLabel: d.tamilName,
        district: d.name,
        approxLat: d.lat,
        approxLng: d.lng,
        donorCount: donorDistrictCounts.get(d.name) || 0,
        rank: 100 + exactStart + (donorDistrictCounts.get(d.name) || 0),
      });
    }
  }

  // Known cities, towns, villages & pincodes
  for (const loc of TAMIL_NADU_LOCALITIES) {
    if (districtFilter && loc.district !== districtFilter) continue;
    const nameMatch = matchesText(loc.name, loc.aliases, loc.tamilName);
    const pinMatch = q.length >= 2 && /^\d+$/.test(q) && loc.pincode.startsWith(q);
    if (nameMatch || pinMatch) {
      const key = `loc:${loc.district}:${loc.name}:${loc.pincode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const count = donorLocalityCounts.get(`${loc.district}|${loc.name.toLowerCase()}`) || 0;
      const pinBoost = pinMatch ? 40 : 0;
      const exactStart = normalizeLocationQuery(loc.name).startsWith(q) ? 20 : 0;
      results.push({
        type: pinMatch ? 'pincode' : loc.type,
        label: pinMatch ? `${loc.pincode} — ${loc.name}` : loc.name,
        tamilLabel: loc.tamilName,
        district: loc.district,
        city: loc.name,
        pincode: loc.pincode,
        approxLat: loc.lat,
        approxLng: loc.lng,
        donorCount: pinMatch ? donorLocalityCounts.get(`pin|${loc.pincode}`) || count : count,
        rank: 90 + pinBoost + exactStart + count,
      });
    }
  }

  // Also include any custom donor-registered cities/towns/villages/pincodes from SQLite
  if (q.length >= 2) {
    const dbRows = db
      .prepare(
        `SELECT district, city, town, village, pincode, AVG(approx_lat) as lat, AVG(approx_lng) as lng, COUNT(*) as c
         FROM donor_profiles
         WHERE consent_given = 1 AND hide_from_directory = 0
           AND (LOWER(city) LIKE ? OR LOWER(COALESCE(town,'')) LIKE ? OR LOWER(COALESCE(village,'')) LIKE ? OR COALESCE(pincode,'') LIKE ?)
         GROUP BY district, city, town, village, pincode
         LIMIT 25`
      )
      .all(`%${q}%`, `%${q}%`, `%${q}%`, `${q}%`) as Array<{
      district: string;
      city: string;
      town: string | null;
      village: string | null;
      pincode: string | null;
      lat: number;
      lng: number;
      c: number;
    }>;

    for (const r of dbRows) {
      if (districtFilter && r.district !== districtFilter) continue;
      const isPin = /^\d{3,}$/.test(q) && r.pincode?.startsWith(q);
      const label = isPin && r.pincode ? `${r.pincode} — ${r.village || r.town || r.city}` : (r.village || r.town || r.city);
      const key = `db:${r.district}:${label.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        type: isPin ? 'pincode' : r.village ? 'village' : r.town ? 'town' : 'city',
        label,
        tamilLabel: label,
        district: r.district,
        city: r.city,
        pincode: r.pincode || undefined,
        approxLat: Number(Number(r.lat).toFixed(4)),
        approxLng: Number(Number(r.lng).toFixed(4)),
        donorCount: r.c,
        rank: 75 + r.c,
      });
    }
  }

  results.sort((a, b) => b.rank - a.rank);
  res.json({
    suggestions: results.slice(0, q ? 12 : 8).map(({ rank: _r, ...rest }) => rest),
  });
});

// =========================================================================
// STRICT LOCATION-BASED DONOR SEARCH (BACKEND SQL ENFORCED)
// Supports district, city, town, village, pincode & spelling aliases.
// NEVER returns phone numbers, emails, pincodes, or exact addresses!
// =========================================================================
app.get('/api/donors', optionalAuth, (req, res) => {
  const rawLocation = typeof (req.query.location ?? req.query.q) === 'string'
    ? String(req.query.location ?? req.query.q).trim()
    : '';
  const normLoc = normalizeLocationQuery(rawLocation);
  let district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim() : '';
  const bloodGroup = typeof req.query.bloodGroup === 'string' && BLOOD_GROUPS.includes(req.query.bloodGroup as BloodGroup)
    ? (req.query.bloodGroup as BloodGroup)
    : undefined;
  const includeCompatible = req.query.includeCompatible === 'true';
  const availableOnly = req.query.available === 'true';
  const verifiedOnly = req.query.verified === 'true';
  const city = typeof req.query.city === 'string' && req.query.city.trim() ? normalizeLocationQuery(req.query.city) : '';
  const pincodeQuery = typeof req.query.pincode === 'string' && /^\d{3,6}$/.test(req.query.pincode.trim())
    ? req.query.pincode.trim()
    : '';
  const maxDistance = req.query.maxDistance ? Number(req.query.maxDistance) : undefined;
  const expandNearby = req.query.expandNearby === 'true';

  if (district && !DISTRICT_MAP[district]) {
    res.status(400).json({ error: 'Selected district is not recognized.' });
    return;
  }

  // Resolve free-text location query into strict backend criteria (handles spelling variants & Tamil names!)
  let matchedDistrictFromQuery: string | null = null;
  let matchedLocalityTerms: string[] = [];
  let matchedPincodeFromQuery: string | null = pincodeQuery || null;

  if (normLoc) {
    if (/^\d{4,6}$/.test(normLoc)) {
      matchedPincodeFromQuery = normLoc;
    } else {
      // Check exact / alias district match first
      const exactDist = TAMIL_NADU_DISTRICTS.find(
        (d) =>
          normalizeLocationQuery(d.name) === normLoc ||
          d.tamilName === rawLocation ||
          (d.aliases || []).some((a) => normalizeLocationQuery(a) === normLoc)
      );
      if (exactDist) {
        matchedDistrictFromQuery = exactDist.name;
        if (!district) district = exactDist.name;
      } else {
        // Check locality / alias match (e.g., "palai" -> "Palayamkottai")
        const matchedLocs = TAMIL_NADU_LOCALITIES.filter(
          (l) =>
            normalizeLocationQuery(l.name).includes(normLoc) ||
            l.tamilName.includes(rawLocation) ||
            (l.aliases || []).some((a) => normalizeLocationQuery(a).includes(normLoc))
        );
        if (matchedLocs.length > 0) {
          matchedLocalityTerms = Array.from(new Set(matchedLocs.map((l) => l.name.toLowerCase())));
          if (!district && matchedLocs.length === 1) {
            district = matchedLocs[0].district;
          }
        } else {
          matchedLocalityTerms = [normLoc];
        }
      }
    }
  }

  const hasExactLocalityFilter = Boolean(city || matchedLocalityTerms.length > 0 || matchedPincodeFromQuery);
  const effectiveCenterDistrict =
    district ||
    (matchedPincodeFromQuery
      ? (TAMIL_NADU_LOCALITIES.find((l) => l.pincode.startsWith(matchedPincodeFromQuery!))?.district ?? '')
      : '');

  const buildQuery = (districts: string[], relaxLocality: boolean) => {
    const conditions: string[] = ['dp.consent_given = 1', 'dp.hide_from_directory = 0', 'u.is_active = 1'];
    const params: unknown[] = [];

    if (districts.length > 0) {
      conditions.push(`dp.district IN (${districts.map(() => '?').join(',')})`);
      params.push(...districts);
    }

    if (!relaxLocality) {
      if (matchedPincodeFromQuery) {
        if (matchedPincodeFromQuery.length === 6) {
          conditions.push('dp.pincode = ?');
          params.push(matchedPincodeFromQuery);
        } else {
          conditions.push('dp.pincode LIKE ?');
          params.push(`${matchedPincodeFromQuery}%`);
        }
      }

      if (city) {
        conditions.push(
          '(LOWER(dp.city) LIKE ? OR LOWER(COALESCE(dp.town, \'\')) LIKE ? OR LOWER(COALESCE(dp.village, \'\')) LIKE ?)'
        );
        params.push(`%${city}%`, `%${city}%`, `%${city}%`);
      }

      if (matchedLocalityTerms.length > 0) {
        const subClauses = matchedLocalityTerms.map(
          () => '(LOWER(dp.city) LIKE ? OR LOWER(COALESCE(dp.town, \'\')) LIKE ? OR LOWER(COALESCE(dp.village, \'\')) LIKE ?)'
        );
        conditions.push(`(${subClauses.join(' OR ')})`);
        for (const term of matchedLocalityTerms) {
          params.push(`%${term}%`, `%${term}%`, `%${term}%`);
        }
      }
    }

    if (bloodGroup) {
      if (includeCompatible) {
        const compat = COMPATIBLE_DONOR_GROUPS[bloodGroup];
        conditions.push(`dp.blood_group IN (${compat.map(() => '?').join(',')})`);
        params.push(...compat);
      } else {
        conditions.push('dp.blood_group = ?');
        params.push(bloodGroup);
      }
    }

    if (availableOnly) {
      conditions.push('dp.is_available = 1');
    }
    if (verifiedOnly) {
      conditions.push('dp.is_verified = 1');
    }

    const sql = `
      SELECT
        u.id,
        u.display_name,
        u.preferred_language,
        dp.blood_group,
        dp.district,
        dp.city,
        dp.town,
        dp.village,
        dp.approximate_location,
        dp.approx_lat,
        dp.approx_lng,
        dp.is_available,
        dp.is_verified,
        dp.last_donation_date,
        dp.donation_count,
        dp.is_sample
      FROM donor_profiles dp
      JOIN users u ON u.id = dp.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY dp.is_available DESC, dp.is_verified DESC, dp.donation_count DESC
      LIMIT 150
    `;
    return db.prepare(sql).all(...params) as Record<string, unknown>[];
  };

  const mapCandidate = (row: Record<string, unknown>, isNearbyResult = false): PublicDonorCandidate => ({
    id: String(row.id),
    displayName: String(row.display_name),
    bloodGroup: row.blood_group as BloodGroup,
    district: String(row.district),
    city: String(row.city),
    town: row.town ? String(row.town) : null,
    village: row.village ? String(row.village) : null,
    approximateLocation: String(row.approximate_location),
    approxLat: Number(row.approx_lat),
    approxLng: Number(row.approx_lng),
    isAvailable: Boolean(row.is_available),
    isVerified: Boolean(row.is_verified),
    lastDonationDate: row.last_donation_date ? String(row.last_donation_date) : null,
    donationCount: Number(row.donation_count),
    preferredLanguage: row.preferred_language === 'ta' ? 'ta' : 'en',
    isSample: Boolean(row.is_sample),
    matchedBy: isNearbyResult
      ? 'nearby'
      : matchedPincodeFromQuery
        ? 'pincode'
        : matchedLocalityTerms.length > 0 || city
          ? row.village
            ? 'village'
            : row.town
              ? 'town'
              : 'city'
          : 'district',
  });

  // Strict exact-location / district isolation (NEVER auto-expands without user consent!)
  let rawRows = buildQuery(district ? [district] : [], false);
  const exactIds = new Set(rawRows.map((r) => String(r.id)));
  const exactCount = rawRows.length;
  let expanded = false;

  if (expandNearby && (effectiveCenterDistrict || district)) {
    const baseDist = effectiveCenterDistrict || district;
    const nearby = DISTRICT_MAP[baseDist]?.nearby || [];
    const targetDistricts = Array.from(new Set([baseDist, ...nearby]));
    rawRows = buildQuery(targetDistricts, hasExactLocalityFilter);
    expanded = true;
  }

  // Approximate centroid for distance calculation (district centroid or locality centroid)
  const focusLocMeta = matchedPincodeFromQuery
    ? TAMIL_NADU_LOCALITIES.find((l) => l.pincode.startsWith(matchedPincodeFromQuery!))
    : matchedLocalityTerms.length === 1
      ? TAMIL_NADU_LOCALITIES.find((l) => l.name.toLowerCase() === matchedLocalityTerms[0])
      : undefined;

  let scored = rawRows
    .map((row) => {
      const isNearby = Boolean(expanded && !exactIds.has(String(row.id)));
      return mapCandidate(row, isNearby);
    })
    .map((d) =>
      effectiveCenterDistrict
        ? scoreDonorMatch(d, effectiveCenterDistrict, bloodGroup)
        : d
    );

  if (maxDistance && Number.isFinite(maxDistance) && maxDistance > 0 && (effectiveCenterDistrict || focusLocMeta)) {
    scored = scored.filter((d) => d.distanceKm === undefined || d.distanceKm <= maxDistance);
  }

  scored.sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));

  const nearbyDistricts = effectiveCenterDistrict ? (DISTRICT_MAP[effectiveCenterDistrict]?.nearby || []) : [];

  res.json({
    donors: scored,
    total: scored.length,
    district: district || null,
    matchedDistrictFromQuery,
    queryLabel: rawLocation || city || matchedPincodeFromQuery || district || null,
    exactDistrictEmpty: Boolean(district || hasExactLocalityFilter) && exactCount === 0,
    exactLocationEmpty: Boolean(district || hasExactLocalityFilter) && exactCount === 0,
    expandedNearby: expanded,
    nearbyDistricts,
    focusCenter: focusLocMeta
      ? { lat: focusLocMeta.lat, lng: focusLocMeta.lng, label: focusLocMeta.name }
      : effectiveCenterDistrict && DISTRICT_MAP[effectiveCenterDistrict]
        ? {
            lat: DISTRICT_MAP[effectiveCenterDistrict].lat,
            lng: DISTRICT_MAP[effectiveCenterDistrict].lng,
            label: effectiveCenterDistrict,
          }
        : null,
    disclaimerEn: MEDICAL_DISCLAIMER_EN,
    disclaimerTa: MEDICAL_DISCLAIMER_TA,
  });
});

// =========================================================================
// Saved Donors
// =========================================================================
app.get('/api/donors/saved', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.display_name, dp.blood_group, dp.district, dp.city, dp.approximate_location,
              dp.is_available, dp.is_verified, dp.donation_count, dp.last_donation_date
       FROM saved_donors s
       JOIN users u ON u.id = s.donor_id
       JOIN donor_profiles dp ON dp.user_id = s.donor_id
       WHERE s.user_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(req.user!.id);
  res.json({ savedDonors: rows });
});

app.post('/api/donors/:donorId/save', requireAuth, (req, res) => {
  const donorId = req.params.donorId;
  const exists = db.prepare('SELECT user_id FROM donor_profiles WHERE user_id = ?').get(donorId);
  if (!exists) {
    res.status(404).json({ error: 'Donor not found.' });
    return;
  }
  const existing = db
    .prepare('SELECT 1 FROM saved_donors WHERE user_id = ? AND donor_id = ?')
    .get(req.user!.id, donorId);
  if (existing) {
    db.prepare('DELETE FROM saved_donors WHERE user_id = ? AND donor_id = ?').run(req.user!.id, donorId);
    res.json({ saved: false });
  } else {
    db.prepare('INSERT INTO saved_donors (user_id, donor_id) VALUES (?, ?)').run(req.user!.id, donorId);
    res.json({ saved: true });
  }
});

// =========================================================================
// Emergency Blood Request System
// =========================================================================
const emergencyRequestSchema = z.object({
  patientName: z.string().trim().min(2).max(100),
  contactName: z.string().trim().min(2).max(100),
  contactPhone: z.string().trim().min(8).max(20),
  bloodGroup: z.enum(BLOOD_GROUPS),
  unitsRequired: z.number().int().min(1).max(10),
  hospitalName: z.string().trim().min(2).max(150),
  hospitalLocation: z.string().trim().min(2).max(200),
  district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district'),
  city: z.string().trim().min(2).max(80),
  urgencyLevel: z.enum(['critical', 'urgent', 'planned']),
  requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(800).optional(),
  expandNearby: z.boolean().default(false),
});

app.post('/api/requests', requireAuth, rateLimit(10, 60000, 'req-create'), (req, res) => {
  const parsed = emergencyRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all emergency request fields accurately.', details: parsed.error.flatten() });
    return;
  }
  const data = parsed.data;
  const reqId = `req-${crypto.randomUUID()}`;
  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[data.bloodGroup];

  const targetDistricts = data.expandNearby
    ? [data.district, ...(DISTRICT_MAP[data.district]?.nearby || [])]
    : [data.district];

  const matchingDonors = db
    .prepare(
      `SELECT u.id, u.display_name, dp.blood_group, dp.district, dp.city, dp.approximate_location,
              dp.approx_lat, dp.approx_lng, dp.is_available, dp.is_verified, dp.last_donation_date, dp.donation_count, dp.is_sample, u.preferred_language
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE dp.consent_given = 1
         AND dp.is_available = 1
         AND u.is_active = 1
         AND u.id != ?
         AND dp.district IN (${targetDistricts.map(() => '?').join(',')})
         AND dp.blood_group IN (${compatibleGroups.map(() => '?').join(',')})`
    )
    .all(req.user!.id, ...targetDistricts, ...compatibleGroups) as Record<string, unknown>[];

  const status = matchingDonors.length > 0 ? 'notified' : 'pending';

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO emergency_requests (
        id, requester_id, patient_name, contact_name, contact_phone, blood_group,
        units_required, hospital_name, hospital_location, district, city, urgency_level,
        required_date, notes, status, expanded_nearby
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      reqId,
      req.user!.id,
      data.patientName,
      data.contactName,
      data.contactPhone,
      data.bloodGroup,
      data.unitsRequired,
      data.hospitalName,
      data.hospitalLocation,
      data.district,
      data.city,
      data.urgencyLevel,
      data.requiredDate,
      data.notes || null,
      status,
      data.expandNearby ? 1 : 0
    );

    const insertResp = db.prepare(
      'INSERT OR IGNORE INTO request_responses (id, request_id, donor_id, response) VALUES (?, ?, ?, ?)'
    );
    for (const d of matchingDonors) {
      insertResp.run(`rsp-${crypto.randomUUID()}`, reqId, String(d.id), 'notified');
    }
  });

  tx();

  // Push bilingual real-time notifications to matched donors
  for (const d of matchingDonors) {
    const donorId = String(d.id);
    pushNotification({
      userId: donorId,
      type: data.urgencyLevel === 'critical' ? 'emergency' : 'request',
      titleEn: `${data.urgencyLevel.toUpperCase()}: ${data.bloodGroup} needed in ${data.district}`,
      titleTa: `அவசரம்: ${data.district} மாவட்டத்தில் ${data.bloodGroup} இரத்தம் தேவை`,
      bodyEn: `${data.unitsRequired} unit(s) requested at ${data.hospitalName}. Medical screening required at the blood bank.`,
      bodyTa: `${data.hospitalName} மருத்துவமனையில் ${data.unitsRequired} யூனிட் தேவை. இரத்த வங்கியில் பரிசோதனை அவசியம்.`,
      linkView: 'dashboard',
      relatedId: reqId,
    });
  }

  // Notify admins
  notifyAdmins({
    type: 'emergency_request',
    titleEn: `New ${data.urgencyLevel} request (${data.bloodGroup}) — ${data.district}`,
    titleTa: `புதிய ${data.bloodGroup} கோரிக்கை — ${data.district}`,
    bodyEn: `${data.hospitalName} · ${matchingDonors.length} compatible donor(s) notified.`,
    bodyTa: `${data.hospitalName} · ${matchingDonors.length} கொடையாளர்களுக்கு அறிவிக்கப்பட்டது.`,
    relatedId: reqId,
  });

  io.emit('request:created', {
    id: reqId,
    district: data.district,
    bloodGroup: data.bloodGroup,
    urgencyLevel: data.urgencyLevel,
    status,
  });

  const created = db.prepare('SELECT * FROM emergency_requests WHERE id = ?').get(reqId);
  res.status(201).json({
    request: created,
    notifiedCount: matchingDonors.length,
    noMatchesInDistrict: matchingDonors.length === 0 && !data.expandNearby,
    nearbyDistricts: DISTRICT_MAP[data.district]?.nearby || [],
    disclaimerEn: MEDICAL_DISCLAIMER_EN,
    disclaimerTa: MEDICAL_DISCLAIMER_TA,
  });
});

// Expand an existing pending request to nearby districts ONLY with user consent
app.post('/api/requests/:id/expand-nearby', requireAuth, (req, res) => {
  const reqId = req.params.id;
  const existing = db.prepare('SELECT * FROM emergency_requests WHERE id = ?').get(reqId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  if (existing.requester_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to modify this request.' });
    return;
  }
  const district = String(existing.district);
  const bg = existing.blood_group as BloodGroup;
  const nearby = DISTRICT_MAP[district]?.nearby || [];
  if (nearby.length === 0) {
    res.json({ notifiedCount: 0, totalNotified: 0 });
    return;
  }

  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[bg];
  const nearbyDonors = db
    .prepare(
      `SELECT u.id FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE dp.consent_given = 1 AND dp.is_available = 1 AND u.is_active = 1
         AND u.id != ?
         AND dp.district IN (${nearby.map(() => '?').join(',')})
         AND dp.blood_group IN (${compatibleGroups.map(() => '?').join(',')})`
    )
    .all(String(existing.requester_id), ...nearby, ...compatibleGroups) as { id: string }[];

  let newlyNotified = 0;
  const insertResp = db.prepare(
    'INSERT OR IGNORE INTO request_responses (id, request_id, donor_id, response) VALUES (?, ?, ?, ?)'
  );
  for (const d of nearbyDonors) {
    const info = insertResp.run(`rsp-${crypto.randomUUID()}`, reqId, d.id, 'notified');
    if (info.changes > 0) {
      newlyNotified++;
      pushNotification({
        userId: d.id,
        type: 'emergency',
        titleEn: `Nearby District Alert: ${bg} needed in ${district}`,
        titleTa: `அருகிலுள்ள மாவட்ட அவசரம்: ${district} (${bg})`,
        bodyEn: `${String(existing.hospital_name)} requested expanded search support.`,
        bodyTa: `${String(existing.hospital_name)} அருகிலுள்ள மாவட்ட உதவியைக் கோரியுள்ளது.`,
        linkView: 'dashboard',
        relatedId: reqId,
      });
    }
  }

  const totalNotified = (db.prepare('SELECT COUNT(*) as c FROM request_responses WHERE request_id = ?').get(reqId) as { c: number }).c;
  db.prepare("UPDATE emergency_requests SET expanded_nearby = 1, status = CASE WHEN status = 'pending' AND ? > 0 THEN 'notified' ELSE status END, updated_at = datetime('now') WHERE id = ?").run(
    totalNotified,
    reqId
  );

  res.json({ newlyNotified, totalNotified, nearbyDistricts: nearby });
});

// Public emergency overview (strictly strips private patient names/phone numbers!)
app.get('/api/requests/public', (req, res) => {
  const district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim() : null;
  const sql = district
    ? `SELECT id, blood_group, units_required, hospital_name, district, city, urgency_level, required_date, status, expanded_nearby, created_at
       FROM emergency_requests
       WHERE district = ? AND status IN ('pending','notified','accepted','fulfilled','completed')
       ORDER BY CASE urgency_level WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END, created_at DESC LIMIT 30`
    : `SELECT id, blood_group, units_required, hospital_name, district, city, urgency_level, required_date, status, expanded_nearby, created_at
       FROM emergency_requests
       WHERE status IN ('pending','notified','accepted','fulfilled','completed')
       ORDER BY CASE urgency_level WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END, created_at DESC LIMIT 30`;
  const rows = district ? db.prepare(sql).all(district) : db.prepare(sql).all();
  res.json({ requests: rows });
});

// Authenticated: my requests (requester) or incoming requests (donor)
app.get('/api/requests/mine', requireAuth, (req, res) => {
  if (req.user!.role === 'donor') {
    const incoming = db
      .prepare(
        `SELECT r.id, r.requester_id, r.blood_group, r.units_required, r.hospital_name, r.hospital_location,
                r.district, r.city, r.urgency_level, r.required_date, r.notes, r.status, r.created_at,
                rr.response as my_response, rr.responded_at,
                u.display_name as requester_name
         FROM request_responses rr
         JOIN emergency_requests r ON r.id = rr.request_id
         JOIN users u ON u.id = r.requester_id
         WHERE rr.donor_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(req.user!.id);
    const createdByMe = db
      .prepare('SELECT * FROM emergency_requests WHERE requester_id = ? ORDER BY created_at DESC')
      .all(req.user!.id);
    res.json({ incoming, requests: createdByMe });
    return;
  }

  const rows = db
    .prepare('SELECT * FROM emergency_requests WHERE requester_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as Record<string, unknown>[];

  const enriched = rows.map((r) => {
    const responses = db
      .prepare(
        `SELECT rr.id, rr.donor_id, rr.response, rr.note, rr.responded_at,
                u.display_name, dp.blood_group, dp.district, dp.city, dp.is_verified
         FROM request_responses rr
         JOIN users u ON u.id = rr.donor_id
         JOIN donor_profiles dp ON dp.user_id = rr.donor_id
         WHERE rr.request_id = ?
         ORDER BY CASE rr.response WHEN 'accepted' THEN 1 WHEN 'completed' THEN 2 WHEN 'notified' THEN 3 ELSE 4 END`
      )
      .all(String(r.id));
    return { ...r, responses };
  });

  res.json({ requests: enriched, incoming: [] });
});

app.post('/api/requests/:id/respond', requireAuth, (req, res) => {
  if (req.user!.role !== 'donor') {
    res.status(403).json({ error: 'Only registered donors can respond to requests.' });
    return;
  }
  const schema = z.object({
    response: z.enum(['accepted', 'declined']),
    note: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid response.' });
    return;
  }

  const reqId = req.params.id;
  const requestRow = db.prepare('SELECT * FROM emergency_requests WHERE id = ?').get(reqId) as Record<string, unknown> | undefined;
  if (!requestRow) {
    res.status(404).json({ error: 'Emergency request not found.' });
    return;
  }
  if (requestRow.status === 'cancelled' || requestRow.status === 'completed') {
    res.status(409).json({ error: 'This request is no longer active.' });
    return;
  }

  db.prepare(
    `INSERT INTO request_responses (id, request_id, donor_id, response, note, responded_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(request_id, donor_id) DO UPDATE SET response = excluded.response, note = excluded.note, responded_at = datetime('now')`
  ).run(`rsp-${crypto.randomUUID()}`, reqId, req.user!.id, parsed.data.response, parsed.data.note || null);

  if (parsed.data.response === 'accepted') {
    db.prepare("UPDATE emergency_requests SET status = 'accepted', updated_at = datetime('now') WHERE id = ? AND status IN ('pending','notified')").run(reqId);
    pushNotification({
      userId: String(requestRow.requester_id),
      type: 'accepted',
      titleEn: `Donor accepted your ${String(requestRow.blood_group)} request`,
      titleTa: `உங்கள் ${String(requestRow.blood_group)} கோரிக்கையைக் கொடையாளர் ஏற்றுக்கொண்டார்`,
      bodyEn: `${req.user!.displayName} responded from ${req.user!.district}. Start a private message to coordinate hospital screening.`,
      bodyTa: `${req.user!.displayName} (${req.user!.district}) பதிலளித்துள்ளார். மருத்துவமனை ஒருங்கிணைப்பிற்குச் செய்தி அனுப்பவும்.`,
      linkView: 'messages',
      relatedId: reqId,
    });
  }

  io.to(`user:${String(requestRow.requester_id)}`).emit('request:updated', { id: reqId, status: parsed.data.response === 'accepted' ? 'accepted' : requestRow.status });
  res.json({ success: true, response: parsed.data.response });
});

app.patch('/api/requests/:id/status', requireAuth, (req, res) => {
  const schema = z.object({
    status: z.enum(['fulfilled', 'completed', 'cancelled']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update.' });
    return;
  }
  const reqId = req.params.id;
  const row = db.prepare('SELECT * FROM emergency_requests WHERE id = ?').get(reqId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  if (row.requester_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to update this request.' });
    return;
  }

  db.prepare("UPDATE emergency_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.status,
    reqId
  );

  // If completed, log donation record for accepted donor(s)
  if (parsed.data.status === 'completed') {
    const acceptedDonors = db
      .prepare("SELECT donor_id FROM request_responses WHERE request_id = ? AND response = 'accepted'")
      .all(reqId) as { donor_id: string }[];
    for (const ad of acceptedDonors) {
      const code = `LL-${String(row.district).slice(0, 3).toUpperCase()}-${crypto.randomInt(10000, 99999)}`;
      db.prepare(
        `INSERT INTO donations (id, donor_id, request_id, hospital_name, district, blood_group, units, donated_at, certificate_code)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        `don-${crypto.randomUUID()}`,
        ad.donor_id,
        reqId,
        String(row.hospital_name),
        String(row.district),
        String(row.blood_group),
        new Date().toISOString().slice(0, 10),
        code
      );
      db.prepare("UPDATE donor_profiles SET donation_count = donation_count + 1, last_donation_date = ? WHERE user_id = ?").run(
        new Date().toISOString().slice(0, 10),
        ad.donor_id
      );
      pushNotification({
        userId: ad.donor_id,
        type: 'certificate',
        titleEn: 'Donation Completed — Certificate Issued',
        titleTa: 'இரத்ததானம் நிறைவு — சான்றிதழ் வழங்கப்பட்டது',
        bodyEn: `Thank you for donating at ${String(row.hospital_name)}. Certificate ${code} is now available.`,
        bodyTa: `${String(row.hospital_name)} மருத்துவமனையில் தானம் செய்தமைக்கு நன்றி. சான்றிதழ் எண்: ${code}`,
        linkView: 'dashboard',
        relatedId: code,
      });
    }
  }

  logAudit(req.user!.id, `request_${parsed.data.status}`, 'emergency_request', reqId);
  io.emit('request:updated', { id: reqId, status: parsed.data.status });
  res.json({ success: true, status: parsed.data.status });
});

app.get('/api/donations/mine', requireAuth, (req, res) => {
  const donations = db
    .prepare('SELECT * FROM donations WHERE donor_id = ? ORDER BY donated_at DESC')
    .all(req.user!.id);
  res.json({ donations });
});

// =========================================================================
// Direct Private Messaging (Real-time Socket.IO + REST Authorized Participants)
// =========================================================================
app.post('/api/conversations', requireAuth, (req, res) => {
  const schema = z.object({
    otherUserId: z.string().min(1),
    requestId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conversation recipient.' });
    return;
  }
  const otherId = parsed.data.otherUserId;
  if (otherId === req.user!.id) {
    res.status(400).json({ error: 'You cannot message yourself.' });
    return;
  }
  const otherUser = db.prepare('SELECT id, display_name, role, district, is_active FROM users WHERE id = ?').get(otherId) as Record<string, unknown> | undefined;
  if (!otherUser || !otherUser.is_active) {
    res.status(404).json({ error: 'Recipient not found.' });
    return;
  }

  // Check block list
  const blocked = db
    .prepare('SELECT 1 FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)')
    .get(req.user!.id, otherId, otherId, req.user!.id);
  if (blocked) {
    res.status(403).json({ error: 'Messaging is blocked between these accounts.' });
    return;
  }

  const [a, b] = [req.user!.id, otherId].sort();
  let conv = db
    .prepare('SELECT * FROM conversations WHERE participant_a = ? AND participant_b = ?')
    .get(a, b) as Record<string, unknown> | undefined;

  if (!conv) {
    const id = `cnv-${crypto.randomUUID()}`;
    db.prepare('INSERT INTO conversations (id, participant_a, participant_b, request_id) VALUES (?, ?, ?, ?)').run(
      id,
      a,
      b,
      parsed.data.requestId || null
    );
    conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as Record<string, unknown>;
  }

  res.json({ conversation: conv });
});

app.get('/api/conversations', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const rows = db
    .prepare(
      `SELECT c.id, c.participant_a, c.participant_b, c.request_id, c.updated_at,
              CASE WHEN c.participant_a = ? THEN u2.id ELSE u1.id END as other_id,
              CASE WHEN c.participant_a = ? THEN u2.display_name ELSE u1.display_name END as other_name,
              CASE WHEN c.participant_a = ? THEN u2.district ELSE u1.district END as other_district,
              CASE WHEN c.participant_a = ? THEN u2.role ELSE u1.role END as other_role,
              (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
              (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.is_read = 0) as unread_count
       FROM conversations c
       JOIN users u1 ON u1.id = c.participant_a
       JOIN users u2 ON u2.id = c.participant_b
       WHERE c.participant_a = ? OR c.participant_b = ?
       ORDER BY COALESCE(last_message_at, c.updated_at) DESC`
    )
    .all(userId, userId, userId, userId, userId, userId, userId);

  res.json({ conversations: rows });
});

app.get('/api/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = req.params.id;
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId) as Record<string, unknown> | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.participant_a !== req.user!.id && conv.participant_b !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to view this conversation.' });
    return;
  }

  db.prepare('UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ?').run(convId, req.user!.id);
  const messages = db
    .prepare(
      `SELECT m.*, u.display_name as sender_name
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ?
       ORDER BY m.created_at ASC`
    )
    .all(convId);
  res.json({ messages });
});

app.post('/api/conversations/:id/messages', requireAuth, rateLimit(30, 60000, 'msg'), (req, res) => {
  const schema = z.object({
    body: z.string().trim().min(1).max(1500),
    messageType: z.enum(['text', 'request_card']).default('text'),
    requestId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const convId = req.params.id;
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId) as Record<string, unknown> | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (conv.participant_a !== req.user!.id && conv.participant_b !== req.user!.id) {
    res.status(403).json({ error: 'Not authorized to post in this conversation.' });
    return;
  }

  const otherId = conv.participant_a === req.user!.id ? String(conv.participant_b) : String(conv.participant_a);
  const blocked = db
    .prepare('SELECT 1 FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)')
    .get(req.user!.id, otherId, otherId, req.user!.id);
  if (blocked) {
    res.status(403).json({ error: 'Messaging is disabled between these accounts.' });
    return;
  }

  const msgId = `msg-${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO messages (id, conversation_id, sender_id, body, message_type, request_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(msgId, convId, req.user!.id, parsed.data.body, parsed.data.messageType, parsed.data.requestId || null, createdAt);
  db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

  const messagePayload = {
    id: msgId,
    conversation_id: convId,
    sender_id: req.user!.id,
    sender_name: req.user!.displayName,
    body: parsed.data.body,
    message_type: parsed.data.messageType,
    request_id: parsed.data.requestId || null,
    is_read: 0,
    created_at: createdAt,
  };

  io.to(`conv:${convId}`).emit('message:new', messagePayload);
  pushNotification({
    userId: otherId,
    type: 'message',
    titleEn: `New message from ${req.user!.displayName}`,
    titleTa: `${req.user!.displayName} இடமிருந்து புதிய செய்தி`,
    bodyEn: parsed.data.body.slice(0, 80),
    bodyTa: parsed.data.body.slice(0, 80),
    linkView: 'messages',
    relatedId: convId,
  });

  res.status(201).json({ message: messagePayload });
});

app.post('/api/users/:id/block', requireAuth, (req, res) => {
  const targetId = req.params.id;
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'Invalid user.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO blocked_users (blocker_id, blocked_id) VALUES (?, ?)').run(req.user!.id, targetId);
  res.json({ blocked: true });
});

app.post('/api/reports', requireAuth, rateLimit(10, 60000, 'report'), (req, res) => {
  const schema = z.object({
    reportedUserId: z.string().optional(),
    requestId: z.string().optional(),
    reason: z.string().trim().min(3).max(120),
    details: z.string().trim().max(800).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a report reason.' });
    return;
  }
  const id = `rpt-${crypto.randomUUID()}`;
  db.prepare('INSERT INTO reports (id, reporter_id, reported_user_id, request_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    req.user!.id,
    parsed.data.reportedUserId || null,
    parsed.data.requestId || null,
    parsed.data.reason,
    parsed.data.details || null
  );
  notifyAdmins({
    type: 'report',
    titleEn: 'New safety report submitted',
    titleTa: 'புதிய பாதுகாப்பு புகார் பதிவு செய்யப்பட்டது',
    bodyEn: parsed.data.reason,
    bodyTa: parsed.data.reason,
    relatedId: id,
  });
  res.status(201).json({ id, success: true });
});

// =========================================================================
// Notifications
// =========================================================================
app.get('/api/notifications', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.user!.id);
  const unreadCount = (db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as { c: number }).c;
  res.json({ notifications: rows, unreadCount });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ success: true });
});

// =========================================================================
// AI Smart Donor Matching Insights (Server-Side Gemini API)
// =========================================================================
app.post('/api/ai/match-insights', optionalAuth, rateLimit(12, 60000, 'ai'), async (req, res) => {
  const schema = z.object({
    district: z.string().refine((v) => Boolean(DISTRICT_MAP[v]), 'Invalid district'),
    bloodGroup: z.enum(BLOOD_GROUPS),
    language: z.enum(['en', 'ta']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select a valid district and blood group.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI advisory service is currently unavailable. Please use the clinically verified compatibility matrix above.',
      code: 'AI_UNAVAILABLE',
    });
    return;
  }

  const { district, bloodGroup, language } = parsed.data;
  const compatible = COMPATIBLE_DONOR_GROUPS[bloodGroup];
  const exactStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) as available,
              SUM(CASE WHEN is_verified = 1 THEN 1 ELSE 0 END) as verified
       FROM donor_profiles
       WHERE district = ? AND blood_group IN (${compatible.map(() => '?').join(',')}) AND consent_given = 1`
    )
    .get(district, ...compatible) as { total: number; available: number; verified: number };

  const nearbyList = DISTRICT_MAP[district]?.nearby || [];
  const nearbyStats = nearbyList.length
    ? (db
        .prepare(
          `SELECT COUNT(*) as available
           FROM donor_profiles
           WHERE district IN (${nearbyList.map(() => '?').join(',')}) AND blood_group IN (${compatible.map(() => '?').join(',')}) AND consent_given = 1 AND is_available = 1`
        )
        .get(...nearbyList, ...compatible) as { available: number })
    : { available: 0 };

  try {
    const prompt = `Provide a concise, compassionate blood coordination advisory (maximum 90 words) in ${language === 'ta' ? 'Tamil' : 'English'} for someone searching for ${bloodGroup} red blood cells in ${district} district, Tamil Nadu.
Facts from database:
- Compatible RBC donor groups: ${compatible.join(', ')}
- Registered compatible donors in ${district}: ${exactStats.total || 0} (${exactStats.available || 0} available, ${exactStats.verified || 0} verified)
- Nearby districts (${nearbyList.join(', ')}): ${nearbyStats.available || 0} available compatible donors
Requirements:
- Keep it calm, practical, and accurate.
- Remind clearly that licensed hospital blood-bank crossmatching and physician screening are mandatory before transfusion, and never claim blood is guaranteed or donors are medically cleared.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are a careful healthcare coordination advisor for a blood donation platform in Tamil Nadu.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    res.json({
      insight: interaction.output_text || '',
      district,
      bloodGroup,
      compatibleGroups: compatible,
      exactStats,
      nearbyAvailable: nearbyStats.available || 0,
    });
  } catch (err) {
    console.error('Gemini match insight error:', err);
    res.status(502).json({ error: 'Could not generate AI guidance right now. Please check compatibility details directly.' });
  }
});

// =========================================================================
// Admin Dashboard Routes (Strictly Protected by requireAdmin)
// =========================================================================
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const totalDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles').get() as { c: number }).c;
  const verifiedDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles WHERE is_verified = 1').get() as { c: number }).c;
  const activeDonors = (db.prepare('SELECT COUNT(*) as c FROM donor_profiles WHERE is_available = 1').get() as { c: number }).c;
  const totalRequests = (db.prepare('SELECT COUNT(*) as c FROM emergency_requests').get() as { c: number }).c;
  const emergencyRequests = (db.prepare("SELECT COUNT(*) as c FROM emergency_requests WHERE urgency_level = 'critical'").get() as { c: number }).c;
  const completedRequests = (db.prepare("SELECT COUNT(*) as c FROM emergency_requests WHERE status IN ('fulfilled','completed')").get() as { c: number }).c;
  const pendingRequests = (db.prepare("SELECT COUNT(*) as c FROM emergency_requests WHERE status IN ('pending','notified','accepted')").get() as { c: number }).c;

  const bloodGroupAnalytics = db
    .prepare(
      `SELECT blood_group as bloodGroup, COUNT(*) as donors,
              SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) as available
       FROM donor_profiles GROUP BY blood_group ORDER BY blood_group`
    )
    .all();

  const districtAnalytics = db
    .prepare(
      `SELECT district, COUNT(*) as donors,
              SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END) as available,
              SUM(CASE WHEN is_verified = 1 THEN 1 ELSE 0 END) as verified
       FROM donor_profiles GROUP BY district ORDER BY donors DESC LIMIT 20`
    )
    .all();

  const users = db
    .prepare(
      `SELECT u.id, u.full_name, u.display_name, u.email, u.role, u.district, u.city, u.email_verified, u.is_active, u.created_at,
              dp.blood_group, dp.is_verified as donor_verified, dp.is_available, dp.is_sample
       FROM users u
       LEFT JOIN donor_profiles dp ON dp.user_id = u.id
       ORDER BY COALESCE(dp.is_sample, 0) ASC, u.created_at DESC
       LIMIT 100`
    )
    .all();

  const requests = db
    .prepare('SELECT * FROM emergency_requests ORDER BY created_at DESC LIMIT 80')
    .all();

  const reports = db
    .prepare(
      `SELECT r.*, u.display_name as reporter_name
       FROM reports r
       JOIN users u ON u.id = r.reporter_id
       ORDER BY r.created_at DESC LIMIT 50`
    )
    .all();

  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 40')
    .all();

  const announcements = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 20').all();

  res.json({
    metrics: {
      totalUsers,
      totalDonors,
      verifiedDonors,
      activeDonors,
      totalRequests,
      emergencyRequests,
      completedRequests,
      pendingRequests,
    },
    bloodGroupAnalytics,
    districtAnalytics,
    users,
    requests,
    reports,
    auditLogs,
    announcements,
  });
});

app.patch('/api/admin/donors/:userId/verify', requireAdmin, (req, res) => {
  const schema = z.object({ isVerified: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid verification state.' });
    return;
  }
  const userId = req.params.userId;
  const info = db
    .prepare("UPDATE donor_profiles SET is_verified = ?, updated_at = datetime('now') WHERE user_id = ?")
    .run(parsed.data.isVerified ? 1 : 0, userId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Donor profile not found.' });
    return;
  }
  logAudit(req.user!.id, parsed.data.isVerified ? 'donor_verified' : 'donor_unverified', 'donor', userId);
  pushNotification({
    userId,
    type: 'verification',
    titleEn: parsed.data.isVerified ? 'Your Donor Profile is Verified' : 'Donor Verification Updated',
    titleTa: parsed.data.isVerified ? 'உங்கள் கொடையாளர் சுயவிவரம் சரிபார்க்கப்பட்டது' : 'கொடையாளர் சரிபார்ப்பு மாற்றப்பட்டது',
    bodyEn: parsed.data.isVerified ? 'Requesters will now see a verified badge on your profile card.' : 'Verification status was updated by an administrator.',
    bodyTa: parsed.data.isVerified ? 'இனி உங்கள் சுயவிவரத்தில் சரிபார்ப்பு முத்திரை தோன்றும்.' : 'சரிபார்ப்பு நிலை நிர்வாகியால் புதுப்பிக்கப்பட்டது.',
    linkView: 'dashboard',
  });
  res.json({ success: true, isVerified: parsed.data.isVerified });
});

app.patch('/api/admin/users/:userId/status', requireAdmin, (req, res) => {
  const schema = z.object({ isActive: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  if (req.params.userId === req.user!.id) {
    res.status(400).json({ error: 'Cannot suspend your own administrator account.' });
    return;
  }
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(parsed.data.isActive ? 1 : 0, req.params.userId);
  logAudit(req.user!.id, parsed.data.isActive ? 'user_activated' : 'user_suspended', 'user', req.params.userId);
  res.json({ success: true });
});

app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
  const schema = z.object({ status: z.enum(['reviewing', 'resolved', 'dismissed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report status.' });
    return;
  }
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(parsed.data.status, req.params.id);
  logAudit(req.user!.id, `report_${parsed.data.status}`, 'report', req.params.id);
  res.json({ success: true });
});

app.post('/api/admin/announcements', requireAdmin, (req, res) => {
  const schema = z.object({
    titleEn: z.string().trim().min(3).max(160),
    titleTa: z.string().trim().min(2).max(160),
    bodyEn: z.string().trim().min(5).max(800),
    bodyTa: z.string().trim().min(2).max(800),
    district: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete both English and Tamil announcement content.' });
    return;
  }
  const id = `ann-${crypto.randomUUID()}`;
  db.prepare(
    'INSERT INTO announcements (id, author_id, title_en, title_ta, body_en, body_ta, district) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.user!.id, parsed.data.titleEn, parsed.data.titleTa, parsed.data.bodyEn, parsed.data.bodyTa, parsed.data.district || null);
  logAudit(req.user!.id, 'announcement_created', 'announcement', id);
  io.emit('announcement:new', { id, titleEn: parsed.data.titleEn, titleTa: parsed.data.titleTa });
  res.status(201).json({ id, success: true });
});

// =========================================================================
// Mount Vite dev middleware or serve static production build
// =========================================================================
async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`LIFELINE AI server running on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start LIFELINE AI server:', err);
  process.exit(1);
});
