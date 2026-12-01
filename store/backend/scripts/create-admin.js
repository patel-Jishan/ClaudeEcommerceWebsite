// Creates a super admin on a real database without touching any other data
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { Admin } from '../models/index.js';
import { auth } from '../validators/schemas.js';

const email = auth.forgot.safeParse({ email: process.env.ADMIN_EMAIL });
const password = auth.reset.shape.password.safeParse(process.env.ADMIN_PASSWORD);
if (!email.success || !password.success) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters, with a letter and a number) in .env first.');
  process.exit(1);
}
await connectDb();
await Admin.init();
if (await Admin.exists({ email: email.data.email })) console.log(`An admin with ${email.data.email} already exists. Nothing changed.`);
else {
  await Admin.create({ name: 'Store Owner', email: email.data.email, password: await bcrypt.hash(password.data, 12), role: 'superadmin' });
  console.log(`Super admin ${email.data.email} created.`);
}
await mongoose.disconnect();
