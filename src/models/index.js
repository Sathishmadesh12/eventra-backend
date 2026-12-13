const sequelize = require('../config/database');

const User = require('./User')(sequelize);
const Department = require('./Department')(sequelize);
const Category = require('./Category')(sequelize);
const Venue = require('./Venue')(sequelize);
const Event = require('./Event')(sequelize);
const Registration = require('./Registration')(sequelize);
const Feedback = require('./Feedback')(sequelize);
const Announcement = require('./Announcement')(sequelize);
const Notification = require('./Notification')(sequelize);

// ---------- Associations ----------
Department.hasMany(User, { foreignKey: 'departmentId', as: 'users' });
User.belongsTo(Department, { foreignKey: 'departmentId', as: 'department' });

Category.hasMany(Event, { foreignKey: 'categoryId', as: 'events' });
Event.belongsTo(Category, { foreignKey: { name: 'categoryId', allowNull: false }, as: 'category' });

Venue.hasMany(Event, { foreignKey: 'venueId', as: 'events' });
Event.belongsTo(Venue, { foreignKey: { name: 'venueId', allowNull: false }, as: 'venue' });

Department.hasMany(Event, { foreignKey: 'departmentId', as: 'events' });
Event.belongsTo(Department, { foreignKey: 'departmentId', as: 'department' });

User.hasMany(Event, { foreignKey: 'organizerId', as: 'organizedEvents' });
Event.belongsTo(User, { foreignKey: { name: 'organizerId', allowNull: false }, as: 'organizer' });

Event.hasMany(Registration, { foreignKey: { name: 'eventId', allowNull: false }, as: 'registrations', onDelete: 'CASCADE' });
Registration.belongsTo(Event, { foreignKey: 'eventId', as: 'event' });
User.hasMany(Registration, { foreignKey: { name: 'userId', allowNull: false }, as: 'registrations', onDelete: 'CASCADE' });
Registration.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Event.hasMany(Feedback, { foreignKey: { name: 'eventId', allowNull: false }, as: 'feedback', onDelete: 'CASCADE' });
Feedback.belongsTo(Event, { foreignKey: 'eventId', as: 'event' });
User.hasMany(Feedback, { foreignKey: { name: 'userId', allowNull: false }, as: 'feedback', onDelete: 'CASCADE' });
Feedback.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Announcement, { foreignKey: 'createdById', as: 'announcements' });
Announcement.belongsTo(User, { foreignKey: { name: 'createdById', allowNull: false }, as: 'createdBy' });
Department.hasMany(Announcement, { foreignKey: 'departmentId' });
Announcement.belongsTo(Department, { foreignKey: 'departmentId', as: 'department' });

User.hasMany(Notification, { foreignKey: { name: 'userId', allowNull: false }, as: 'notifications', onDelete: 'CASCADE' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Event.hasMany(Notification, { foreignKey: 'eventId', onDelete: 'SET NULL' });
Notification.belongsTo(Event, { foreignKey: 'eventId', as: 'event' });
Announcement.hasMany(Notification, { foreignKey: 'announcementId', onDelete: 'SET NULL' });
Notification.belongsTo(Announcement, { foreignKey: 'announcementId', as: 'announcement' });

module.exports = {
  sequelize,
  User,
  Department,
  Category,
  Venue,
  Event,
  Registration,
  Feedback,
  Announcement,
  Notification,
};
