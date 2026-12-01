import mongoose from 'mongoose';
export default mongoose.model('Newsletter', new mongoose.Schema({ email: { type: String, unique: true, lowercase: true, required: true } }, { timestamps: true }));
