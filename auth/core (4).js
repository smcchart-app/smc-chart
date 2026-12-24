/* ============================================================================
   SMC Chart — accounts + sync API  ·  v2
   Cloudflare Worker module (Pages advanced-mode worker or standalone Worker).
   Storage: D1 (schema.sql). Email: Brevo (falls back to Resend if only that key exists).

   Security model
   - Every read/write resolves the user from the session cookie. No endpoint
     accepts a user id from the request body.
   - Passwords: PBKDF2-SHA256, 100k iterations x N rounds, per-user random salt.
   - Session cookie: __Host-smc_sid — HttpOnly, Secure, SameSite=Lax, Path=/.
     The DB stores sha256(token) only. Token never goes to localStorage.
   - Sync rows are per-record with a version; writes are conditional (WHERE version=?)
     so a stale client cannot overwrite a newer record. Conflicts come back to the
     client, which keeps both copies (drawings) or the server copy (settings).
   - Admin is a DB role, protected by an emailed one-time code on login.
   ========================================================================== */

import { smtpSend } from './smtp.js';

const COOKIE = '__Host-smc_sid';
const SESSION_DAYS = 30;
const MAX_RECORD = 64000;          // one drawing / alert / watch row
const MAX_BATCH_RECORDS = 200;
const MAX_BATCH_BYTES = 400000;
const PW_MIN = 8;
const VERIFY_HOURS = 24;
const RESET_HOURS = 2;
const TWOFA_MINUTES = 10;

const TABLES = {
  drawings: { keys: ['sym', 'id'], tomb: true },
  alerts: { keys: ['id'], tomb: true },
  watchlist: { keys: ['sym'], tomb: true, extra: { pos: 'INTEGER' } },
  settings: { keys: ['key'], tomb: false },
};
const BUCKETS = Object.keys(TABLES);

/* ------------------------------------------------------------------ utils */
const enc = new TextEncoder();
const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
const nowIso = () => new Date().toISOString();
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const addHours = (d, n) => new Date(d.getTime() + n * 3600000);
const addMinutes = (d, n) => new Date(d.getTime() + n * 60000);

function b64(bytes) {
  const b = new Uint8Array(bytes); let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
function unb64(str) {
  const s = atob(str); const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
const b64u = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function randToken(n = 32) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); }
function randDigits(n = 6) { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 10 ** n).padStart(n, '0'); }
function uid() { return 'u_' + randToken(12).slice(0, 16); }

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function deriveBits(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, key, 256);
  return new Uint8Array(bits);
}
/* Workers caps a single PBKDF2 call at 100k iterations, so cost is applied in rounds. */
async function hashPassword(pw, iter = 100000, rounds = 2) {
  const salt = new Uint8Array(16); crypto.getRandomValues(salt);
  let h = await deriveBits(pw, salt, iter);
  for (let i = 1; i < rounds; i++) h = await deriveBits(b64(h), salt, iter);
  return `pbkdf2$sha256$${iter}$${rounds}$${b64(salt)}$${b64(h)}`;
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
async function verifyPassword(pw, stored) {
  try {
    const p = String(stored).split('$');
    if (p[0] !== 'pbkdf2' || p[1] !== 'sha256') return false;
    const iter = +p[2];
    const rounds = p.length === 6 ? +p[3] : 1;
    const saltB64 = p.length === 6 ? p[4] : p[3];
    const hashB64 = p.length === 6 ? p[5] : p[4];
    let got = await deriveBits(pw, unb64(saltB64), iter);
    for (let i = 1; i < rounds; i++) got = await deriveBits(b64(got), unb64(saltB64), iter);
    return timingSafeEqual(got, unb64(hashB64));
  } catch { return false; }
}
const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 190;

function getCookie(req, name) {
  const h = req.headers.get('cookie') || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
const cookieHeader = (token, maxAgeSec) =>
  `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function clientIp(req) { return req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || ''; }
function originOk(req) {
  const o = req.headers.get('origin');
  if (!o) return true;
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
}
async function readJson(req) { try { return await req.json(); } catch { return null; } }

function deviceLabel(ua) {
  const u = String(ua || '');
  const os = /Android/i.test(u) ? 'أندرويد' : /iPhone|iPad|iOS/i.test(u) ? 'iOS' : /Windows/i.test(u) ? 'ويندوز' : /Mac OS X/i.test(u) ? 'ماك' : /Linux/i.test(u) ? 'لينكس' : 'جهاز';
  const br = /Edg\//i.test(u) ? 'Edge' : /OPR\//i.test(u) ? 'Opera' : /Chrome\//i.test(u) ? 'Chrome' : /Firefox\//i.test(u) ? 'Firefox' : /Safari\//i.test(u) ? 'Safari' : 'متصفح';
  return br + ' على ' + os;
}

/* ------------------------------------------------------------------ rate limit */
// Counts what should block the attempt: every attempt against this email, but only
// FAILED ones against this IP (so a shared/office IP with normal successful logins
// never locks its users out, while a password-guessing IP still gets cut off).
async function countAttempts(env, { kind, email, ip, minutes, ipFailsOnly }) {
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  const sql = ipFailsOnly === false
    ? `SELECT count(*) AS n FROM login_attempts WHERE ts >= ?1 AND kind = ?2 AND (ip = ?3 OR email_lower = ?4)`
    : `SELECT count(*) AS n FROM login_attempts WHERE ts >= ?1 AND kind = ?2 AND ((ip = ?3 AND ok = 0) OR email_lower = ?4)`;
  const r = await env.DB.prepare(sql).bind(since, kind, ip || '', email || '').first();
  return (r && r.n) || 0;
}
async function logAttempt(env, { kind, email, ip, ok }) {
  await env.DB.prepare(`INSERT INTO login_attempts (ts, kind, email_lower, ip, ok) VALUES (?1,?2,?3,?4,?5)`)
    .bind(nowIso(), kind, email || '', ip || '', ok ? 1 : 0).run();
}
async function logEvent(env, { kind, userId, email, ip, detail }) {
  try {
    await env.DB.prepare(`INSERT INTO events (ts, kind, user_id, email, ip, detail) VALUES (?1,?2,?3,?4,?5,?6)`)
      .bind(nowIso(), kind, userId || null, email || null, ip || null, detail || null).run();
  } catch (e) { /* audit must never break the request */ }
}

/* ------------------------------------------------------------------ sessions */
async function createSession(env, req, userId) {
  const token = randToken(32);
  const id = await sha256hex(token);
  const created = new Date();
  const expires = addDays(created, SESSION_DAYS);
  const ua = (req.headers.get('user-agent') || '').slice(0, 200);
  const ip = clientIp(req);
  const device = deviceLabel(ua);
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, ip, ua, device, revoked, notice_sent)
     VALUES (?1,?2,?3,?4,?3,?5,?6,?7,0,0)`
  ).bind(id, userId, created.toISOString(), expires.toISOString(), ip, ua, device).run();
  return { token, expires, device, ip };
}

