const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  const User = sequelize.define(
    'User',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false },
      email: {
        type: DataTypes.STRING(160),
        allowNull: false,
        unique: true,
        set(value) {
          this.setDataValue('email', String(value).trim().toLowerCase());
        },
      },
      password: { type: DataTypes.STRING, allowNull: false },
      role: {
        type: DataTypes.ENUM('admin', 'organizer', 'student'),
        allowNull: false,
        defaultValue: 'student',
      },
      rollNumber: { type: DataTypes.STRING(40), allowNull: true },
      phone: { type: DataTypes.STRING(20), allowNull: true },
      year: { type: DataTypes.SMALLINT, allowNull: true },
      avatarUrl: { type: DataTypes.STRING, allowNull: true },
      bio: { type: DataTypes.STRING(300), allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      emailNotifications: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true },
      resetPasswordToken: { type: DataTypes.STRING, allowNull: true },
      resetPasswordExpires: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'users',
      indexes: [{ fields: ['role'] }, { fields: ['department_id'] }],
      defaultScope: {
        attributes: { exclude: ['password', 'resetPasswordToken', 'resetPasswordExpires'] },
      },
      scopes: {
        withSecrets: { attributes: { include: ['password', 'resetPasswordToken', 'resetPasswordExpires'] } },
      },
      hooks: {
        beforeSave: async (user) => {
          if (user.changed('password')) {
            user.password = await bcrypt.hash(user.password, 10);
          }
        },
      },
    }
  );

  User.prototype.comparePassword = function comparePassword(plain) {
    return bcrypt.compare(plain, this.password);
  };

  User.prototype.toJSON = function toJSON() {
    const values = { ...this.get() };
    delete values.password;
    delete values.resetPasswordToken;
    delete values.resetPasswordExpires;
    return values;
  };

  return User;
};
