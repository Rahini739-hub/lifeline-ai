import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  BLOOD_GROUPS,
  resolveLocalityMeta,
  resolvePincodeForCity,
  TAMIL_NADU_DISTRICTS,
  type BloodGroup,
} from '../src/shared/districts.ts';

const dbPath = path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || './data/lifeline.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function runMigrations() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('donor', 'requester', 'admin')),
      phone TEXT,
      district TEXT NOT NULL,
      city TEXT NOT NULL,
      town TEXT,
      village TEXT,
      pincode TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ta')),
      email_verified INTEGER NOT NULL DEFAULT 0,
      theme_preference TEXT NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS donor_profiles (
      user_id TEXT PRIMARY KEY,
      blood_group TEXT NOT NULL CHECK (blood_group IN ('O-','O+','A-','A+','B-','B+','AB-','AB+')),
      date_of_birth TEXT NOT NULL,
      district TEXT NOT NULL,
      city TEXT NOT NULL,
      town TEXT,
      village TEXT,
      pincode TEXT,
      approximate_location TEXT NOT NULL,
      approx_lat REAL NOT NULL,
      approx_lng REAL NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_verified INTEGER NOT NULL DEFAULT 0,
      consent_given INTEGER NOT NULL DEFAULT 1,
      hide_from_directory INTEGER NOT NULL DEFAULT 0,
      last_donation_date TEXT,
      donation_count INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_donor_district_bg ON donor_profiles(district, blood_group, is_available);
    CREATE INDEX IF NOT EXISTS idx_donor_verified ON donor_profiles(is_verified);

    CREATE TABLE IF NOT EXISTS emergency_requests (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      blood_group TEXT NOT NULL CHECK (blood_group IN ('O-','O+','A-','A+','B-','B+','AB-','AB+')),
      units_required INTEGER NOT NULL DEFAULT 1,
      hospital_name TEXT NOT NULL,
      hospital_location TEXT NOT NULL,
      district TEXT NOT NULL,
      city TEXT NOT NULL,
      urgency_level TEXT NOT NULL CHECK (urgency_level IN ('critical', 'urgent', 'planned')),
      required_date TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','notified','accepted','fulfilled','completed','cancelled')),
      expanded_nearby INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_req_district_status ON emergency_requests(district, status);

    CREATE TABLE IF NOT EXISTS request_responses (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      donor_id TEXT NOT NULL,
      response TEXT NOT NULL CHECK (response IN ('notified', 'accepted', 'declined', 'completed')),
      note TEXT,
      responded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (request_id, donor_id),
      FOREIGN KEY (request_id) REFERENCES emergency_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      participant_a TEXT NOT NULL,
      participant_b TEXT NOT NULL,
      request_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (participant_a, participant_b),
      FOREIGN KEY (participant_a) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (participant_b) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (request_id) REFERENCES emergency_requests(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      body TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'request_card')),
      request_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title_en TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      body_en TEXT NOT NULL,
      body_ta TEXT NOT NULL,
      link_view TEXT,
      related_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read, created_at);

    CREATE TABLE IF NOT EXISTS donations (
      id TEXT PRIMARY KEY,
      donor_id TEXT NOT NULL,
      request_id TEXT,
      hospital_name TEXT NOT NULL,
      district TEXT NOT NULL,
      blood_group TEXT NOT NULL,
      units INTEGER NOT NULL DEFAULT 1,
      donated_at TEXT NOT NULL,
      certificate_code TEXT NOT NULL UNIQUE,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_donors (
      user_id TEXT NOT NULL,
      donor_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, donor_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blocked_users (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      reported_user_id TEXT,
      request_id TEXT,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      author_id TEXT,
      title_en TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      body_en TEXT NOT NULL,
      body_ta TEXT NOT NULL,
      district TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      district TEXT,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      city TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('Government', 'Medical College', 'Trust', 'Private')),
      blood_bank INTEGER NOT NULL DEFAULT 1,
      emergency_line TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe idempotent column migrations for existing databases
  ensureColumn('users', 'town', 'TEXT');
  ensureColumn('users', 'village', 'TEXT');
  ensureColumn('donor_profiles', 'town', 'TEXT');
  ensureColumn('donor_profiles', 'village', 'TEXT');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_donor_city ON donor_profiles(city);
    CREATE INDEX IF NOT EXISTS idx_donor_town ON donor_profiles(town);
    CREATE INDEX IF NOT EXISTS idx_donor_village ON donor_profiles(village);
    CREATE INDEX IF NOT EXISTS idx_donor_pincode ON donor_profiles(pincode);
  `);

  // Backfill town/village/pincode for any pre-existing donors lacking structured locality values
  const unpopulated = db
    .prepare(
      'SELECT user_id, district, city, town, village, pincode, approx_lat, approx_lng FROM donor_profiles WHERE pincode IS NULL OR (town IS NULL AND village IS NULL)'
    )
    .all() as Array<{
    user_id: string;
    district: string;
    city: string;
    town: string | null;
    village: string | null;
    pincode: string | null;
    approx_lat: number;
    approx_lng: number;
  }>;

  if (unpopulated.length > 0) {
    const updateDonor = db.prepare(
      'UPDATE donor_profiles SET town = ?, village = ?, pincode = ?, approx_lat = ?, approx_lng = ? WHERE user_id = ?'
    );
    const updateUser = db.prepare(
      'UPDATE users SET town = ?, village = ?, pincode = ? WHERE id = ?'
    );
    const tx = db.transaction(() => {
      for (const row of unpopulated) {
        const meta = resolveLocalityMeta(row.district, row.city);
        const town = row.town ?? (meta?.type === 'town' ? meta.name : row.city);
        const village = row.village ?? (meta?.type === 'village' ? meta.name : null);
        const pincode = row.pincode ?? meta?.pincode ?? resolvePincodeForCity(row.district, row.city);
        // Keep privacy-safe approximate coordinates centered on locality (never exact street)
        const approxLat = meta ? Number((meta.lat + (row.approx_lat - Math.round(row.approx_lat * 100) / 100) * 0.4).toFixed(4)) : row.approx_lat;
        const approxLng = meta ? Number((meta.lng + (row.approx_lng - Math.round(row.approx_lng * 100) / 100) * 0.4).toFixed(4)) : row.approx_lng;
        updateDonor.run(town, village, pincode, approxLat, approxLng, row.user_id);
        updateUser.run(town, village, pincode, row.user_id);
      }
    });
    tx();
  }
}

function deterministicJitter(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 0.03;
}

const SAMPLE_FIRST_NAMES = [
  'Aravind', 'Priya', 'Karthik', 'Divya', 'Senthil', 'Ananya', 'Vignesh', 'Meenakshi',
  'Surya', 'Keerthana', 'Balaji', 'Harini', 'Manikandan', 'Janani', 'Dinesh', 'Subha',
  'Ramesh', 'Lakshmi', 'Naveen', 'Kavya', 'Pradeep', 'Nithya', 'Saravanan', 'Revathi',
  'Gokul', 'Abirami', 'Mohan', 'Vidhya', 'Sathish', 'Deepika', 'Kavin', 'Shruti',
];

const SAMPLE_LAST_INITIALS = ['K.', 'R.', 'M.', 'S.', 'P.', 'V.', 'N.', 'T.', 'B.', 'A.'];

export function seedInitialData() {
  const existingDonors = db.prepare('SELECT COUNT(*) as count FROM donor_profiles').get() as { count: number };
  if (existingDonors.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (id, full_name, display_name, email, password_hash, role, phone, district, city, town, village, pincode, preferred_language, email_verified)
    VALUES (@id, @full_name, @display_name, @email, @password_hash, @role, @phone, @district, @city, @town, @village, @pincode, @preferred_language, @email_verified)
  `);

  const insertDonor = db.prepare(`
    INSERT INTO donor_profiles (
      user_id, blood_group, date_of_birth, district, city, town, village, pincode,
      approximate_location, approx_lat, approx_lng, is_available, is_verified,
      consent_given, last_donation_date, donation_count, is_sample
    ) VALUES (
      @user_id, @blood_group, @date_of_birth, @district, @city, @town, @village, @pincode,
      @approximate_location, @approx_lat, @approx_lng, @is_available, @is_verified,
      1, @last_donation_date, @donation_count, 1
    )
  `);

  const insertDonation = db.prepare(`
    INSERT INTO donations (id, donor_id, hospital_name, district, blood_group, units, donated_at, certificate_code)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertHospital = db.prepare(`
    INSERT INTO hospitals (id, name, district, city, type, blood_bank, emergency_line, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAnnouncement = db.prepare(`
    INSERT INTO announcements (id, author_id, title_en, title_ta, body_en, body_ta, district)
    VALUES (?, NULL, ?, ?, ?, ?, ?)
  `);

  const insertFeedback = db.prepare(`
    INSERT INTO feedback (id, user_id, name, district, rating, comment)
    VALUES (?, NULL, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    let idx = 0;

    for (const d of TAMIL_NADU_DISTRICTS) {
      let count = 2;
      if (d.name === 'Tirunelveli') count = 10;
      else if (['Chennai', 'Coimbatore', 'Madurai'].includes(d.name)) count = 7;
      else if (['Tiruchirappalli', 'Salem', 'Tenkasi', 'Thoothukudi', 'Kanyakumari', 'Vellore', 'Erode'].includes(d.name)) count = 4;

      const availableGroupsForDistrict: BloodGroup[] =
        d.name === 'Tirunelveli'
          ? ['O+', 'O+', 'O-', 'A+', 'A+', 'B+', 'B+', 'A-', 'B-', 'AB+']
          : [...BLOOD_GROUPS];

      for (let i = 0; i < count; i++) {
        idx++;
        const id = `sample-donor-${d.name.toLowerCase().replace(/\s+/g, '-')}-${i + 1}`;
        const first = SAMPLE_FIRST_NAMES[(idx * 3 + i) % SAMPLE_FIRST_NAMES.length];
        const init = SAMPLE_LAST_INITIALS[(idx + i * 2) % SAMPLE_LAST_INITIALS.length];
        const fullName = `${first} ${init}`;
        const city = d.cities[i % d.cities.length];
        const meta = resolveLocalityMeta(d.name, city);
        const town = meta?.type === 'town' ? meta.name : city;
        const village = meta?.type === 'village' ? meta.name : null;
        const pincode = meta?.pincode ?? resolvePincodeForCity(d.name, city);
        const bg = availableGroupsForDistrict[i % availableGroupsForDistrict.length];
        const isAvailable = i % 5 === 4 ? 0 : 1;
        const isVerified = i % 3 !== 2 ? 1 : 0;
        const monthsAgo = 2 + ((idx * 5) % 8);
        const lastDate = new Date(Date.now() - monthsAgo * 30 * 86400000).toISOString().slice(0, 10);
        const donationCount = 1 + ((idx + i) % 9);
        const birthYear = 1986 + ((idx * 7) % 16);
        const baseLat = meta?.lat ?? d.lat;
        const baseLng = meta?.lng ?? d.lng;
        const approxLat = Number((baseLat + deterministicJitter(idx * 17 + 1)).toFixed(4));
        const approxLng = Number((baseLng + deterministicJitter(idx * 31 + 3)).toFixed(4));

        const unloginableHash = hashPassword(crypto.randomBytes(24).toString('hex'));

        insertUser.run({
          id,
          full_name: fullName,
          display_name: fullName,
          email: `${id}@directory.lifeline.local`,
          password_hash: unloginableHash,
          role: 'donor',
          phone: null,
          district: d.name,
          city,
          town,
          village,
          pincode,
          preferred_language: idx % 2 === 0 ? 'ta' : 'en',
          email_verified: isVerified,
        });

        insertDonor.run({
          user_id: id,
          blood_group: bg,
          date_of_birth: `${birthYear}-0${1 + (i % 9)}-${String(10 + (i % 18)).padStart(2, '0')}`,
          district: d.name,
          city,
          town,
          village,
          pincode,
          approximate_location: `${city} Area`,
          approx_lat: approxLat,
          approx_lng: approxLng,
          is_available: isAvailable,
          is_verified: isVerified,
          last_donation_date: lastDate,
          donation_count: donationCount,
        });

        if (i < 2) {
          insertDonation.run(
            `don-${idx}`,
            id,
            `${d.name} Government Medical College Blood Bank`,
            d.name,
            bg,
            1,
            lastDate,
            `LL-${d.name.slice(0, 3).toUpperCase()}-${String(1000 + idx)}`
          );
        }
      }
    }

    const keyHospitals = [
      ['hosp-tvl-1', 'Tirunelveli Medical College Hospital', 'Tirunelveli', 'Palayamkottai', 'Medical College', 1, '0462-2572733', 8.7115, 77.7521],
      ['hosp-tvl-2', 'Palayamkottai Government Blood Centre', 'Tirunelveli', 'Palayamkottai', 'Government', 1, '0462-2574011', 8.7186, 77.7340],
      ['hosp-tvl-3', 'KTC Nagar Regional Blood Bank', 'Tirunelveli', 'Tirunelveli Junction', 'Trust', 1, '0462-2551200', 8.7262, 77.7720],
      ['hosp-ten-1', 'Tenkasi District Headquarters Hospital', 'Tenkasi', 'Tenkasi', 'Government', 1, '04633-222233', 8.9598, 77.3144],
      ['hosp-thu-1', 'Thoothukudi Government Medical College', 'Thoothukudi', 'Thoothukudi', 'Medical College', 1, '0461-2392698', 8.7985, 78.1211],
      ['hosp-kan-1', 'Kanyakumari Government Medical College', 'Kanyakumari', 'Nagercoil', 'Medical College', 1, '04652-223201', 8.1774, 77.4342],
      ['hosp-chn-1', 'Rajiv Gandhi Government General Hospital', 'Chennai', 'Anna Nagar', 'Medical College', 1, '044-25305000', 13.0818, 80.2775],
      ['hosp-chn-2', 'Stanley Medical College Blood Centre', 'Chennai', 'T. Nagar', 'Medical College', 1, '044-25281347', 13.1075, 80.2870],
      ['hosp-mdu-1', 'Government Rajaji Hospital Blood Bank', 'Madurai', 'KK Nagar', 'Medical College', 1, '0452-2532535', 9.9293, 78.1338],
      ['hosp-cbe-1', 'Coimbatore Medical College Hospital', 'Coimbatore', 'Peelamedu', 'Medical College', 1, '0422-2301393', 10.9963, 76.9682],
      ['hosp-try-1', 'Mahatma Gandhi Memorial Govt Hospital', 'Tiruchirappalli', 'Thillai Nagar', 'Medical College', 1, '0431-2771422', 10.8124, 78.6856],
      ['hosp-slm-1', 'Govt Mohan Kumaramangalam Medical College', 'Salem', 'Fairlands', 'Medical College', 1, '0427-2211136', 11.6552, 78.1517],
      ['hosp-vel-1', 'Vellore Government Medical College', 'Vellore', 'Katpadi', 'Medical College', 1, '0416-2260900', 12.8421, 79.1370],
      ['hosp-erd-1', 'Erode District Headquarters Blood Bank', 'Erode', 'Erode', 'Government', 1, '0424-2258500', 11.3372, 77.7219],
    ];
    for (const h of keyHospitals) {
      insertHospital.run(...h);
    }

    insertAnnouncement.run(
      'ann-1',
      'Voluntary Blood Drive — Palayamkottai',
      'தன்னார்வ இரத்ததான முகாம் — பாளையங்கோட்டை',
      'Community donation camp at Tirunelveli Medical College Auditorium this weekend from 9 AM to 3 PM. Medical screening is provided onsite by licensed clinicians.',
      'இந்த வார இறுதியில் காலை 9 மணி முதல் மாலை 3 மணி வரை திருநெல்வேலி மருத்துவக் கல்லூரி அரங்கில் தன்னார்வ இரத்ததான முகாம் நடைபெறும்.',
      'Tirunelveli'
    );
    insertAnnouncement.run(
      'ann-2',
      'Clinical Crossmatching Reminder',
      'மருத்துவப் பரிசோதனை நினைவூட்டல்',
      'Always confirm final compatibility and donor medical screening directly at a licensed hospital blood centre before transfusion.',
      'இரத்த மாற்று சிகிச்சைக்கு முன் அங்கீகரிக்கப்பட்ட மருத்துவமனை இரத்த வங்கியில் இறுதி பொருத்தப் பரிசோதனையை எப்போதும் உறுதிசெய்யவும்.',
      null
    );

    insertFeedback.run(
      'fb-1',
      'Lakshmi Narayanan',
      'Tirunelveli',
      5,
      'Within 20 minutes of posting a Tirunelveli urgent request, two verified local donors replied through private chat. The hospital blood bank completed crossmatching that same afternoon.'
    );
    insertFeedback.run(
      'fb-2',
      'Dr. Praveen Kumar',
      'Madurai',
      5,
      'Strict location filtering saves precious coordination time during emergency shifts while keeping donors’ personal phone numbers safely protected.'
    );
    insertFeedback.run(
      'fb-3',
      'Revathi Subramanian',
      'Chennai',
      5,
      'Having the complete platform in both Tamil and English made it effortless for my parents to submit a request and stay updated on every step.'
    );

    const reqUserId = 'sample-requester-tvl-1';
    insertUser.run({
      id: reqUserId,
      full_name: 'Meenakshi S.',
      display_name: 'Meenakshi S.',
      email: 'community-history@directory.lifeline.local',
      password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
      role: 'requester',
      phone: null,
      district: 'Tirunelveli',
      city: 'Palayamkottai',
      town: 'Palayamkottai',
      village: null,
      pincode: '627002',
      preferred_language: 'ta',
      email_verified: 1,
    });

    db.prepare(`
      INSERT INTO emergency_requests (
        id, requester_id, patient_name, contact_name, contact_phone, blood_group,
        units_required, hospital_name, hospital_location, district, city, urgency_level,
        required_date, notes, status, expanded_nearby
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'sample-req-tvl-1',
      reqUserId,
      'Family Member (Archived)',
      'Meenakshi S.',
      'Protected',
      'O+',
      2,
      'Tirunelveli Medical College Hospital',
      'Palayamkottai Main Road',
      'Tirunelveli',
      'Palayamkottai',
      'urgent',
      new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10),
      'Archived sample request demonstrating completed workflow.',
      'completed',
      0
    );

    db.prepare(`
      INSERT INTO emergency_requests (
        id, requester_id, patient_name, contact_name, contact_phone, blood_group,
        units_required, hospital_name, hospital_location, district, city, urgency_level,
        required_date, notes, status, expanded_nearby
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'sample-req-mdu-1',
      reqUserId,
      'Emergency Ward Patient (Sample)',
      'Care Coordinator',
      'Protected',
      'B+',
      1,
      'Government Rajaji Hospital Blood Bank',
      'Panagal Road, Madurai',
      'Madurai',
      'KK Nagar',
      'critical',
      new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      'Sample active broadcast for demonstration. Confirm screening at hospital.',
      'notified',
      0
    );
  });

  tx();
}

export function getAppConfig(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setAppConfig(key: string, value: string): void {
  db.prepare(`
    INSERT INTO app_config (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

runMigrations();
seedInitialData();
