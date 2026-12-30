const bcrypt = require('bcryptjs');
const { sequelize, User, Category } = require('./models');

const USERS = [
  { username: 'admin', password: 'Admin@123', name: 'Portal Admin', email: 'admin@example.com', role: 'admin' },
  { username: 'alice', password: 'Alice@123', name: 'Alice Johnson', email: 'alice@example.com', role: 'user' },
  { username: 'bob', password: 'Bob@1234', name: 'Bob Smith', email: 'bob@example.com', role: 'user' },
];

const CATEGORIES = [
  { name: 'Music', children: [{ name: 'Rock' }, { name: 'Classical' }] },
  { name: 'Technology', children: [{ name: 'Web', children: [{ name: 'Frontend' }, { name: 'Backend' }] }] },
  { name: 'Sports' },
];

const insertCategories = async (nodes, parentId = null) => {
  for (const node of nodes) {
     
    const row = await Category.create({ name: node.name, parentId });
     
    if (node.children) await insertCategories(node.children, row.id);
  }
};

/** Inserts demo users/categories only when the database is empty. */
const seedIfEmpty = async () => {
  if ((await User.count()) === 0) {
    await User.bulkCreate(
      USERS.map(({ password, ...u }) => ({ ...u, passwordHash: bcrypt.hashSync(password, 10) })),
    );
  }
  if ((await Category.count()) === 0) await insertCategories(CATEGORIES);
};

module.exports = { seedIfEmpty };

if (require.main === module) {
  sequelize
    .sync()
    .then(seedIfEmpty)
    .then(() => {
      console.log('Database ready (seeded if it was empty).');  
      return sequelize.close();
    })
    .catch((err) => {
      console.error(err);  
      process.exit(1);
    });
}
