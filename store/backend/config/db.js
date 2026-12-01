import mongoose from 'mongoose';
import { env } from './env.js';
mongoose.set('strictQuery', true);
export const connectDb = (uri = env.mongoUri) => mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
