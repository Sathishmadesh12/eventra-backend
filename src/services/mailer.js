const nodemailer = require('nodemailer');
const env = require('../config/env');

/**
 * SMTP transport.
 * If SMTP_HOST is not configured we fall back to a JSON transport ("log mode"):
 * the email is fully rendered and the queue still moves it to "sent",
 * but nothing leaves the machine. Useful for demos without credentials.
 */
let transporter;
const isLogMode = !env.smtp.host;

const getTransporter = () => {
  if (transporter) return transporter;

  if (isLogMode) {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  } else {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
      pool: true,
      maxConnections: 3,
    });
  }
  return transporter;
};

const htmlToText = (html) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const sendMail = async ({ to, subject, html }) => {
  const info = await getTransporter().sendMail({
    from: env.smtp.from,
    to,
    subject,
    html,
    text: htmlToText(html),
  });

  if (isLogMode) {
    console.log(`[mail:log-mode] to=${to} subject="${subject}"`);
  }
  return info;
};

const verifyConnection = async () => {
  if (isLogMode) {
    console.log('[mail] SMTP_HOST not set -> running in log mode (emails are stored and logged, not delivered)');
    return true;
  }
  try {
    await getTransporter().verify();
    console.log(`[mail] SMTP connected: ${env.smtp.host}:${env.smtp.port}`);
    return true;
  } catch (err) {
    console.error(`[mail] SMTP verification failed: ${err.message}`);
    return false;
  }
};

module.exports = { sendMail, verifyConnection, isLogMode };