export async function getSessionUser(env, req) {
  const token = getCookie(req, COOKIE);
  if (!token) return null;
  const id = await sha256hex(token);
  const row = await env.DB.prepare(
    `SELECT s.id AS sid, s.expires_at, s.device, u.id, u.email, u.email_lower, u.email_verified, u.disabled, u.role, u.created_at, u.last_login_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?1 AND s.revoked = 0`
  ).bind(id).first();
  if (!row) return null;
  if (row.disabled) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return row;
}
const sessionUser = getSessionUser;

const publicUser = (u) => ({
  id: u.id, email: u.email, verified: !!u.email_verified,
  created_at: u.created_at, last_login_at: u.last_login_at || null,
  is_admin: u.role === 'admin',
});

/* ------------------------------------------------------------------ email */
function mailHtml({ title, lead, cta, url, footer }) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"></head>
<body style="margin:0;background:#0b0e14;padding:24px;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#131722;border:1px solid #2a2e39;border-radius:14px">
<tr><td style="padding:26px 26px 8px">
<div style="font-size:13px;letter-spacing:.5px;color:#8a93a6">SMC Chart</div>
<h1 style="margin:8px 0 0;font-size:20px;color:#e6e9ef;font-weight:700">${title}</h1>
<p style="margin:12px 0 0;font-size:14px;line-height:1.8;color:#b7bdc9">${lead}</p>
</td></tr>
<tr><td style="padding:18px 26px">
${cta ? `<a href="${url}" style="display:inline-block;background:#2962ff;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:15px;font-weight:600">${cta}</a>` : ''}
${cta ? '' : `<div style="font-size:26px;font-weight:700;letter-spacing:6px;color:#e6e9ef">${url}</div>`}
</td></tr>
<tr><td style="padding:0 26px 22px">
<p style="margin:0;font-size:12px;line-height:1.7;color:#7b8393">لو الزرار مش شغال، انسخ الرابط ده في المتصفح:<br><span style="color:#9aa3b2;word-break:break-all">${url}</span></p>
<p style="margin:14px 0 0;font-size:12px;line-height:1.7;color:#7b8393">${footer || ''}</p>
</td></tr></table></body></html>`;
}

function parseFrom(v) {
  const s = String(v || '').trim();
  const m = /^(.*)<([^>]+)>$/.exec(s);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, '') || 'SMC Chart', email: m[2].trim() };
  return { name: 'SMC Chart', email: s };
}

/* Brevo first (works for any recipient on the free plan), Resend as fallback. */
async function sendMail(env, { to, subject, html, text }) {
  const from = parseFrom(env.MAIL_FROM || env.GMAIL_USER);
  /* v107: Gmail SMTP with an app password (smtp.gmail.com:465 over cloudflare:sockets) */
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
    /* Gmail sends as the Gmail account itself; MAIL_FROM only lends its display name */
    const gName = from.name && !/onboarding@resend\.dev/i.test(from.email) ? from.name : 'SMC Chart';
    const r = await smtpSend(env, { to, subject, html, text, fromName: gName, fromEmail: env.GMAIL_USER });
    if (r.ok) return r;
    return { ok: false, error: r.error || 'smtp_fail', detail: r.detail || '' };
  }
  if (env.BREVO_API_KEY) {
    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: from.name, email: from.email },
          to: [{ email: to }],
          subject, htmlContent: html, textContent: text || undefined,
        }),
      });
      const body = await r.text();
      if (!r.ok) return { ok: false, error: `brevo_${r.status}`, detail: body.slice(0, 300) };
      let id = null; try { id = JSON.parse(body).messageId; } catch (e) {}
      return { ok: true, id, via: 'brevo' };
    } catch (e) { return { ok: false, error: 'brevo_network', detail: String(e).slice(0, 200) }; }
  }
  if (env.ELASTICEMAIL_API_KEY) {
    try {
      const r = await fetch('https://api.elasticemail.com/v4/emails', {
        method: 'POST',
        headers: { 'x-elasticemail-apikey': env.ELASTICEMAIL_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({
          Recipients: [{ Email: to }],
          Content: {
            From: `${from.name || 'SMC Chart'} <${from.email}>`,
            Subject: subject,
            Body: [{ ContentType: 'HTML', Content: html, Charset: 'utf-8' }],
          },
        }),
      });
      const body = await r.text();
      if (!r.ok) return { ok: false, error: `elastic_${r.status}`, detail: body.slice(0, 300) };
      let id = null; try { const j = JSON.parse(body); id = (j.MessageID || (j.data && j.data.MessageID)) || null; } catch (e) {}
      return { ok: true, id, via: 'elasticemail' };
    } catch (e) { return { ok: false, error: 'elastic_network', detail: String(e).slice(0, 200) }; }
  }
  if (env.SMTP2GO_API_KEY) {
    try {
      const r = await fetch('https://api.smtp2go.com/v3/email/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          api_key: env.SMTP2GO_API_KEY,
          sender: `${from.name || 'SMC Chart'} <${from.email}>`,
          to: [to],
          subject,
          html_body: html,
          text_body: text || undefined,
        }),
      });
      const body = await r.text();
      let j = null; try { j = JSON.parse(body); } catch (e) {}
      const ok = r.ok && j && j.data && j.data.succeeded > 0;
      if (!ok) return { ok: false, error: `smtp2go_${r.status}`, detail: body.slice(0, 300) };
      return { ok: true, id: (j.data.email_id || null), via: 'smtp2go' };
    } catch (e) { return { ok: false, error: 'smtp2go_network', detail: String(e).slice(0, 200) }; }
  }
  if (env.MAILEROO_API_KEY) {
    try {
      const r = await fetch('https://smtp.maileroo.com/api/v2/emails', {
        method: 'POST',
        headers: { 'x-api-key': env.MAILEROO_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: { address: from.email, display_name: from.name || 'SMC Chart' },
          to: [{ address: to }],
          subject,
          html,
          text: text || undefined,
        }),
      });
      const body = await r.text();
      if (!r.ok) return { ok: false, error: `maileroo_${r.status}`, detail: body.slice(0, 300) };
      let id = null; try { const j = JSON.parse(body); id = (j.data && (j.data.reference_id || j.data.message_id)) || null; } catch (e) {}
      return { ok: true, id, via: 'maileroo' };
    } catch (e) { return { ok: false, error: 'maileroo_network', detail: String(e).slice(0, 200) }; }
  }
  if (env.MAILJET_KEY && env.MAILJET_SECRET) {
    try {
      const auth = 'Basic ' + btoa(`${env.MAILJET_KEY}:${env.MAILJET_SECRET}`);
      const r = await fetch('https://api.mailjet.com/v3.1/send', {
        method: 'POST',
        headers: { authorization: auth, 'content-type': 'application/json' },
        body: JSON.stringify({
          Messages: [{
            From: { Email: from.email, Name: from.name || 'SMC Chart' },
            To: [{ Email: to }],
            Subject: subject,
            HTMLPart: html,
            TextPart: text || undefined,
          }],
        }),
      });
      const body = await r.text();
      if (!r.ok) return { ok: false, error: `mailjet_${r.status}`, detail: body.slice(0, 300) };
      let id = null;
      try { const j = JSON.parse(body); id = j && j.Messages && j.Messages[0] && j.Messages[0].To && j.Messages[0].To[0] && j.Messages[0].To[0].MessageID; } catch (e) {}
      if (id === undefined) id = null;
      return { ok: true, id, via: 'mailjet' };
    } catch (e) { return { ok: false, error: 'mailjet_network', detail: String(e).slice(0, 200) }; }
  }
  if (env.RESEND_API_KEY) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM || 'SMC Chart <onboarding@resend.dev>', to: [to], subject, html, text: text || undefined }),
      });
      const body = await r.text();
      if (!r.ok) return { ok: false, error: `resend_${r.status}`, detail: body.slice(0, 300) };
      let id = null; try { id = JSON.parse(body).id; } catch (e) {}
      return { ok: true, id, via: 'resend' };
    } catch (e) { return { ok: false, error: 'resend_network', detail: String(e).slice(0, 200) }; }
  }
  return { ok: false, error: 'mail_not_configured' };
}

/* one-time tokens: random, stored hashed, single use, short TTL; older ones of the same kind are killed */
async function issueToken(env, userId, kind, ttlMs) {
  const token = kind === 'admin2fa' ? randDigits(6) : randToken(32);
  const id = await sha256hex(token);
  await env.DB.prepare(`UPDATE tokens SET used_at = ?1 WHERE user_id = ?2 AND kind = ?3 AND used_at IS NULL`)
    .bind(nowIso(), userId, kind).run();
  await env.DB.prepare(`INSERT INTO tokens (id, user_id, kind, created_at, expires_at) VALUES (?1,?2,?3,?4,?5)`)
    .bind(id, userId, kind, nowIso(), new Date(Date.now() + ttlMs).toISOString()).run();
  return token;
}
async function consumeToken(env, userId, kind, token) {
  if (!token) return false;
  const id = await sha256hex(token);
  const row = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1 AND kind = ?2 AND user_id = ?3`).bind(id, kind, userId || '').first();
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) return false;
  await env.DB.prepare(`UPDATE tokens SET used_at = ?1 WHERE id = ?2`).bind(nowIso(), id).run();
  return true;
}

