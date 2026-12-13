const { DataTypes } = require('sequelize');

/**
 * One row per recipient. The same row drives both channels:
 *  - in-app : shown in the bell / notifications page (isRead, readAt)
 *  - email  : picked up by the email queue worker (email* columns)
 *
 * Email lifecycle:  not_required | pending -> processing -> sent
 *                                                     \-> failed -> (retry) -> processing ...
 */
module.exports = (sequelize) =>
  sequelize.define(
    'Notification',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      type: {
        type: DataTypes.ENUM(
          'account',
          'registration',
          'waitlist',
          'event_published',
          'event_updated',
          'event_cancelled',
          'reminder',
          'announcement',
          'system'
        ),
        allowNull: false,
        defaultValue: 'system',
      },
      title: { type: DataTypes.STRING(200), allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      link: { type: DataTypes.STRING(255), allowNull: true },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },

      isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      readAt: { type: DataTypes.DATE, allowNull: true },

      sendEmail: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      emailTo: { type: DataTypes.STRING(160), allowNull: true },
      emailSubject: { type: DataTypes.STRING(255), allowNull: true },
      emailHtml: { type: DataTypes.TEXT, allowNull: true },
      emailStatus: {
        type: DataTypes.ENUM('not_required', 'pending', 'processing', 'sent', 'failed'),
        allowNull: false,
        defaultValue: 'not_required',
      },
      emailAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      emailLastError: { type: DataTypes.TEXT, allowNull: true },
      emailMessageId: { type: DataTypes.STRING(255), allowNull: true },
      emailNextAttemptAt: { type: DataTypes.DATE, allowNull: true },
      emailSentAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'notifications',
      indexes: [
        { fields: ['user_id', 'is_read'] },
        { fields: ['email_status'] },
        { fields: ['created_at'] },
      ],
    }
  );
