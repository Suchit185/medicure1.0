// Creates demo data: npm run seed
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { User, Hospital, Doctor, Patient, Appointment, Counter } = require("./models");

(async () => {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/medicure");
  await Promise.all([User, Hospital, Doctor, Patient, Appointment, Counter].map((M) => M.deleteMany({})));
  const hash = (p) => bcrypt.hash(p, 10);
  const city = await Hospital.create({ name: "City Care Hospital", status: "approved" });
  const green = await Hospital.create({ name: "Green Valley Clinic", status: "pending" });
  await User.create([
    { name: "System Admin", email: "admin@medicure.test", role: "admin", passHash: await hash("admin123") },
    { name: "City Care Desk", email: "citycare@medicure.test", role: "hospital", hospital: city._id, passHash: await hash("hosp123") },
    { name: "Green Valley Desk", email: "green@medicure.test", role: "hospital", hospital: green._id, passHash: await hash("hosp123") },
  ]);
  const rao = await User.create({ name: "Dr. Anita Rao", email: "dr.rao@medicure.test", role: "doctor", hospital: city._id, passHash: await hash("doc123") });
  await Doctor.create([
    { hospital: city._id, name: "Dr. Anita Rao", spec: "General Medicine", user: rao._id },
    { hospital: city._id, name: "Dr. Vikram Shah", spec: "Pediatrics" },
  ]);
  console.log("Seeded. Admin: admin@medicure.test / admin123 | Hospital: citycare@medicure.test / hosp123 | Doctor: dr.rao@medicure.test / doc123");
  await mongoose.disconnect();
})();
