const { QueryTypes } = require('sequelize');
const env = require('../config/env');
const { sequelize, Notification } = require('../models');
const { sendMail } = require('../services/mailer');

/**
 * Database backed email queue.
 *
 * The `notifications` table IS the queue. Rows with send_email = true and
 * email_status = 'pending' (or 'failed' and due for retry) are claimed with
 * FOR UPDATE SKIP LOCKED so that several API instances can run the worker
 * safely without sending the same email twice.
 */

const { intervalMs, batchSize, maxAttempts } = env.emailQueue;

let timer = null;
let running = false;
let kickPending = false;

const CLAIM_SQL = `
  UPDATE notifications
     SET email_status = 'processing', updated_at = NOW()
   WHERE id IN (
     SELECT id FROM notifications
      WHERE send_email = true
        AND (
              email_status = 'pending'
          OR (email_status = 'failed'
              AND email_attempts < :maxAttempts
              AND (email_next_attempt_at IS NULL OR email_next_attempt_at <= NOW()))
        )
      ORDER BY created_at ASC
      LIMIT :limit
      FOR UPDATE SKIP LOCKED
   )
RETURNING id`;

/** Exponential-ish back-off: 1 min, 4 min, 9 min ... */
const nextAttemptDate = (attempts) => new Date(Date.now() + attempts * attempts * 60 * 1000);

async function processBatch() {
  const claimed = await sequelize.query(CLAIM_SQL, {
    replacements: { maxAttempts, limit: batchSize },
    type: QueryTypes.SELECT,
  });
  const ids = claimed.map((r) => r.id);
  if (!ids.length) return 0;

  const items = await Notification.findAll({ where: { id: ids } });

  await Promise.all(
    items.map(async (n) => {
      try {
        const info = await sendMail({ to: n.emailTo, subject: n.emailSubject, html: n.emailHtml });
        await n.update({
          emailStatus: 'sent',
          emailSentAt: new Date(),
          emailAttempts: n.emailAttempts + 1,
          emailMessageId: info && info.messageId ? String(info.messageId).slice(0, 250) : null,
          emailLastError: null,
          emailNextAttemptAt: null,
        });
      } catch (err) {
        const attempts = n.emailAttempts + 1;
        await n.update({
          emailStatus: 'failed',
          emailAttempts: attempts,
          emailLastError: String(err.message || err).slice(0, 1000),
          emailNextAttemptAt: attempts < maxAttempts ? nextAttemptDate(attempts) : null,
        });
        console.error(`[email-queue] failed to=${n.emailTo} attempt=${attempts}: ${err.message}`);
      }
    })
  );

  return ids.length;
}

async function run() {
  if (running) {
    kickPending = true;
    return;
  }
  running = true;
  try {
    // keep draining while full batches come back
    // eslint-disable-next-line no-await-in-loop
    while ((await processBatch()) === batchSize);
  } catch (err) {
    console.error('[email-queue] worker error:', err.message);
  } finally {
    running = false;
    if (kickPending) {
      kickPending = false;
      setImmediate(run);
    }
  }
}

/** Recover rows left in "processing" if the server crashed mid-send. */
async function recoverStuck() {
  await sequelize.query(
    `UPDATE notifications SET email_status = 'pending'
      WHERE email_status = 'processing' AND updated_at < NOW() - INTERVAL '10 minutes'`
  );
}

function start() {
  if (timer) return;
  recoverStuck().catch(() => {});
  timer = setInterval(run, intervalMs);
  setImmediate(run);
  console.log(`[email-queue] worker started (every ${intervalMs / 1000}s, batch ${batchSize}, max attempts ${maxAttempts})`);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Trigger an immediate run (called right after new notifications are stored). */
function kick() {
  if (env.isVercel) {
    // Serverless: keep the function alive after the response until the emails are sent.
    // eslint-disable-next-line global-require
    const { waitUntil } = require('@vercel/functions');
    waitUntil(run());
    return;
  }
  setImmediate(run);
}

module.exports = { start, stop, kick, run };
