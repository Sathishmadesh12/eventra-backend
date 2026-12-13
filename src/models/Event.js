const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Event',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      title: { type: DataTypes.STRING(160), allowNull: false },
      summary: { type: DataTypes.STRING(280), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: false },
      startAt: { type: DataTypes.DATE, allowNull: false },
      endAt: { type: DataTypes.DATE, allowNull: false },
      registrationDeadline: { type: DataTypes.DATE, allowNull: true },
      capacity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
      bannerUrl: { type: DataTypes.STRING, allowNull: true },
      status: {
        type: DataTypes.ENUM('draft', 'published', 'cancelled', 'completed'),
        allowNull: false,
        defaultValue: 'draft',
      },
      isFeatured: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      tags: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      cancellationReason: { type: DataTypes.STRING(300), allowNull: true },
      publishedAt: { type: DataTypes.DATE, allowNull: true },
      reminderSentAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'events',
      indexes: [
        { fields: ['status'] },
        { fields: ['start_at'] },
        { fields: ['category_id'] },
        { fields: ['organizer_id'] },
      ],
    }
  );
