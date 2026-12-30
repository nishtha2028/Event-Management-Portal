const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Isolated DB + upload dir so tests never touch real data. Must be set before requiring the app.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'event-portal-'));
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = path.join(tmp, 'test.sqlite');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.LOGIN_MAX_ATTEMPTS = '1000';

const request = require('supertest');
const { io: ioClient } = require('socket.io-client');
const app = require('../src/app');
const socket = require('../src/socket');
const { sequelize } = require('../src/models');
const { seedIfEmpty } = require('../src/seed');

// 1x1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let server;
let baseUrl;

before(async () => {
  await sequelize.sync({ force: true });
  await seedIfEmpty();
  server = http.createServer(app);
  socket.init(server);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const login = async (username, password) => {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  return res;
};
const tokenFor = async (username, password) => (await login(username, password)).body.data.token;
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const postEvent = (token, fields, { photos = 1, tz = 'UTC' } = {}) => {
  let req = request(app).post('/api/events').set(auth(token)).set('X-Timezone', tz);
  Object.entries(fields).forEach(([k, v]) => { req = req.field(k, v); });
  for (let i = 0; i < photos; i += 1) req = req.attach('photos', PNG, { filename: `p${i}.png`, contentType: 'image/png' });
  return req;
};

test('login validates input and rejects bad credentials', async () => {
  assert.equal((await request(app).post('/api/auth/login').send({ username: 'a' })).status, 400);
  assert.equal((await login('admin', 'wrong-password')).status, 401);
  const ok = await login('admin', 'Admin@123');
  assert.equal(ok.status, 200);
  assert.ok(ok.body.data.token);
  assert.equal(ok.body.data.user.role, 'admin');
});

test('protected routes require a token', async () => {
  assert.equal((await request(app).get('/api/events')).status, 401);
});

test('single login at a time: second login invalidates the first token', async () => {
  const first = await tokenFor('alice', 'Alice@123');
  assert.equal((await request(app).get('/api/auth/me').set(auth(first))).status, 200);

  const second = await tokenFor('alice', 'Alice@123');
  const stale = await request(app).get('/api/auth/me').set(auth(first));
  assert.equal(stale.status, 401);
  assert.equal(stale.body.code, 'SESSION_INVALIDATED');
  assert.equal((await request(app).get('/api/auth/me').set(auth(second))).status, 200);
});

test('real time: old browser receives force-logout over the socket when the user logs in elsewhere', async () => {
  const first = await tokenFor('bob', 'Bob@1234');
  const client = ioClient(baseUrl, { auth: { token: first }, transports: ['websocket'] });
  await new Promise((resolve, reject) => {
    client.on('connect', resolve);
    client.on('connect_error', reject);
  });
  const kicked = new Promise((resolve) => client.on('force-logout', resolve));
  await tokenFor('bob', 'Bob@1234'); // "second browser"
  const payload = await Promise.race([kicked, new Promise((_, rej) => setTimeout(() => rej(new Error('no force-logout event')), 3000))]);
  assert.equal(payload.reason, 'SESSION_INVALIDATED');
  client.close();
});

test('categories are nested, validated, and admin-only to create', async () => {
  const admin = await tokenFor('admin', 'Admin@123');
  const user = await tokenFor('alice', 'Alice@123');

  const tree = await request(app).get('/api/categories').set(auth(user));
  assert.equal(tree.status, 200);
  const tech = tree.body.data.find((c) => c.name === 'Technology');
  assert.equal(tech.children[0].children.length, 2); // Technology > Web > Frontend/Backend

  assert.equal((await request(app).post('/api/categories').set(auth(user)).send({ name: 'Hack' })).status, 403);
  assert.equal((await request(app).post('/api/categories').set(auth(admin)).send({ name: 'x' })).status, 400);

  const parent = await request(app).post('/api/categories').set(auth(admin)).send({ name: 'Workshops' });
  assert.equal(parent.status, 201);
  const child = await request(app).post('/api/categories').set(auth(admin)).send({ name: 'Hands-on', parentId: parent.body.data.id });
  assert.equal(child.status, 201);
  assert.equal(child.body.data.parentId, parent.body.data.id);
  assert.equal((await request(app).post('/api/categories').set(auth(admin)).send({ name: 'workshops' })).status, 409);
  assert.equal((await request(app).post('/api/categories').set(auth(admin)).send({ name: 'Orphan', parentId: 9999 })).status, 400);
});

test('event creation validates input', async () => {
  const user = await tokenFor('alice', 'Alice@123');
  const base = { title: 'Valid title', description: 'A long enough description', categoryId: '1', publishAt: '2030-01-01T10:00' };

  assert.equal((await postEvent(user, { ...base, title: 'x' })).status, 400);
  assert.equal((await postEvent(user, { ...base, publishAt: 'not-a-date' })).status, 400);
  assert.equal((await postEvent(user, { ...base, categoryId: '9999' })).status, 400);
  assert.equal((await postEvent(user, { ...base, timezone: 'Mars/Phobos' })).status, 400);
  const noPhoto = await postEvent(user, base, { photos: 0 });
  assert.equal(noPhoto.status, 400);
  assert.equal(noPhoto.body.errors[0].field, 'photos');
  assert.equal((await postEvent(user, base, { photos: 6 })).status, 400);
  // Failed requests must not leave uploaded files behind.
  assert.deepEqual(fs.readdirSync(process.env.UPLOAD_DIR), []);
});

test('publish time + time zone handling; admin filters; deletes', async () => {
  const alice = await tokenFor('alice', 'Alice@123');
  const admin = await tokenFor('admin', 'Admin@123');
  const base = { title: 'Past event', description: 'Already published event', categoryId: '1' };

  // Published: 10:00 in Kolkata (UTC+05:30) in the past == 04:30Z.
  const past = await postEvent(alice, { ...base, publishAt: '2020-01-01T10:00' }, { photos: 2, tz: 'Asia/Kolkata' });
  assert.equal(past.status, 201);
  assert.equal(past.body.data.publishAt, '2020-01-01T04:30:00.000Z');
  assert.equal(past.body.data.media.length, 2);

  // Not yet published.
  const future = await postEvent(alice, { ...base, title: 'Future event', publishAt: '2099-06-01T09:00' }, { tz: 'America/New_York' });
  assert.equal(future.status, 201);
  assert.equal(future.body.data.status, 'not_published');
  assert.equal(future.body.data.publishAt, '2099-06-01T13:00:00.000Z'); // EDT = UTC-4

  // Public list hides the future event and renders in the caller's zone.
  const list = await request(app).get('/api/events').set(auth(alice)).set('X-Timezone', 'America/New_York');
  assert.equal(list.status, 200);
  const titles = list.body.data.map((e) => e.title);
  assert.ok(titles.includes('Past event'));
  assert.ok(!titles.includes('Future event'));
  const shown = list.body.data.find((e) => e.title === 'Past event');
  assert.equal(shown.publishAtLocal, '2019-12-31T23:30:00.000-05:00');
  assert.match(shown.publishAtDisplay, /31 Dec 2019, 11:30 PM/);

  assert.equal((await request(app).get('/api/events').set(auth(alice)).set('X-Timezone', 'Nope/Zone')).status, 400);

  // Admin filters + user info.
  assert.equal((await request(app).get('/api/admin/events').set(auth(alice))).status, 403);
  const pub = await request(app).get('/api/admin/events?status=published').set(auth(admin));
  assert.ok(pub.body.data.every((e) => e.status === 'published'));
  assert.equal(pub.body.data[0].author.username, 'alice');
  assert.ok(pub.body.data[0].media[0].url.startsWith('/uploads/'));
  const notPub = await request(app).get('/api/admin/events?status=not_published').set(auth(admin));
  assert.deepEqual(notPub.body.data.map((e) => e.title), ['Future event']);

  // Temporary delete -> hidden everywhere except the "deleted" filter, then restore.
  const temp = await request(app).delete(`/api/admin/events/${past.body.data.id}`).set(auth(admin));
  assert.equal(temp.body.data.deleted, 'temporary');
  const afterTemp = await request(app).get('/api/events').set(auth(alice));
  assert.ok(!afterTemp.body.data.some((e) => e.id === past.body.data.id));
  const trash = await request(app).get('/api/admin/events?status=deleted').set(auth(admin));
  assert.equal(trash.body.data[0].id, past.body.data.id);
  assert.equal((await request(app).post(`/api/admin/events/${past.body.data.id}/restore`).set(auth(admin))).status, 200);

  // Permanent delete removes DB rows and files from disk.
  const filesBefore = fs.readdirSync(process.env.UPLOAD_DIR).length;
  const perm = await request(app).delete(`/api/admin/events/${past.body.data.id}?type=permanent`).set(auth(admin));
  assert.equal(perm.body.data.deleted, 'permanent');
  assert.equal(fs.readdirSync(process.env.UPLOAD_DIR).length, filesBefore - 2);
  assert.equal((await request(app).delete(`/api/admin/events/${past.body.data.id}`).set(auth(admin))).status, 404);

  // Users may delete only their own events, and never permanently.
  const bob = await tokenFor('bob', 'Bob@1234');
  const fid = future.body.data.id;
  assert.equal((await request(app).delete(`/api/events/${fid}`).set(auth(bob))).status, 403);
  assert.equal((await request(app).delete(`/api/events/${fid}?permanent=true`).set(auth(alice))).status, 403);
  assert.equal((await request(app).delete(`/api/events/${fid}`).set(auth(alice))).status, 200);
});