const siteUrl = (env) => String(env.SITE_URL || '').replace(/\/$/, '');

async function sendVerifyMail(env, user) {
  const token = await issueToken(env, user.id, 'verify', VERIFY_HOURS * 3600000);
  const url = `${siteUrl(env)}/api/auth/verify?token=${token}`;
  return sendMail(env, {
    to: user.email,
    subject: 'تأكيد إيميلك في SMC Chart',
    html: mailHtml({
      title: 'أكد إيميلك',
      lead: 'اضغط الزرار ده عشان نأكد إن الإيميل بتاعك صح. الرابط صالح ٢٤ ساعة ومستخدم مرة واحدة.',
      cta: 'تأكيد الإيميل', url,
      footer: 'لو انت اللي عملت الحساب، مفيش حاجة تانية مطلوبة. لو مش انت، تجاهل الرسالة.',
    }),
    text: `أكد إيميلك في SMC Chart: ${url}`,
  });
}
async function sendResetMail(env, user) {
  const token = await issueToken(env, user.id, 'reset', RESET_HOURS * 3600000);
  const url = `${siteUrl(env)}/?reset=${token}`;
  return sendMail(env, {
    to: user.email,
    subject: 'استعادة كلمة السر — SMC Chart',
    html: mailHtml({
      title: 'استعادة كلمة السر',
      lead: 'وصلنا طلب بتغيير كلمة السر. اضغط الزرار عشان تحدد كلمة سر جديدة. الرابط صالح ساعتين ومستخدم مرة واحدة.',
      cta: 'كلمة سر جديدة', url,
      footer: 'لو ما طلبتش تغيير كلمة السر، تجاهل الرسالة — كلمة السر الحالية شغالة زي ما هي.',
    }),
    text: `كلمة سر جديدة: ${url}`,
  });
}
async function sendTwoFactorMail(env, user, code) {
  return sendMail(env, {
    to: user.email,
    subject: 'كود دخول الأدمن — SMC Chart',
    html: mailHtml({
      title: 'كود دخول الأدمن',
      lead: `الكود: <b style="font-size:20px;letter-spacing:4px">${code}</b><br>صالح ١٠ دقايق ومستخدم مرة واحدة.`,
      url: code, cta: '',
      footer: 'لو ما حاولتش تدخل، غيّر كلمة السر فورًا.',
    }),
    text: `كود دخول الأدمن: ${code}`,
  });
}
async function sendNewDeviceMail(env, user, session) {
  return sendMail(env, {
    to: user.email,
    subject: 'دخول جديد لحسابك — SMC Chart',
    html: mailHtml({
      title: 'دخول من جهاز جديد',
      lead: `فيه دخول جديد لحسابك من <b>${session.device}</b>${session.ip ? ' — IP: ' + session.ip : ''}.<br>لو ده انت، مفيش حاجة تعملها. لو مش انت، غيّر كلمة السر من الحساب فورًا.`,
      url: `${siteUrl(env)}/?reset=1`, cta: 'غيّر كلمة السر',
      footer: 'الوقت: ' + new Date().toISOString(),
    }),
    text: `دخول جديد من ${session.device}`,
  });
}

/* Turnstile (optional): skipped unless TURNSTILE_SECRET is configured. */
async function turnstileOk(env, req, token) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(token), remoteip: clientIp(req) });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const j = await r.json();
    return !!(j && j.success);
  } catch (e) { return false; }
}

/* ------------------------------------------------------------------ auth handlers */
const strictVerify = (env) => String(env.REQUIRE_VERIFIED || '0') === '1';

