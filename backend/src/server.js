const http = require('http');
const config = require('./config');
const app = require('./app');
const socket = require('./socket');
const { sequelize } = require('./models');
const { seedIfEmpty } = require('./seed');

const start = async () => {
  await sequelize.authenticate();
  await sequelize.sync(); // creates tables on first run
  await seedIfEmpty();

  const server = http.createServer(app);
  socket.init(server);
  server.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port} (db: ${config.db.dialect})`);  
  });

  const shutdown = () => server.close(() => sequelize.close().then(() => process.exit(0)));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start().catch((err) => {
  console.error('Failed to start server:', err);  
  process.exit(1);
});
