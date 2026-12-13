const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Registration',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      ticketCode: { type: DataTypes.STRING(20), allowNull: false, unique: true },
      status: {
        type: DataTypes.ENUM('confirmed', 'waitlisted', 'cancelled', 'attended'),
        allowNull: false,
        defaultValue: 'confirmed',
      },
      checkedInAt: { type: DataTypes.DATE, allowNull: true },
      cancelledAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'registrations',
      indexes: [
        { unique: true, fields: ['event_id', 'user_id'] },
        { fields: ['status'] },
      ],
    }
  );