async function hRegister(req, env) {
  const b = await readJson(req);
  if (!b) return json({ error: 'bad_request' }, 400);
  const email = String(b.email || '').trim();
  const el = normEmail(email);
  const pw = String(b.password || '');
  const ip = clientIp(req);

  if (!validEmail(el)) return json({ error: 'bad_email', message: 'اكتب إيميل صح' }, 400);
  if (pw.length < PW_MIN) return json({ error: 'weak_password', message: `كلمة السر لازم ${PW_MIN} حروف على الأقل` }, 400);
  if (await countAttempts(env, { kind: 'register', ip, minutes: 60 }) > 8)
    return json({ error: 'rate_limited', message: 'محاولات كتير من نفس الجهاز، جرب بعد شوية' }, 429);
  if (!(await turnstileOk(env, req, b.turnstile)))
    return json({ error: 'captcha', message: 'اتأكد إنك مش روبوت وجرب تاني' }, 400);

  const existing = await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first();
  const elHash = await sha256hex(el);
  const gone = await env.DB.prepare(`SELECT * FROM deleted_hashes WHERE email_hash = ?1`).bind(elHash).first()
    || await env.DB.prepare(`SELECT * FROM deleted_users WHERE email_lower = ?1`).bind(el).first();
  if (gone && !existing) {
    /* the address was deleted before: a brand-new account starts empty, the tombstone stays */
    await env.DB.prepare(`DELETE FROM deleted_users WHERE email_lower = ?1`).bind(el).run();
  }

  let user;
  if (existing && existing.email_verified) {
    /* do not confirm the address exists: answer like a normal signup and tell the owner */
    await logAttempt(env, { kind: 'register', email: el, ip, ok: 0 });
    await sendMail(env, {
      to: existing.email,
      subject: 'حد حاول يسجل بإيميلك — SMC Chart',
      html: mailHtml({
        title: 'الإيميل ده معمول له حساب بالفعل',
        lead: 'حد حاول يعمل حساب جديد بنفس إيميلك. لو ده انت، ادخل عادي أو استعد كلمة السر.',
        url: `${siteUrl(env)}/?reset=1`, cta: 'استعادة كلمة السر',
        footer: 'لو مش انت، مفيش حاجة تعملها — حسابك زي ما هو.',
      }),
    });
    return json({ ok: true, pending: 'check_mail', strict: strictVerify(env) });
  }

  if (existing && !existing.email_verified) {
    /* unfinished signup: the new attempt replaces it, and old codes die with it (item 8) */
    await deleteUserData(env, existing.id, { tombstone: false, keepAttempts: true });
  }

  const id = uid();
  const hash = await hashPassword(pw, +(env.PBKDF2_ITER || 100000), +(env.PBKDF2_ROUNDS || 2));
  const created = nowIso();
  const role = el === normEmail(env.ADMIN_EMAIL) ? 'admin' : 'user';
  await env.DB.prepare(
    `INSERT INTO users (id, email, email_lower, pass_hash, email_verified, disabled, role, created_at) VALUES (?1,?2,?3,?4,0,0,?5,?6)`
  ).bind(id, email, el, hash, role, created).run();

  await logAttempt(env, { kind: 'register', email: el, ip, ok: 1 });
  await logEvent(env, { kind: 'register', userId: id, email: el, ip });

  user = { id, email, email_lower: el, email_verified: 0, role, created_at: created };
  const mail = await sendVerifyMail(env, user);
  const s = await createSession(env, req, id);
  return json(
    { ok: true, user: publicUser(user), verify_sent: !!mail.ok, strict: strictVerify(env) },
    201,
    { 'set-cookie': cookieHeader(s.token, SESSION_DAYS * 86400) }
  );
}

async function hLogin(req, env) {
  const b = await readJson(req);
  if (!b) return json({ error: 'bad_request' }, 400);
  const el = normEmail(b.email);
  const pw = String(b.password || '');
  const ip = clientIp(req);

  if (await countAttempts(env, { kind: 'login', email: el, ip, minutes: 15 }) > 30)
    return json({ error: 'rate_limited', message: 'محاولات دخول كتير — استنى ربع ساعة وجرب تاني' }, 429);
  if (!(await turnstileOk(env, req, b.turnstile)))
    return json({ error: 'captcha', message: 'اتأكد إنك مش روبوت وجرب تاني' }, 400);

  const u = await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first();
  const ok = u ? await verifyPassword(pw, u.pass_hash) : false;
  if (!u || !ok) {
    await logAttempt(env, { kind: 'login', email: el, ip, ok: 0 });
    return json({ error: 'bad_credentials', message: 'الإيميل أو كلمة السر غلط' }, 401);
  }
  if (u.disabled) return json({ error: 'disabled', message: 'الحساب ده متوقف — كلم الدعم' }, 403);
  if (strictVerify(env) && !u.email_verified)
    return json({ error: 'unverified', message: 'لازم تأكد إيميلك الأول — شوف الرسالة اللي وصلتك' }, 403);

  /* bootstrap: the address in ADMIN_EMAIL becomes an admin role in the DB */
  let role = u.role || 'user';
  if (normEmail(u.email) === normEmail(env.ADMIN_EMAIL) && role !== 'admin') {
    role = 'admin';
    await env.DB.prepare(`UPDATE users SET role = 'admin' WHERE id = ?1`).bind(u.id).run();
  }

  /* admin needs the emailed one-time code before a session exists */
  if (role === 'admin') {
    const code = await issueToken(env, u.id, 'admin2fa', TWOFA_MINUTES * 60000);
    const m = await sendTwoFactorMail(env, u, code);
    await logAttempt(env, { kind: 'login', email: el, ip, ok: 1 });
    return json({ ok: true, twofa: 'sent', mail: m.ok ? 'sent' : (m.error || 'failed'), email: u.email });
  }

  return finishLogin(req, env, u);
}

async function hLogin2fa(req, env) {
  const b = await readJson(req);
  const el = normEmail(b && b.email);
  const ip = clientIp(req);
  if (await countAttempts(env, { kind: 'login2fa', email: el, ip, minutes: 10 }) > 8)
    return json({ error: 'rate_limited', message: 'محاولات كتير — جرب بعد شوية' }, 429);
  const u = await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first();
  const good = u ? await consumeToken(env, u.id, 'admin2fa', String(b.code || '')) : false;
  await logAttempt(env, { kind: 'login2fa', email: el, ip, ok: good ? 1 : 0 });
  if (!good) return json({ error: 'bad_code', message: 'الكود غلط أو انتهت صلاحيته' }, 401);
  if (u.disabled) return json({ error: 'disabled' }, 403);
  await logEvent(env, { kind: '2fa', userId: u.id, email: u.email, ip });
  return finishLogin(req, env, u);
}

