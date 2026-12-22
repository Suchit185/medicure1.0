// Optional email alerts. If SMTP_HOST is not set in .env, emails are skipped (logged only).
const nodemailer = require("nodemailer");
const tx = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

async function sendMail(to, subject, text) {
  if (!tx) return console.log("[email skipped, SMTP not configured]", to, "|", subject);
  try {
    await tx.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
  } catch (e) {
    console.error("Email failed:", e.message);
  }
}
module.exports = { sendMail };
