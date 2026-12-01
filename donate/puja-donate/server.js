require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const rateLimit = require('express-rate-limit');
const cfg = require('./config.json');

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---- storage: Firestore if FIREBASE_SERVICE_ACCOUNT is set, otherwise a local JSON file (dev only) ----
// Donation id = UTR, which makes duplicate UTRs impossible to store twice.
const yr = () => new Date().getFullYear(), rno = (n) => `R${yr()}-${String(n).padStart(4, '0')}`;
let store;
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  const admin = require('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const fdb = admin.firestore(), col = fdb.collection('donations'), counter = fdb.doc('meta/counter');
  store = {
    async create(d) { try { await col.doc(d.id).create(d); return true; } catch (e) { if (e.code === 6) return false; throw e; } },
    async list() { return (await col.orderBy('createdAt', 'desc').limit(500).get()).docs.map((x) => x.data()); },
    async donors() { return (await col.where('status', '==', 'approved').get()).docs.map((x) => x.data()).filter((d) => !d.anonymous).sort((a, b) => b.approvedAt.localeCompare(a.approvedAt)).slice(0, 100); },
    approve: (id) => fdb.runTransaction(async (t) => {
      const [d, c] = await Promise.all([t.get(col.doc(id)), t.get(counter)]);
      if (!d.exists || d.data().status !== 'pending') return null;
      const n = (c.exists ? c.data().n : 0) + 1, up = { status: 'approved', approvedAt: new Date().toISOString(), receiptNo: rno(n) };
      t.set(counter, { n }); t.update(col.doc(id), up); return { ...d.data(), ...up };
    }),
    async reject(id) { const d = await col.doc(id).get(); if (!d.exists || d.data().status !== 'pending') return false; await col.doc(id).update({ status: 'rejected' }); return true; },
  };
} else {
  console.log('No FIREBASE_SERVICE_ACCOUNT set: using local data/db.json (development only).');
  const DB = path.join(__dirname, 'data', 'db.json');
  fs.mkdirSync(path.dirname(DB), { recursive: true });
  const load = () => (fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : []), save = (d) => fs.writeFileSync(DB, JSON.stringify(d, null, 2));
  store = {
    async create(d) { const a = load(); if (a.some((x) => x.id === d.id)) return false; a.push(d); save(a); return true; },
    async list() { return load().reverse(); },
    async donors() { return load().filter((d) => d.status === 'approved' && !d.anonymous).reverse().slice(0, 100); },
    async approve(id) { const a = load(), d = a.find((x) => x.id === id); if (!d || d.status !== 'pending') return null;
      Object.assign(d, { status: 'approved', approvedAt: new Date().toISOString(), receiptNo: rno(a.filter((x) => x.receiptNo).length + 1) }); save(a); return d; },
    async reject(id) { const a = load(), d = a.find((x) => x.id === id); if (!d || d.status !== 'pending') return false; d.status = 'rejected'; save(a); return true; },
  };
}

// ---- email (prints to console if SMTP is not set, handy for testing) ----
const mailer = process.env.SMTP_HOST && nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 465,
  secure: (+process.env.SMTP_PORT || 465) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});
async function sendMail(to, subject, text, attachments) {
  if (!mailer) return console.log(`[MAIL to ${to}] ${subject}\n${text}\n`);
  await mailer.sendMail({ from: process.env.MAIL_FROM, to, subject, text, attachments });
}

// ---- OTP + sessions (in memory) ----
const otps = new Map();      // email -> {hash, exp, tries, name}
const sessions = new Map();  // token -> {email, name, exp}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const emailOk = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length < 120;
const clean = (s, n = 60) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);

const limiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 15 });

app.get('/api/config', (_, res) => res.json({ committeeName: cfg.committeeName, tagline: cfg.tagline, minAmount: cfg.minAmount }));

