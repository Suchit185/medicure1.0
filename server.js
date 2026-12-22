require("dotenv").config();
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { User, Hospital, Doctor, Patient, Appointment, Counter } = require("./models");
const { sendMail } = require("./mailer");

const SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

/* ---------- helpers ---------- */
const pad = (n) => String(n).padStart(2, "0");
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  if (e.name === "CastError") e.status = 400, e.message = "Invalid request.";
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : "Server error." });
});
const sign = (u) => jwt.sign({ id: u._id }, SECRET, { expiresIn: "12h" });
const nextSeq = async (key) => (await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { new: true, upsert: true })).seq;
// filter for the signed-in hospital user, or for one doctor's own patients
async function scopeFilter(req, extra) {
  const f = { hospital: req.user.hospital, ...extra };
  if (req.user.role === "doctor") f.doctor = (await Doctor.findOne({ user: req.user._id }))._id;
  return f;
}

const auth = wrap(async (req, res, next) => {
  let user = null;
  try {
    const p = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET);
    user = await User.findById(p.id);
  } catch (e) { /* invalid token */ }
  if (!user) fail(401, "Please sign in again.");
  req.user = user;
  next();
});
const only = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Not allowed." });
const hospitalOk = wrap(async (req, res, next) => {
  const h = await Hospital.findById(req.user.hospital);
  if (!h || h.status !== "approved") fail(403, "Your hospital is not approved.");
  next();
});

/* ---------- auth ---------- */
app.post("/api/auth/register", wrap(async (req, res) => {
  const { role, name, email, password, phone } = req.body;
  if (!["patient", "hospital"].includes(role)) fail(400, "Invalid role.");
  if (!name || !/^\S+@\S+\.\S+$/.test(email || "") || (password || "").length < 4) fail(400, "Fill every field. Password needs 4+ characters.");
  if (role === "patient" && !/^\d{10}$/.test(phone || "")) fail(400, "Phone needs 10 digits.");
  if (await User.findOne({ email: email.toLowerCase() })) fail(400, "That email is already registered.");
  const user = await User.create({ name, email, role, passHash: await bcrypt.hash(password, 10) });
  if (role === "patient") {
    const n = await nextSeq("patient");
    await Patient.create({ user: user._id, code: "P" + pad(n), name, phone });
  } else {
    const h = await Hospital.create({ name, status: "pending" });
    user.hospital = h._id;
    await user.save();
  }
  res.json({ token: role === "patient" ? sign(user) : null });
}));

app.post("/api/auth/login", wrap(async (req, res) => {
  const { role, email, password } = req.body;
  const user = await User.findOne({ email: String(email || "").toLowerCase(), role });
  if (!user || !(await bcrypt.compare(String(password || ""), user.passHash))) fail(401, `Email or password is wrong for ${role} sign-in.`);
  if (role === "hospital" || role === "doctor") {
    const h = await Hospital.findById(user.hospital);
    if (h.status === "blocked") fail(403, "This hospital account is blocked. Contact the admin.");
    if (h.status !== "approved") fail(403, "Your hospital is waiting for admin approval.");
  }
  res.json({ token: sign(user) });
}));

/* ---------- public queue board (tokens and IDs only) ---------- */
app.get("/api/public", wrap(async (req, res) => {
  const date = isDate(req.query.date) ? req.query.date : new Date().toISOString().slice(0, 10);
  const hospitals = await Hospital.find({ status: "approved" }).select("name").lean();
  const list = await Appointment.find({ date, hospital: { $in: hospitals.map((h) => h._id) } })
    .sort({ slot: 1, seq: 1 }).populate("patient", "code").lean();
  res.json({
    hospitals,
    queue: list.map((a) => ({ hospitalId: a.hospital, token: a.token, slot: a.slot, code: a.patient.code, status: a.status })),
  });
}));

