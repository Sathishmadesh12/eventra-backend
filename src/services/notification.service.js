const { Op } = require('sequelize');
const { User, Notification } = require('../models');
const { templates } = require('./emailTemplates');
const emailQueue = require('../jobs/emailQueue');

/**
 * Central entry point for every notification in the system.
 *
 * Flow:
 *   1. Resolve recipients (respecting their email preference).
 *   2. Render a personalised email per recipient (subject + HTML).
 *   3. Store ONE row per recipient in `notifications` (in-app + email columns).
 *   4. Wake the email queue worker, which sends pending rows over SMTP
 *      and records the result (sent / failed + error + retry schedule).
 *
 * @param {object} opts
 * @param {string[]} opts.userIds            recipients
 * @param {string}   opts.type               notification type enum
 * @param {string}   opts.title              in-app title
 * @param {string}   opts.message            in-app body
 * @param {string}  [opts.link]              frontend route to open
 * @param {string}  [opts.template]          key from emailTemplates.templates
 * @param {object}  [opts.templateData]      extra data for the template (event, registration...)
 * @param {boolean} [opts.sendEmail=false]   also deliver by email
 * @param {boolean} [opts.forceEmail=false]  ignore the user's email preference (security mails)
 * @param {string}  [opts.eventId]
 * @param {string}  [opts.announcementId]
 * @param {object}  [opts.metadata]
 * @param {object}  [options.transaction]    sequelize transaction
 */
async function notify(opts, { transaction } = {}) {
  const {
    userIds, type, title, message, link, template, templateData = {}, sendEmail = false, forceEmail = false,
    eventId = null, announcementId = null, metadata = {},
  } = opts;

  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return [];

  const users = await User.findAll({
    where: { id: { [Op.in]: ids }, isActive: true },
    attributes: ['id', 'name', 'email', 'emailNotifications'],
    transaction,
  });

  const rows = users.map((user) => {
    const wantsEmail = Boolean(sendEmail && template && (forceEmail || user.emailNotifications));
    let emailSubject = null;
    let emailHtml = null;

    if (wantsEmail) {
      const rendered = templates[template]({ user, ...templateData });
      emailSubject = rendered.subject;
      emailHtml = rendered.html;
    }

    return {
      userId: user.id,
      type,
      title,
      message,
      link,
      eventId,
      announcementId,
      metadata,
      sendEmail: wantsEmail,
      emailTo: wantsEmail ? user.email : null,
      emailSubject,
      emailHtml,
      emailStatus: wantsEmail ? 'pending' : 'not_required',
    };
  });

  const created = await Notification.bulkCreate(rows, { transaction });

  if (created.some((n) => n.sendEmail)) {
    if (transaction) transaction.afterCommit(() => emailQueue.kick());
    else emailQueue.kick();
  }

  return created;
}

module.exports = { notify };