// ---- WhatsApp (Meta Cloud API; needs a business account + approved templates) ----
const WA = () => process.env.WA_TOKEN && process.env.WA_PHONE_ID;
const waCall = (p, body) => fetch(`https://graph.facebook.com/v20.0/${process.env.WA_PHONE_ID}/${p}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
  body: body instanceof FormData ? body : JSON.stringify(body),
}).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j.error || j)); return j; });
const lang = () => ({ code: process.env.WA_LANG || 'en' });

async function sendOtp(c, otp) {
  if (c.channel === 'email') return sendMail(c.contact, `${cfg.committeeName}: your verification code`, `Your code is ${otp}. It expires in 5 minutes.`);
  if (!WA()) return console.log(`[WHATSAPP OTP to ${c.contact}] code is ${otp}`);
  await waCall('messages', { messaging_product: 'whatsapp', to: c.contact, type: 'template', template: { name: process.env.WA_OTP_TEMPLATE, language: lang(),
    components: [{ type: 'body', parameters: [{ type: 'text', text: otp }] }, { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] }] } });
}

async function sendReceipt(d, pdf) {
  if (d.channel === 'email') return sendMail(d.contact, `Your donation receipt ${d.receiptNo}`, `Dear ${d.name},\n\nThank you for donating Rs. ${d.amount}. Your receipt is attached.\n\n${cfg.committeeName}`, [{ filename: `${d.receiptNo}.pdf`, content: pdf }]);
  if (!WA()) return console.log(`[WHATSAPP RECEIPT to ${d.contact}] ${d.receiptNo} (${pdf.length} bytes)`);
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp'); fd.append('type', 'application/pdf');
  fd.append('file', new Blob([pdf], { type: 'application/pdf' }), `${d.receiptNo}.pdf`);
  const m = await waCall('media', fd);
  await waCall('messages', { messaging_product: 'whatsapp', to: d.contact, type: 'template', template: { name: process.env.WA_RECEIPT_TEMPLATE, language: lang(),
    components: [{ type: 'header', parameters: [{ type: 'document', document: { id: m.id, filename: `${d.receiptNo}.pdf` } }] },
      { type: 'body', parameters: [{ type: 'text', text: d.name }, { type: 'text', text: String(d.amount) }, { type: 'text', text: d.receiptNo }] }] } });
}

// Accepts an email or a mobile number (10 digits = India, or full number with country code)
function parseContact(v) {
  v = clean(v, 120).toLowerCase();
  if (emailOk(v)) return { channel: 'email', contact: v };
  const d = v.replace(/[\s\-+()]/g, '');
  if (/^\d{10}$/.test(d)) return { channel: 'whatsapp', contact: '91' + d };
  if (/^\d{11,15}$/.test(d)) return { channel: 'whatsapp', contact: d };
  return null;
}

app.post('/api/otp/send', limiter, async (req, res) => {
  const name = clean(req.body.name), c = parseContact(req.body.contact);
  if (name.length < 2 || !c) return res.status(400).json({ error: 'Enter your name and a valid email or WhatsApp number.' });
  const prev = otps.get(c.contact);
  if (prev && Date.now() - prev.sent < 60e3) return res.status(429).json({ error: 'Wait a minute before asking for another code.' });
  const otp = String(crypto.randomInt(100000, 1000000));
  otps.set(c.contact, { hash: sha(otp), exp: Date.now() + 5 * 60e3, tries: 0, name, sent: Date.now(), channel: c.channel });
  try { await sendOtp(c, otp); res.json({ ok: true, channel: c.channel }); }
  catch (e) { console.error(e); otps.delete(c.contact); res.status(500).json({ error: 'Could not send the code. Try again.' }); }
});

app.post('/api/otp/verify', limiter, (req, res) => {
  const c = parseContact(req.body.contact), rec = c && otps.get(c.contact);
  if (!rec || rec.exp < Date.now() || rec.tries >= 3) { c && otps.delete(c.contact); return res.status(400).json({ error: 'Code expired. Request a new one.' }); }
  rec.tries++;
  if (sha(String(req.body.otp)) !== rec.hash) return res.status(400).json({ error: 'Wrong code.' });
  otps.delete(c.contact);
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { contact: c.contact, channel: c.channel, name: rec.name, exp: Date.now() + 30 * 60e3 });
  // The UPI ID is only revealed here, after verification.
  res.json({ token, upi: process.env.UPI_ID, payee: cfg.committeeName });
});

app.post('/api/donate', limiter, async (req, res) => {
  const s = sessions.get(req.body.token);
  if (!s || s.exp < Date.now()) return res.status(401).json({ error: 'Session expired. Verify again.' });
  const amount = Number(req.body.amount), utr = clean(req.body.utr, 12);
  if (!(amount >= cfg.minAmount && amount <= 1e6)) return res.status(400).json({ error: `Minimum amount is ₹${cfg.minAmount}.` });
  if (!/^\d{12}$/.test(utr)) return res.status(400).json({ error: 'UTR must be 12 digits (see your UPI app).' });
  try {
    const ok = await store.create({ id: utr, name: s.name, contact: s.contact, channel: s.channel, amount, utr, anonymous: !!req.body.anonymous, status: 'pending', createdAt: new Date().toISOString() });
    if (!ok) return res.status(409).json({ error: 'This UTR was already submitted.' });
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not save. Try again.' }); }
});

// Public donor wall: approved + not anonymous only
app.get('/api/donors', async (_, res) => {
  try { res.json((await store.donors()).map((d) => ({ name: d.name, amount: d.amount }))); } catch (e) { console.error(e); res.json([]); }
});

// ---- admin ----
const admin = (req, res, next) => {
  const a = Buffer.from(String(req.get('x-admin-password') || '')), b = Buffer.from(process.env.ADMIN_PASSWORD || '');
  if (!b.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Wrong password.' });
  next();
};
const adminLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 60 });

app.get('/api/admin/donations', adminLimiter, admin, async (_, res) => { try { res.json(await store.list()); } catch (e) { console.error(e); res.status(500).json({ error: 'Database error.' }); } });

function receiptPdf(d) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 50 }), chunks = [];
    doc.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(22).text(cfg.committeeName, { align: 'center' });
    doc.fontSize(14).text('Donation Receipt', { align: 'center' }).moveDown(2);
    doc.fontSize(12)
      .text(`Receipt No: ${d.receiptNo}`).text(`Date: ${new Date(d.approvedAt).toLocaleDateString('en-IN')}`)
      .text(`Donor: ${d.name}`).text(`Amount: Rs. ${d.amount}`).text(`UPI Ref (UTR): ${d.utr}`).moveDown(2)
      .fontSize(10).fillColor('gray').text('Thank you for your generous support. This is an acknowledgement of donation, not a tax-exemption certificate.');
    doc.end();
  });
}

app.post('/api/admin/:id/approve', adminLimiter, admin, async (req, res) => {
  try {
    const d = await store.approve(req.params.id);
    if (!d) return res.status(404).json({ error: 'Not found or already handled.' });
    try { await sendReceipt(d, await receiptPdf(d)); res.json({ ok: true }); }
    catch (e) { console.error(e); res.json({ ok: true, warning: 'Approved, but the receipt could not be sent.' }); }
  } catch (e) { console.error(e); res.status(500).json({ error: 'Database error.' }); }
});

app.post('/api/admin/:id/reject', adminLimiter, admin, async (req, res) => {
  try { (await store.reject(req.params.id)) ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found or already handled.' }); }
  catch (e) { console.error(e); res.status(500).json({ error: 'Database error.' }); }
});

app.listen(process.env.PORT || 3000, () => console.log('Running on http://localhost:' + (process.env.PORT || 3000)));
