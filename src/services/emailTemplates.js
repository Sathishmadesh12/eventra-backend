const env = require('../config/env');

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const formatDateTime = (d) =>
  new Date(d).toLocaleString('en-IN', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });

const absoluteUrl = (url) => {
  if (!url) return null;
  return /^https?:\/\//.test(url) ? url : `${env.apiUrl}${url}`;
};

/**
 * Base branded layout. Table based + inline styles so it renders well in Gmail / Outlook.
 */
const layout = ({ preheader = '', heading, name, paragraphs = [], details = [], cta, banner, footnote }) => {
  const detailRows = details
    .map(
      ([label, value]) => `
      <tr>
        <td style="padding:8px 0;color:#667085;font-size:13px;width:140px;vertical-align:top;">${esc(label)}</td>
        <td style="padding:8px 0;color:#101828;font-size:14px;font-weight:600;">${esc(value)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#F2F4F7;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F4F7;padding:32px 12px;">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E4E7EC;border-radius:12px;overflow:hidden;">
      <tr><td style="background:#0E1525;padding:20px 32px;">
        <span style="display:inline-block;width:28px;height:28px;border-radius:7px;background:#2547D0;color:#fff;font-weight:700;text-align:center;line-height:28px;font-size:15px;">E</span>
        <span style="color:#FFFFFF;font-size:17px;font-weight:700;letter-spacing:-0.2px;vertical-align:middle;margin-left:8px;">Eventra</span>
      </td></tr>
      ${banner ? `<tr><td><img src="${esc(absoluteUrl(banner))}" width="600" alt="" style="display:block;width:100%;max-height:240px;object-fit:cover;"></td></tr>` : ''}
      <tr><td style="padding:32px;">
        <h1 style="margin:0 0 16px;font-size:22px;line-height:30px;color:#101828;letter-spacing:-0.3px;">${esc(heading)}</h1>
        ${name ? `<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:#344054;">Hi ${esc(name)},</p>` : ''}
        ${paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:24px;color:#344054;">${esc(p)}</p>`).join('')}
        ${detailRows ? `<table role="presentation" width="100%" style="margin:20px 0;border-top:1px solid #EAECF0;border-bottom:1px solid #EAECF0;">${detailRows}</table>` : ''}
        ${cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px;"><tr><td style="background:#2547D0;border-radius:8px;">
          <a href="${esc(cta.url)}" style="display:inline-block;padding:12px 22px;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">${esc(cta.label)}</a>
        </td></tr></table>` : ''}
        ${footnote ? `<p style="margin:20px 0 0;font-size:13px;line-height:20px;color:#667085;">${esc(footnote)}</p>` : ''}
      </td></tr>
      <tr><td style="padding:20px 32px;background:#F9FAFB;border-top:1px solid #EAECF0;font-size:12px;line-height:18px;color:#98A2B3;">
        You are receiving this email because you have an Eventra account.
        Manage email preferences from your <a href="${env.clientUrl}/profile" style="color:#2547D0;">profile settings</a>.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
};

const eventDetails = (event) => [
  ['Event', event.title],
  ['Starts', formatDateTime(event.startAt)],
  ['Ends', formatDateTime(event.endAt)],
  ['Venue', event.venue ? `${event.venue.name}${event.venue.building ? `, ${event.venue.building}` : ''}` : 'To be announced'],
];

const eventUrl = (event) => `${env.clientUrl}/events/${event.id}`;

/** Each template returns { subject, html } for a given recipient. */
const templates = {
  welcome: ({ user }) => ({
    subject: 'Welcome to Eventra',
    html: layout({
      preheader: 'Your account is ready.',
      heading: 'Your Eventra account is ready',
      name: user.name,
      paragraphs: [
        'You can now browse upcoming college events, register in one click and get reminders before they start.',
      ],
      cta: { label: 'Explore events', url: `${env.clientUrl}/events` },
    }),
  }),

  passwordReset: ({ user, resetUrl }) => ({
    subject: 'Reset your Eventra password',
    html: layout({
      preheader: 'Password reset link (valid for 30 minutes).',
      heading: 'Reset your password',
      name: user.name,
      paragraphs: ['We received a request to reset your password. The link below is valid for 30 minutes.'],
      cta: { label: 'Reset password', url: resetUrl },
      footnote: 'If you did not request this, you can safely ignore this email. Your password will not change.',
    }),
  }),

  registrationConfirmed: ({ user, event, registration }) => ({
    subject: `Registration confirmed: ${event.title}`,
    html: layout({
      preheader: `Your ticket code is ${registration.ticketCode}`,
      heading: 'You are registered',
      name: user.name,
      banner: event.bannerUrl,
      paragraphs: ['Your seat is confirmed. Show the ticket code below at the venue for check-in.'],
      details: [['Ticket code', registration.ticketCode], ...eventDetails(event)],
      cta: { label: 'View event', url: eventUrl(event) },
    }),
  }),

  waitlisted: ({ user, event }) => ({
    subject: `Added to waitlist: ${event.title}`,
    html: layout({
      heading: 'You are on the waitlist',
      name: user.name,
      paragraphs: [
        'This event is currently full. We have added you to the waitlist and will notify you automatically if a seat opens up.',
      ],
      details: eventDetails(event),
      cta: { label: 'View event', url: eventUrl(event) },
    }),
  }),

  promotedFromWaitlist: ({ user, event, registration }) => ({
    subject: `A seat opened up: ${event.title}`,
    html: layout({
      heading: 'Good news, your seat is confirmed',
      name: user.name,
      banner: event.bannerUrl,
      paragraphs: ['A seat became available and your waitlist registration has been confirmed.'],
      details: [['Ticket code', registration.ticketCode], ...eventDetails(event)],
      cta: { label: 'View event', url: eventUrl(event) },
    }),
  }),

  eventPublished: ({ user, event }) => ({
    subject: `New event: ${event.title}`,
    html: layout({
      heading: event.title,
      name: user.name,
      banner: event.bannerUrl,
      paragraphs: [event.summary],
      details: eventDetails(event).slice(1),
      cta: { label: 'Register now', url: eventUrl(event) },
    }),
  }),

  eventUpdated: ({ user, event, changes }) => ({
    subject: `Schedule update: ${event.title}`,
    html: layout({
      heading: 'An event you registered for has changed',
      name: user.name,
      paragraphs: [`The following details were updated: ${changes.join(', ')}. Please review the latest information below.`],
      details: eventDetails(event),
      cta: { label: 'View event', url: eventUrl(event) },
    }),
  }),

  eventCancelled: ({ user, event }) => ({
    subject: `Cancelled: ${event.title}`,
    html: layout({
      heading: 'Event cancelled',
      name: user.name,
      paragraphs: [
        `Unfortunately "${event.title}" has been cancelled.`,
        event.cancellationReason ? `Reason: ${event.cancellationReason}` : '',
        'Your registration has been closed automatically. We apologise for the inconvenience.',
      ].filter(Boolean),
      cta: { label: 'Browse other events', url: `${env.clientUrl}/events` },
    }),
  }),

  reminder: ({ user, event, registration }) => ({
    subject: `Reminder: ${event.title} starts soon`,
    html: layout({
      heading: 'Your event starts within 24 hours',
      name: user.name,
      banner: event.bannerUrl,
      paragraphs: ['A quick reminder about the event you registered for. Please arrive 10 minutes early for check-in.'],
      details: [['Ticket code', registration ? registration.ticketCode : '-'], ...eventDetails(event)],
      cta: { label: 'View event', url: eventUrl(event) },
    }),
  }),

  announcement: ({ user, announcement }) => ({
    subject: `${announcement.priority === 'urgent' ? '[Urgent] ' : ''}${announcement.title}`,
    html: layout({
      heading: announcement.title,
      name: user.name,
      paragraphs: String(announcement.message).split(/\n+/),
      cta: { label: 'Open Eventra', url: `${env.clientUrl}/notifications` },
    }),
  }),
};

module.exports = { templates, formatDateTime };
