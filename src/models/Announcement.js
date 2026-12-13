const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Announcement',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      title: { type: DataTypes.STRING(160), allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      audience: {
        type: DataTypes.ENUM('all', 'students', 'organizers', 'department'),
        allowNull: false,
        defaultValue: 'all',
      },
      priority: {
        type: DataTypes.ENUM('normal', 'important', 'urgent'),
        allowNull: false,
        defaultValue: 'normal',
      },
      sendEmail: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      recipientsCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    { tableName: 'announcements' }
  );