/* ---------- data for the signed-in user (scoped by role) ---------- */
app.get("/api/bootstrap", auth, wrap(async (req, res) => {
  const u = req.user;
  const me = { id: String(u._id), name: u.name, email: u.email, role: u.role, hid: u.hospital ? String(u.hospital) : null };
  let hospitals = [], doctors = [], patients = [], appts = [], users = [];
  if (u.role === "patient") {
    const p = await Patient.findOne({ user: u._id }).lean();
    hospitals = await Hospital.find({ status: "approved" }).lean();
    doctors = await Doctor.find({ hospital: { $in: hospitals.map((h) => h._id) } }).lean();
    patients = [p];
    appts = await Appointment.find({ patient: p._id }).sort({ createdAt: 1 }).lean();
    for (const a of appts) {
      a.ahead = a.status === "booked"
        ? await Appointment.countDocuments({ hospital: a.hospital, date: a.date, status: "booked", $or: [{ slot: { $lt: a.slot || "" } }, { slot: a.slot, seq: { $lt: a.seq } }] })
        : 0;
    }
  } else if (u.role === "hospital") {
    hospitals = await Hospital.find({ _id: u.hospital }).lean();
    doctors = await Doctor.find({ hospital: u.hospital }).lean();
    appts = await Appointment.find({ hospital: u.hospital }).sort({ createdAt: 1 }).lean();
    patients = await Patient.find({ _id: { $in: appts.map((a) => a.patient) } }).lean();
  } else if (u.role === "doctor") {
    const d = await Doctor.findOne({ user: u._id }).lean();
    hospitals = await Hospital.find({ _id: u.hospital }).lean();
    doctors = [d];
    appts = await Appointment.find({ doctor: d._id }).sort({ createdAt: 1 }).lean();
    patients = await Patient.find({ _id: { $in: appts.map((a) => a.patient) } }).lean();
  } else {
    hospitals = await Hospital.find().lean();
    appts = await Appointment.find().lean();
    patients = (await Patient.find().lean()).map((p) => ({ _id: p._id, code: p.code }));
    users = await User.find().select("name email role").lean();
  }
  res.json({ me, hospitals, doctors, patients, appts, users });
}));

/* ---------- time slots ---------- */
const SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
const SLOT_CAPACITY = 3; // patients per slot per hospital
app.get("/api/slots", wrap(async (req, res) => {
  const { hospitalId, date } = req.query;
  if (!mongoose.isValidObjectId(hospitalId) || !isDate(date)) fail(400, "Choose a hospital and a valid date.");
  const used = await Appointment.aggregate([
    { $match: { hospital: new mongoose.Types.ObjectId(hospitalId), date, status: { $ne: "cancelled" } } },
    { $group: { _id: "$slot", n: { $sum: 1 } } },
  ]);
  const taken = Object.fromEntries(used.map((u) => [u._id, u.n]));
  res.json({ slots: SLOTS.map((time) => ({ time, left: Math.max(0, SLOT_CAPACITY - (taken[time] || 0)) })) });
}));

/* ---------- patient ---------- */
app.post("/api/appointments", auth, only("patient"), wrap(async (req, res) => {
  const { hospitalId, doctorId, date, slot, reason } = req.body;
  if (!isDate(date)) fail(400, "Choose a valid date.");
  if (!SLOTS.includes(slot)) fail(400, "Choose a time slot.");
  const h = await Hospital.findById(hospitalId);
  if (!h || h.status !== "approved") fail(400, "Choose an approved hospital.");
  let doctor = null;
  if (doctorId) {
    doctor = await Doctor.findOne({ _id: doctorId, hospital: h._id });
    if (!doctor) fail(400, "That doctor does not work at this hospital.");
  }
  const p = await Patient.findOne({ user: req.user._id });
  const taken = await Appointment.countDocuments({ hospital: h._id, date, slot, status: { $ne: "cancelled" } });
  if (taken >= SLOT_CAPACITY) fail(400, "That time slot is full. Please choose another.");
  const n = await nextSeq(`${h._id}:${date}`);
  const a = await Appointment.create({
    patient: p._id, hospital: h._id, doctor: doctor && doctor._id, date, slot,
    reason: String(reason || "").slice(0, 80), seq: n, token: "T" + pad(n),
  });
  sendMail(req.user.email, `Appointment booked: token ${a.token}`,
    `Hello ${req.user.name},\n\nYour appointment at ${h.name} is booked for ${date} at ${slot}.\nToken: ${a.token}   Patient ID: ${p.code}\n\n- Medicure`);
  res.json({ token: a.token });
}));

