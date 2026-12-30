const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(100), allowNull: false },
  name: { type: DataTypes.STRING(100), allowNull: false },
  email: { type: DataTypes.STRING(150), allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'user'), allowNull: false, defaultValue: 'user' },
  // Single active session: only the token carrying this id is accepted.
  currentSessionId: { type: DataTypes.STRING(64), allowNull: true },
}, { tableName: 'users' });

const Category = sequelize.define('Category', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  parentId: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: 'categories',
  indexes: [{ unique: true, fields: ['name', 'parent_id'] }],
});

const Event = sequelize.define('Event', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  title: { type: DataTypes.STRING(200), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false },
  // Always stored in UTC.
  publishAt: { type: DataTypes.DATE, allowNull: false },
  // Time zone the creator used when scheduling (informational).
  createdTimezone: { type: DataTypes.STRING(64), allowNull: false, defaultValue: 'UTC' },
}, {
  tableName: 'events',
  paranoid: true, // soft delete -> deleted_at
  indexes: [{ fields: ['publish_at'] }, { fields: ['category_id'] }, { fields: ['user_id'] }],
});

const EventMedia = sequelize.define('EventMedia', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fileName: { type: DataTypes.STRING(255), allowNull: false },
  originalName: { type: DataTypes.STRING(255), allowNull: false },
  mimeType: { type: DataTypes.STRING(100), allowNull: false },
  size: { type: DataTypes.INTEGER, allowNull: false },
}, { tableName: 'event_media' });

Category.hasMany(Category, { as: 'children', foreignKey: 'parentId', onDelete: 'RESTRICT' });
Category.belongsTo(Category, { as: 'parent', foreignKey: 'parentId' });

User.hasMany(Event, { foreignKey: { name: 'userId', allowNull: false } });
Event.belongsTo(User, { as: 'author', foreignKey: 'userId' });

Category.hasMany(Event, { foreignKey: { name: 'categoryId', allowNull: false } });
Event.belongsTo(Category, { as: 'category', foreignKey: 'categoryId' });

Event.hasMany(EventMedia, { as: 'media', foreignKey: { name: 'eventId', allowNull: false }, onDelete: 'CASCADE' });
EventMedia.belongsTo(Event, { foreignKey: 'eventId' });

module.exports = { sequelize, User, Category, Event, EventMedia };
