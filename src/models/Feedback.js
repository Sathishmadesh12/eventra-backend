const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Feedback',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      rating: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 5 } },
      comment: { type: DataTypes.STRING(1000), allowNull: true },
    },
    {
      tableName: 'feedback',
      indexes: [{ unique: true, fields: ['event_id', 'user_id'] }],
    }
  );
