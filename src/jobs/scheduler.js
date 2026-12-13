const cron = require('node-cron');
const { Op } = require('sequelize');
const { Event, Registration, Venue } = require('../models');
const { notify } = require('../services/notification.service');
const { formatDateTime } = require('../services/emailTemplates');

/** Send a reminder (in-app + email) to confirmed attendees ~24h before the event. */
async function sendReminders() {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const events = await Event.findAll({
    where: { status: 'published', reminderSentAt: null, startAt: { [Op.between]: [now, in24h] } },
    include: [{ model: Venue, as: 'venue' }],
  });

  for (const event of events) {
    // eslint-disable-next-line no-await-in-loop
    const regs = await Registration.findAll({ where: { eventId: event.id, status: 'confirmed' } });
    for (const registration of regs) {
      // eslint-disable-next-line no-await-in-loop
      await notify({
        userIds: [registration.userId],
        type: 'reminder',
        title: `Reminder: ${event.title}`,
        message: `Starts ${formatDateTime(event.startAt)} at ${event.venue ? event.venue.name : 'the venue'}. Ticket ${registration.ticketCode}.`,
        link: `/events/${event.id}`,
        eventId: event.id,
        sendEmail: true,
        template: 'reminder',
        templateData: { event, registration },
      });
    }
    // eslint-disable-next-line no-await-in-loop
    await event.update({ reminderSentAt: new Date() });
    console.log(`[scheduler] reminders queued for "${event.title}" (${regs.length})`);
  }
}

/** Move finished events to "completed". */
async function completeFinishedEvents() {
  const [count] = await Event.update(
    { status: 'completed' },
    { where: { status: 'published', endAt: { [Op.lt]: new Date() } } }
  );
  if (count) console.log(`[scheduler] ${count} event(s) marked completed`);
}

function start() {
  cron.schedule('*/10 * * * *', () => {
    sendReminders().catch((e) => console.error('[scheduler] reminders:', e.message));
    completeFinishedEvents().catch((e) => console.error('[scheduler] complete:', e.message));
  });
  // run once at boot
  setTimeout(() => {
    sendReminders().catch(() => {});
    completeFinishedEvents().catch(() => {});
  }, 3000);
  console.log('[scheduler] reminder + status jobs scheduled (every 10 min)');
}

module.exports = { start, sendReminders, completeFinishedEvents };