async function finishLogin(req, env, u) {
  const ip = clientIp(req);
  const known = await env.DB.prepare(
    `SELECT count(*) AS n FROM sessions WHERE user_id = ?1 AND device = ?2`
  ).bind(u.id, deviceLabel(req.headers.get('user-agent'))).first();

  await env.DB.prepare(`UPDATE users SET last_login_at = ?1, last_login_ip = ?2 WHERE id = ?3`).bind(nowIso(), ip, u.id).run();
  await logAttempt(env, { kind: 'login', email: normEmail(u.email), ip, ok: 1 });
  await logEvent(env, { kind: 'login', userId: u.id, email: u.email, ip });

  const s = await createSession(env, req, u.id);
  if (!known || !known.n) {
    const m = await sendNewDeviceMail(env, u, s);
    if (m.ok) await env.DB.prepare(`UPDATE sessions SET notice_sent = 1 WHERE id = ?1`).bind(await sha256hex(s.token)).run();
  }
  return json({ ok: true, user: publicUser({ ...u, last_login_at: nowIso() }) },
    200, { 'set-cookie': cookieHeader(s.token, SESSION_DAYS * 86400) });
}

async function hLogout(req, env) {
  const token = getCookie(req, COOKIE);
  if (token) {
    const id = await sha256hex(token);
    await env.DB.prepare(`UPDATE sessions SET revoked = 1 WHERE id = ?1`).bind(id).run();
    const u = await sessionUser(env, req);
    if (u) await logEvent(env, { kind: 'logout', userId: u.id, email: u.email, ip: clientIp(req) });
  }
  return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
}

async function hMe(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ user: null });
  return json({ user: publicUser(u), strict: strictVerify(env) });
}

async function hVerify(req, env, url) {
  const token = url.searchParams.get('token') || '';
  const next = (siteUrl(env) || '') + '/?verified=1';
  const fail = (siteUrl(env) || '') + '/?verified=0';
  if (!token) return Response.redirect(fail, 302);
  const id = await sha256hex(token);
  const row = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1 AND kind = 'verify'`).bind(id).first();
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) return Response.redirect(fail, 302);
  await env.DB.prepare(`UPDATE tokens SET used_at = ?1 WHERE id = ?2`).bind(nowIso(), id).run();
  await env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?1`).bind(row.user_id).run();
  await logEvent(env, { kind: 'verify', userId: row.user_id, ip: clientIp(req) });
  return Response.redirect(next, 302);
}

async function hResend(req, env) {
  const b = await readJson(req) || {};
  const u = await sessionUser(env, req);
  const el = u ? normEmail(u.email) : normEmail(b.email);
  const ip = clientIp(req);
  if (await countAttempts(env, { kind: 'forgot', email: el, ip, minutes: 30 }) > 6)
    return json({ error: 'rate_limited', message: 'طلبات كتير — استنى شوية' }, 429);
  const user = await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first();
  await logAttempt(env, { kind: 'forgot', email: el, ip, ok: !!user });
  if (!user || user.email_verified) return json({ ok: true });
  const mail = await sendVerifyMail(env, user);
  return json({ ok: true, mail: mail.ok ? 'sent' : (mail.error || 'failed') });
}

async function hForgot(req, env) {
  const b = await readJson(req) || {};
  const el = normEmail(b.email);
  const ip = clientIp(req);
  if (await countAttempts(env, { kind: 'forgot', email: el, ip, minutes: 30 }) > 6)
    return json({ error: 'rate_limited', message: 'طلبات كتير — استنى شوية' }, 429);
  if (!(await turnstileOk(env, req, b.turnstile)))
    return json({ error: 'captcha', message: 'اتأكد إنك مش روبوت وجرب تاني' }, 400);
  await logAttempt(env, { kind: 'forgot', email: el, ip, ok: 1 });
  const user = validEmail(el) ? await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first() : null;
  if (user && !user.disabled) await sendResetMail(env, user);
  return json({ ok: true });   /* same answer whether the address exists or not */
}

async function hReset(req, env) {
  const b = await readJson(req) || {};
  const token = String(b.token || '');
  const pw = String(b.password || '');
  if (pw.length < PW_MIN) return json({ error: 'weak_password', message: `كلمة السر لازم ${PW_MIN} حروف على الأقل` }, 400);
  const id = await sha256hex(token);
  const row = token ? await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1 AND kind = 'reset'`).bind(id).first() : null;
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now())
    return json({ error: 'bad_token', message: 'الرابط ده انتهت صلاحيته — اطلب رابط جديد' }, 400);
  const hash = await hashPassword(pw, +(env.PBKDF2_ITER || 100000), +(env.PBKDF2_ROUNDS || 2));
  await env.DB.prepare(`UPDATE users SET pass_hash = ?1, email_verified = 1 WHERE id = ?2`).bind(hash, row.user_id).run();
  await env.DB.prepare(`UPDATE tokens SET used_at = ?1 WHERE id = ?2`).bind(nowIso(), id).run();
  await env.DB.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?1`).bind(row.user_id).run();
  await logEvent(env, { kind: 'reset', userId: row.user_id, ip: clientIp(req) });
  return json({ ok: true });
}

async function hChangePassword(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  const b = await readJson(req) || {};
  const cur = String(b.current || ''), next = String(b.password || '');
  if (next.length < PW_MIN) return json({ error: 'weak_password', message: `كلمة السر لازم ${PW_MIN} حروف على الأقل` }, 400);
  const row = await env.DB.prepare(`SELECT pass_hash FROM users WHERE id = ?1`).bind(u.id).first();
  if (!(await verifyPassword(cur, row.pass_hash))) return json({ error: 'bad_credentials', message: 'كلمة السر الحالية غلط' }, 401);
  const hash = await hashPassword(next, +(env.PBKDF2_ITER || 100000), +(env.PBKDF2_ROUNDS || 2));
  await env.DB.prepare(`UPDATE users SET pass_hash = ?1 WHERE id = ?2`).bind(hash, u.id).run();
  await env.DB.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?1`).bind(u.id).run();
  const s = await createSession(env, req, u.id);
  await logEvent(env, { kind: 'password', userId: u.id, email: u.email, ip: clientIp(req) });
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(s.token, SESSION_DAYS * 86400) });
}

async function deleteUserData(env, userId, opts = {}) {
  const keepAttempts = !!opts.keepAttempts;
  for (const t of ['sessions', 'tokens', ...BUCKETS]) {
    await env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?1`).bind(userId).run();
  }
  const row = await env.DB.prepare(`SELECT email_lower FROM users WHERE id = ?1`).bind(userId).first();
  await env.DB.prepare(`DELETE FROM users WHERE id = ?1`).bind(userId).run();
  if (row && opts.tombstone !== false) {
    /* keep a hash only: enough to block a resurrect-from-backup, no personal data left behind */
    const h = await sha256hex(String(row.email_lower || ''));
    await env.DB.prepare(`INSERT INTO deleted_hashes (email_hash, deleted_at) VALUES (?1,?2)
      ON CONFLICT(email_hash) DO UPDATE SET deleted_at = ?2`).bind(h, nowIso()).run();
  }
}

