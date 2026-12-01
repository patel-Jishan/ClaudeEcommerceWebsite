import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  key: { type: String, default: 'main', unique: true },
  storeName: { type: String, default: 'VYRA' },
  supportEmail: { type: String, default: '' }, supportPhone: { type: String, default: '' }, address: { type: String, default: '' },
  codEnabled: { type: Boolean, default: true },
  shippingFee: { type: Number, default: 99, min: 0 },
  freeShippingAbove: { type: Number, default: 1499, min: 0 },
}, { timestamps: true });
export default mongoose.model('StoreSettings', schema);
