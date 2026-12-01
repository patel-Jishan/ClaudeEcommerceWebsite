// Runs the API against a throwaway local MongoDB, seeded for a demonstration. No Atlas account needed.
// Everything is erased when this process stops.
import crypto from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

if (process.env.NODE_ENV === 'production') throw new Error('The demo server is not for production');
console.log('Starting a temporary database (the first run downloads MongoDB and can take a few minutes)...');
const db = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
// Set before the app reads its configuration, so a .env file can never point the demo at a real database
process.env.MONGODB_URI = db.getUri('vyra_demo');

const { connectDb } = await import('../config/db.js');
const { seed } = await import('../utils/seed.js');
const mongoose = (await import('mongoose')).default;
await connectDb();
const admin = await seed({ adminEmail: 'admin@example.com', adminPassword: `${crypto.randomBytes(6).toString('base64url')}7a`, sampleSales: true });
await mongoose.disconnect();
await import('../server.js');
console.log(`\nDemo admin sign-in: ${admin.email} / ${admin.password}\nStore: http://localhost:5173   Admin: http://localhost:5173/admin  (start the frontend with: npm run dev)\n`);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await db.stop(); process.exit(0); });