async function hDeleteAccount(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  const b = await readJson(req) || {};
  const row = await env.DB.prepare(`SELECT pass_hash FROM users WHERE id = ?1`).bind(u.id).first();
  if (!(await verifyPassword(String(b.password || ''), row.pass_hash)))
    return json({ error: 'bad_credentials', message: 'كلمة السر غلط — الحساب مااتحذفش' }, 401);
  await logEvent(env, { kind: 'delete', userId: u.id, email: u.email, ip: clientIp(req) });
  await deleteUserData(env, u.id, { tombstone: true });
  return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
}

/* --------------------------------------------------------------- sync v2 */
function rowToRec(table, row) {
  const cfg = TABLES[table];
  const rec = { bucket: table, payload: safeParse(row.payload), version: row.version, updated_at: row.updated_at };
  cfg.keys.forEach((k) => { rec[k] = row[k]; });
  if (cfg.tomb) rec.deleted = !!row.deleted;
  if (table === 'watchlist') rec.pos = row.pos;
  return rec;
}
const safeParse = (s) => { try { return JSON.parse(s); } catch { return null; } };

async function hSyncGet(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  const out = {};
  for (const t of BUCKETS) {
    const r = await env.DB.prepare(`SELECT * FROM ${t} WHERE user_id = ?1`).bind(u.id).all();
    out[t] = (r.results || []).map((row) => rowToRec(t, row));
  }
  return json({ ok: true, buckets: out, user: publicUser(u), now: nowIso() });
}

async function hSyncPush(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  const body = await readJson(req);
  const records = body && Array.isArray(body.records) ? body.records : null;
  if (!records) return json({ error: 'bad_request' }, 400);
  if (records.length > MAX_BATCH_RECORDS) return json({ error: 'too_many', message: 'دفعة كبيرة أوي' }, 413);
  const raw = JSON.stringify(records);
  if (raw.length > MAX_BATCH_BYTES) return json({ error: 'too_large', message: 'البيانات كبيرة أوي' }, 413);

  const results = [];
  for (const rec of records) {
    const t = rec && rec.bucket;
    if (!TABLES[t]) { results.push({ ok: false, error: 'bad_bucket', ref: rec && rec.id }); continue; }
    const cfg = TABLES[t];
    const payload = JSON.stringify(rec.payload === undefined ? null : rec.payload);
    if (payload.length > MAX_RECORD) { results.push({ ok: false, error: 'record_too_large', bucket: t, id: rec.id, sym: rec.sym }); continue; }
    const keys = cfg.keys.map((k) => String(rec[k] == null ? '' : rec[k]));
    if (keys.some((k) => !k || k.length > 120)) { results.push({ ok: false, error: 'bad_key', bucket: t }); continue; }
    const ts = nowIso();
    const version = Number(rec.version || 0);
    const deleted = cfg.tomb && rec.deleted ? 1 : 0;

    if (!version) {
      /* insert new record; placeholders are built from the args array so they always line up */
      const cols = ['user_id']; const args = [u.id];
      for (const k of cfg.keys) { cols.push(k); args.push(rec[k]); }
      cols.push('payload'); args.push(payload);
      cols.push('version'); args.push(1);
      cols.push('updated_at'); args.push(ts);
      if (cfg.tomb) { cols.push('deleted'); args.push(deleted); }
      if (t === 'watchlist') { cols.push('pos'); args.push(Number(rec.pos || 0)); }
      const ph = cols.map((_, i) => '?' + (i + 1)).join(',');
      const sql = `INSERT INTO ${t} (${cols.join(',')}) VALUES (${ph}) ON CONFLICT DO NOTHING`;
      const r = await env.DB.prepare(sql).bind(...args).run();
      if (r.meta && r.meta.changes) { results.push({ ok: true, bucket: t, id: rec.id, sym: rec.sym, key: rec.key, version: 1 }); continue; }
      const cur = await env.DB.prepare(`SELECT * FROM ${t} WHERE user_id = ?1 AND ${cfg.keys.map((k, i) => `${k} = ?${i + 2}`).join(' AND ')}`)
        .bind(u.id, ...keys).first();
      results.push({ ok: false, conflict: true, bucket: t, id: rec.id, sym: rec.sym, key: rec.key, server: cur ? rowToRec(t, cur) : null });
      continue;
    }

    /* conditional update: only if the client's version is still the current one */
    const args = [payload, ts];
    let set = 'payload = ?1, version = version + 1, updated_at = ?2';
    const where = [];
    const add = (v) => { args.push(v); return '?' + args.length; };
    where.push('user_id = ' + add(u.id));
    for (const k of cfg.keys) where.push(k + ' = ' + add(rec[k]));
    if (t === 'watchlist') set += ', pos = ' + add(Number(rec.pos || 0));
    if (cfg.tomb) set += ', deleted = ' + add(deleted);
    const verPh = add(version);
    const sql = `UPDATE ${t} SET ${set} WHERE ${where.join(' AND ')} AND version = ${verPh}`;
    const r = await env.DB.prepare(sql).bind(...args).run();
    if (r.meta && r.meta.changes) {
      results.push({ ok: true, bucket: t, id: rec.id, sym: rec.sym, key: rec.key, version: version + 1 });
    } else {
      const cur = await env.DB.prepare(`SELECT * FROM ${t} WHERE user_id = ?1 AND ${cfg.keys.map((k, i) => `${k} = ?${i + 2}`).join(' AND ')}`)
        .bind(u.id, ...keys).first();
      results.push({ ok: false, conflict: true, bucket: t, id: rec.id, sym: rec.sym, key: rec.key, server: cur ? rowToRec(t, cur) : null });
    }
  }
  return json({ ok: true, results, now: nowIso() });
}

