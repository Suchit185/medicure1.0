const m = require("mongoose");
const S = m.Schema;
const ref = (n) => ({ type: S.Types.ObjectId, ref: n });
const T = { timestamps: true };

const User = m.model("User", new S({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  passHash: String,
  role: { type: String, enum: ["admin", "hospital", "doctor", "patient"] },
  hospital: ref("Hospital"),
}, T));

const Hospital = m.model("Hospital", new S({
  name: String,
  status: { type: String, enum: ["pending", "approved", "blocked"], default: "pending" },
}, T));

const Doctor = m.model("Doctor", new S({ hospital: ref("Hospital"), name: String, spec: String, user: ref("User") }, T));

const Patient = m.model("Patient", new S({ user: ref("User"), code: String, name: String, phone: String }, T));

const Appointment = m.model("Appointment", new S({
  patient: ref("Patient"),
  hospital: ref("Hospital"),
  doctor: ref("Doctor"),
  date: String,            // YYYY-MM-DD
  slot: String,            // 09:00, 09:30 ...
  reason: String,
  seq: Number,             // running number per hospital per day
  token: String,           // T01, T02 ...
  status: { type: String, enum: ["booked", "called", "completed", "noshow", "cancelled"], default: "booked" },
}, T));

const Counter = m.model("Counter", new S({ _id: String, seq: { type: Number, default: 0 } }));

module.exports = { User, Hospital, Doctor, Patient, Appointment, Counter };
