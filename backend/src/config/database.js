const { Sequelize } = require('sequelize');
const config = require('./index');

const { db } = config;

const options = {
  dialect: db.dialect,
  logging: false,
  define: { underscored: true },
};

if (db.dialect === 'sqlite') {
  options.storage = db.storage;
} else {
  options.host = db.host;
  if (db.port) options.port = db.port;
  // Store/read all DATETIME values as UTC; conversion to user time zone happens in the API layer.
  options.timezone = '+00:00';
}

const sequelize =
  db.dialect === 'sqlite'
    ? new Sequelize(options)
    : new Sequelize(db.name, db.user, db.password, options);

module.exports = sequelize;