/* --------------------------------------------------------------- export (item 18) */
async function hExport(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return json({ error: 'unauthorized' }, 401);
  const out = { exported_at: nowIso(), account: { email: u.email, created_at: u.created_at, verified: !!u.email_verified }, buckets: {} };
  for (const t of BUCKETS) {
    const r = await env.DB.prepare(`SELECT * FROM ${t} WHERE user_id = ?1`).bind(u.id).all();
    out.buckets[t] = (r.results || []).map((row) => rowToRec(t, row));
  }
  await logEvent(env, { kind: 'export', userId: u.id, email: u.email, ip: clientIp(req) });
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="smc-chart-data-${Date.now()}.json"`,
      'cache-control': 'no-store',
    },
  });
}

/* --------------------------------------------------------------- Google sign-in (item 16) */
const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';

function unb64u(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  return unb64(s + '='.repeat((4 - (s.length % 4)) % 4));
}

/* Verifies a Google ID token locally: RS256 signature against Google's JWKS,
   plus audience / issuer / expiry / verified-email checks. No token is trusted blind. */
async function verifyGoogleIdToken(env, token) {
  const cid = env.GOOGLE_CLIENT_ID;
  if (!cid) return { error: 'google_disabled' };
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return { error: 'bad_token' };
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  } catch (e) { return { error: 'bad_token' }; }
  if (header.alg !== 'RS256') return { error: 'bad_alg' };
  if (payload.aud !== cid) return { error: 'bad_aud' };
  const iss = String(payload.iss || '');
  if (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') return { error: 'bad_iss' };
  if (!payload.exp || Date.now() / 1000 > payload.exp) return { error: 'expired' };
  if (!payload.email || payload.email_verified === false) return { error: 'email_unverified' };
  let jwks;
  try { jwks = await (await fetch(GOOGLE_JWKS, { cf: { cacheTtl: 3600 } })).json(); }
  catch (e) { return { error: 'jwks_unreachable' }; }
  const jwk = (jwks.keys || []).find((k) => k.kid === header.kid);
  if (!jwk) return { error: 'bad_kid' };
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  } catch (e) { return { error: 'bad_sig' }; }
  if (!ok) return { error: 'bad_sig' };
  return { email: normEmail(payload.email), name: String(payload.name || '').slice(0, 80) };
}

async function hGoogle(req, env) {
  const b = await readJson(req) || {};
  const ip = clientIp(req);
  if (await countAttempts(env, { kind: 'login', email: '', ip, minutes: 15 }) > 30)
    return json({ error: 'rate_limited', message: 'محاولات كتير — استنى ربع ساعة وجرب تاني' }, 429);
  const g = await verifyGoogleIdToken(env, b.credential);
  if (g.error) {
    await logAttempt(env, { kind: 'login', email: '', ip, ok: 0 });
    return json({ error: g.error, message: 'الدخول بجوجل مش اتأكد — جرب تاني' }, 400);
  }
  const el = g.email;
  let u = await env.DB.prepare(`SELECT * FROM users WHERE email_lower = ?1`).bind(el).first();
  if (!u) {
    const id = uid();
    /* password login is impossible for Google-only accounts: the stored hash is not a pbkdf2 hash */
    const ph = 'google$' + randToken(24);
    await env.DB.prepare(`INSERT INTO users (id, email, email_lower, pass_hash, email_verified, created_at) VALUES (?1,?2,?3,?4,1,?5)`)
      .bind(id, el, el, ph, nowIso()).run();
    u = await env.DB.prepare(`SELECT * FROM users WHERE id = ?1`).bind(id).first();
    await logEvent(env, { kind: 'register', userId: id, email: el, ip, detail: 'google' });
  } else if (!u.email_verified) {
    await env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?1`).bind(u.id).run();
    u.email_verified = 1;
  }
  if (u.disabled) return json({ error: 'disabled', message: 'الحساب ده متوقف' }, 403);
  await logAttempt(env, { kind: 'login', email: el, ip, ok: 1 });
  const role = u.role === 'admin' || normEmail(u.email) === normEmail(env.ADMIN_EMAIL) ? 'admin' : 'user';
  if (role === 'admin') {
    if (u.role !== 'admin') await env.DB.prepare(`UPDATE users SET role = 'admin' WHERE id = ?1`).bind(u.id).run();
    const code = await issueToken(env, u.id, 'admin2fa', TWOFA_MINUTES * 60000);
    const m = await sendTwoFactorMail(env, u, code);
    await logEvent(env, { kind: '2fa', userId: u.id, email: u.email, ip, detail: 'google' });
    return json({ ok: true, twofa: 'sent', mail: m.ok ? 'sent' : (m.error || 'failed'), email: u.email });
  }
  return finishLogin(req, env, u);
}

/* --------------------------------------------------------------- admin */
async function requireAdmin(req, env) {
  const u = await sessionUser(env, req);
  if (!u) return { error: json({ error: 'unauthorized' }, 401) };
  if (u.role !== 'admin') return { error: json({ error: 'forbidden' }, 403) };
  return { user: u };
}

async function hAdminOverview(req, env) {
  const a = await requireAdmin(req, env);
  if (a.error) return a.error;

  const users = await env.DB.prepare(
    `SELECT u.id, u.email, u.email_verified, u.disabled, u.role, u.created_at, u.last_login_at, u.last_login_ip,
            (SELECT count(*) FROM sessions s WHERE s.user_id = u.id AND s.revoked = 0 AND s.expires_at > ?1) AS active_sessions
       FROM users u ORDER BY u.created_at DESC LIMIT 500`
  ).bind(nowIso()).all();

  const counts = {};
  for (const t of BUCKETS) {
    const r = await env.DB.prepare(`SELECT user_id, count(*) AS n FROM ${t} GROUP BY user_id`).all();
    counts[t] = {};
    for (const row of (r.results || [])) counts[t][row.user_id] = row.n;
  }
  const total = await env.DB.prepare(`SELECT count(*) AS n FROM users`).first();
  const verified = await env.DB.prepare(`SELECT count(*) AS n FROM users WHERE email_verified = 1`).first();
  const disabled = await env.DB.prepare(`SELECT count(*) AS n FROM users WHERE disabled = 1`).first();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const active7 = await env.DB.prepare(`SELECT count(*) AS n FROM users WHERE last_login_at >= ?1`).bind(weekAgo).first();
  const events = await env.DB.prepare(`SELECT ts, kind, email, ip, detail FROM events ORDER BY id DESC LIMIT 40`).all();
  /* last scheduled backup (written by the cron worker); table may not exist yet */
  let backup = null;
  try {
    const b = await env.DB.prepare(`SELECT ts, bytes, ok, provider FROM backup_log ORDER BY id DESC LIMIT 1`).first();
    if (b) backup = { ts: b.ts, bytes: b.bytes, ok: !!b.ok, provider: b.provider, age_hours: Math.round((Date.now() - new Date(b.ts).getTime()) / 3600000) };
  } catch (e) {}

  return json({
    ok: true,
    stats: { users: total.n, verified: verified.n, disabled: disabled.n, active_7d: active7.n },
    users: (users.results || []).map((u) => ({
      id: u.id, email: u.email, verified: !!u.email_verified, disabled: !!u.disabled, role: u.role,
      created_at: u.created_at, last_login_at: u.last_login_at, last_login_ip: u.last_login_ip,
      active_sessions: u.active_sessions,
      data: {
        drawings: counts.drawings[u.id] || 0, watchlist: counts.watchlist[u.id] || 0,
        settings: counts.settings[u.id] || 0, alerts: counts.alerts[u.id] || 0,
      },
    })),
    events: events.results || [],
    backup,
  });
}

