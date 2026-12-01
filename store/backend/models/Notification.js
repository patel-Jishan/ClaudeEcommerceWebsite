import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  audience: { type: String, enum: ['admin', 'user'], required: true },
  user: ref('User'),
  type: String, title: { type: String, required: true }, message: String, link: String,
  channel: { type: String, enum: ['inapp', 'email', 'whatsapp'], default: 'inapp' },
  delivery: { type: String, enum: ['sent', 'skipped', 'failed'], default: 'sent' },
  read: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ audience: 1, createdAt: -1 });
export default mongoose.model('Notification', schema);
