const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Department',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      code: { type: DataTypes.STRING(12), allowNull: false, unique: true },
      hodName: { type: DataTypes.STRING(120), allowNull: true },
    },
    { tableName: 'departments' }
  );