/* Full JSON dump of the database, admin only (item 15: free backup without R2/cron).
   D1 Time Travel covers the last 30 days at the storage level; this gives an off-site copy. */
async function hAdminBackup(req, env) {
  const a = await requireAdmin(req, env);
  if (a.error) return a.error;
  const LIMIT = 4000;
  const out = { exported_at: nowIso(), by: a.user.email, tables: {} };
  const plan = [
    ['users', `SELECT id, email, email_verified, disabled, role, created_at, last_login_at, last_login_ip FROM users ORDER BY created_at LIMIT ${LIMIT}`],
    ['sessions', `SELECT user_id, created_at, expires_at, last_seen_at, ip, ua, device, revoked, notice_sent FROM sessions ORDER BY created_at DESC LIMIT ${LIMIT}`],
    ['drawings', `SELECT * FROM drawings LIMIT ${LIMIT}`],
    ['alerts', `SELECT * FROM alerts LIMIT ${LIMIT}`],
    ['watchlist', `SELECT * FROM watchlist LIMIT ${LIMIT}`],
    ['settings', `SELECT * FROM settings LIMIT ${LIMIT}`],
    ['events', `SELECT * FROM events ORDER BY id DESC LIMIT ${LIMIT}`],
    ['deleted_hashes', `SELECT * FROM deleted_hashes LIMIT ${LIMIT}`],
  ];
  for (const [name, sql] of plan) {
    try {
      const r = await env.DB.prepare(sql).all();
      out.tables[name] = r.results || [];
    } catch (e) {
      out.tables[name] = { error: String(e && e.message || e) };
    }
  }
  await logEvent(env, { kind: 'backup', userId: a.user.id, email: a.user.email, ip: clientIp(req) });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new Response(JSON.stringify(out, null, 1), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="smc-chart-backup-${stamp}.json"`,
      'cache-control': 'no-store',
    },
  });
}

async function hAdminUser(req, env) {
  const a = await requireAdmin(req, env);
  if (a.error) return a.error;
  const b = await readJson(req) || {};
  const id = String(b.id || '');
  const action = String(b.action || '');
  const target = await env.DB.prepare(`SELECT id, email, role FROM users WHERE id = ?1`).bind(id).first();
  if (!target) return json({ error: 'not_found' }, 404);
  if (target.id === a.user.id && action !== 'noop')
    return json({ error: 'self', message: 'مش ممكن تعدّل حسابك من هنا' }, 400);

  if (action === 'disable' || action === 'enable') {
    await env.DB.prepare(`UPDATE users SET disabled = ?1 WHERE id = ?2`).bind(action === 'disable' ? 1 : 0, id).run();
    if (action === 'disable') await env.DB.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?1`).bind(id).run();
    await logEvent(env, { kind: action, userId: id, email: target.email, ip: clientIp(req), detail: 'admin:' + a.user.email });
    return json({ ok: true });
  }
  if (action === 'delete') {
    await logEvent(env, { kind: 'delete', userId: id, email: target.email, ip: clientIp(req), detail: 'admin:' + a.user.email });
    await deleteUserData(env, id, { tombstone: true, byAdmin: true });
    return json({ ok: true });
  }
  if (action === 'revoke_sessions') {
    await env.DB.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?1`).bind(id).run();
    await logEvent(env, { kind: 'revoke', userId: id, email: target.email, ip: clientIp(req), detail: 'admin' });
    return json({ ok: true });
  }
  return json({ error: 'bad_action' }, 400);
}

/* --------------------------------------------------------------- router */
export async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '') || '/';
  const m = request.method;

  if (!env.DB) return json({ error: 'db_not_configured', message: 'قاعدة البيانات مش مربوطة بالمشروع' }, 503);
  if (m !== 'GET' && m !== 'HEAD' && !originOk(request)) return json({ error: 'bad_origin' }, 403);

  try {
    if (path === '/auth/health') return json({ ok: true, db: true, mail: !!((env.GMAIL_USER && env.GMAIL_APP_PASSWORD) || env.BREVO_API_KEY || env.ELASTICEMAIL_API_KEY || env.SMTP2GO_API_KEY || env.MAILEROO_API_KEY || env.MAILJET_API_KEY || env.RESEND_API_KEY), site: env.SITE_URL || null, turnstile: !!env.TURNSTILE_SECRET, google: env.GOOGLE_CLIENT_ID || null });
    if (path === '/auth/register' && m === 'POST') return await hRegister(request, env);
    if (path === '/auth/login' && m === 'POST') return await hLogin(request, env);
    if (path === '/auth/google' && m === 'POST') return await hGoogle(request, env);
    if (path === '/auth/login/2fa' && m === 'POST') return await hLogin2fa(request, env);
    if (path === '/auth/logout' && m === 'POST') return await hLogout(request, env);
    if (path === '/auth/me' && m === 'GET') return await hMe(request, env);
    if (path === '/auth/verify' && m === 'GET') return await hVerify(request, env, url);
    if (path === '/auth/resend' && m === 'POST') return await hResend(request, env);
    if (path === '/auth/forgot' && m === 'POST') return await hForgot(request, env);
    if (path === '/auth/reset' && m === 'POST') return await hReset(request, env);
    if (path === '/auth/password' && m === 'POST') return await hChangePassword(request, env);
    if (path === '/auth/account' && m === 'DELETE') return await hDeleteAccount(request, env);
    if (path === '/auth/export' && m === 'GET') return await hExport(request, env);

    if (path === '/sync' && m === 'GET') return await hSyncGet(request, env);
    if (path === '/sync' && (m === 'PUT' || m === 'POST')) return await hSyncPush(request, env);

    if (path === '/admin/overview' && m === 'GET') return await hAdminOverview(request, env);
    if (path === '/admin/user' && m === 'POST') return await hAdminUser(request, env);
    if (path === '/admin/backup' && m === 'GET') return await hAdminBackup(request, env);

    return json({ error: 'not_found' }, 404);
  } catch (e) {
    return json({ error: 'server', message: 'حصل خطأ في السيرفر', detail: String((e && e.message) || e).slice(0, 200) }, 500);
  }
}

export default { handle, fetch: (req, env) => handle(req, env) };