app.post("/api/appointments/:id/cancel", auth, only("patient", "hospital"), wrap(async (req, res) => {
  const a = await Appointment.findById(req.params.id);
  if (!a) fail(404, "Appointment not found.");
  let mine;
  if (req.user.role === "patient") mine = String((await Patient.findOne({ user: req.user._id }))._id) === String(a.patient);
  else mine = String(a.hospital) === String(req.user.hospital);
  if (!mine) fail(403, "Not allowed.");
  if (a.status !== "booked") fail(400, "Only booked appointments can be cancelled.");
  a.status = "cancelled";
  await a.save();
  res.json({ ok: true });
}));

/* ---------- hospital ---------- */
app.post("/api/appointments/:id/status", auth, only("hospital", "doctor"), hospitalOk, wrap(async (req, res) => {
  const { status } = req.body;
  if (!["completed", "noshow"].includes(status)) fail(400, "Invalid status.");
  const a = await Appointment.findOne(await scopeFilter(req, { _id: req.params.id }));
  if (!a) fail(404, "Appointment not found.");
  if (a.status !== "called") fail(400, "Only a called patient can be completed or marked no-show.");
  a.status = status;
  await a.save();
  res.json({ ok: true });
}));

app.post("/api/queue/call-next", auth, only("hospital", "doctor"), hospitalOk, wrap(async (req, res) => {
  const date = req.body.date;
  if (!isDate(date)) fail(400, "Invalid date.");
  const filter = await scopeFilter(req, { date });
  const next = await Appointment.findOne({ ...filter, status: "booked" }).sort({ slot: 1, seq: 1 });
  if (!next) fail(400, "No one is waiting.");
  await Appointment.updateMany({ ...filter, status: "called" }, { status: "completed" });
  next.status = "called";
  await next.save();
  const pp = await Patient.findById(next.patient).populate("user", "email");
  const hs = await Hospital.findById(next.hospital);
  if (pp && pp.user) sendMail(pp.user.email, `Your token ${next.token} is being called`,
    `Hello ${pp.name},\n\nToken ${next.token} (${pp.code}) is now being called at ${hs.name}. Please go to the doctor.\n\n- Medicure`);
  res.json({ ok: true });
}));

app.post("/api/doctors", auth, only("hospital"), hospitalOk, wrap(async (req, res) => {
  const name = String(req.body.name || "").trim(), spec = String(req.body.spec || "").trim();
  if (!name || !spec) fail(400, "Enter name and specialty.");
  const email = String(req.body.email || "").trim().toLowerCase(), password = String(req.body.password || "");
  let user = null;
  if (email || password) {
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 4) fail(400, "Doctor login needs a valid email and a 4+ character password.");
    if (await User.findOne({ email })) fail(400, "That email is already registered.");
    user = await User.create({ name, email, role: "doctor", hospital: req.user.hospital, passHash: await bcrypt.hash(password, 10) });
  }
  await Doctor.create({ hospital: req.user.hospital, name, spec, user: user && user._id });
  res.json({ ok: true });
}));

app.delete("/api/doctors/:id", auth, only("hospital"), hospitalOk, wrap(async (req, res) => {
  const d = await Doctor.findOneAndDelete({ _id: req.params.id, hospital: req.user.hospital });
  if (d && d.user) await User.deleteOne({ _id: d.user });
  res.json({ ok: true });
}));

/* ---------- admin ---------- */
app.post("/api/hospitals/:id/status", auth, only("admin"), wrap(async (req, res) => {
  if (!["approved", "blocked", "pending"].includes(req.body.status)) fail(400, "Invalid status.");
  await Hospital.findByIdAndUpdate(req.params.id, { status: req.body.status });
  res.json({ ok: true });
}));

app.delete("/api/users/:id", auth, only("admin"), wrap(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) fail(404, "User not found.");
  if (u.role === "admin") fail(400, "Admin accounts cannot be removed.");
  await u.deleteOne();
  res.json({ ok: true });
}));

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

/* ---------- start ---------- */
const PORT = process.env.PORT || 3000;
mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/medicure")
  .then(() => app.listen(PORT, () => console.log(`Medicure running at http://localhost:${PORT}`)))
  .catch((e) => { console.error("MongoDB connection failed:", e.message); process.exit(1); });
