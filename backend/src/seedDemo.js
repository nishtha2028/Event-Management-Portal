/**
 * Optional demo data: `npm run seed:demo`
 * Creates three sample events (two published, one scheduled for the future) with generated
 * placeholder photos so the UI has something to show. Safe to re-run: does nothing if events exist.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const config = require('./config');
const { sequelize, User, Category, Event, EventMedia } = require('./models');
const { seedIfEmpty } = require('./seed');

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

/** Solid-colour PNG (no external image library needed). */
const solidPng = (w, h, [r, g, b]) => {
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(2, 9); // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const HOUR = 3600 * 1000;
const SAMPLES = [
  { title: 'Indie Rock Night', description: 'An evening of live indie rock bands from around the city.', category: 'Rock', owner: 'alice', offsetH: -48, colors: [[99, 102, 241], [236, 72, 153]] },
  { title: 'Frontend Meetup: React in 2026', description: 'Talks and lightning demos on modern React, tooling and performance.', category: 'Frontend', owner: 'bob', offsetH: -1, colors: [[14, 165, 233]] },
  { title: 'City Marathon (opens soon)', description: 'Registration details for the annual city marathon. Visible once published.', category: 'Sports', owner: 'alice', offsetH: 72, colors: [[34, 197, 94]] },
];

const run = async () => {
  await sequelize.sync();
  await seedIfEmpty();
  if ((await Event.count({ paranoid: false })) > 0) return console.log('Events already exist; nothing to do.');  

  fs.mkdirSync(config.upload.dir, { recursive: true });
  for (const s of SAMPLES) {
    const [owner, category] = await Promise.all([User.findOne({ where: { username: s.owner } }), Category.findOne({ where: { name: s.category } })]);
    const event = await Event.create({
      title: s.title,
      description: s.description,
      categoryId: category.id,
      userId: owner.id,
      publishAt: new Date(Date.now() + s.offsetH * HOUR),
      createdTimezone: 'UTC',
    });
    for (const [i, color] of s.colors.entries()) {
      const fileName = `${crypto.randomUUID()}.png`;
      const data = solidPng(640, 360, color);
      fs.writeFileSync(path.join(config.upload.dir, fileName), data);
      await EventMedia.create({ eventId: event.id, fileName, originalName: `${s.category.toLowerCase()}-${i + 1}.png`, mimeType: 'image/png', size: data.length });
    }
  }
  return console.log(`Created ${SAMPLES.length} demo events.`);  
};

run()
  .catch((err) => {
    console.error(err);  
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
