const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Venue',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      building: { type: DataTypes.STRING(120), allowNull: true },
      capacity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
      imageUrl: { type: DataTypes.STRING, allowNull: true },
      facilities: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    { tableName: 'venues' }
  );
