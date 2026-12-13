const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Category',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      color: { type: DataTypes.STRING(9), allowNull: false, defaultValue: '#2547D0' },
      description: { type: DataTypes.STRING(255), allowNull: true },
    },
    { tableName: 'categories' }
  );
