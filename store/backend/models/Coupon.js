import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, enum: ['percentage', 'fixed'], required: true },
  value: { type: Number, required: true, min: 1 },
  minOrder: { type: Number, default: 0 }, maxDiscount: { type: Number, default: 0 },
  startsAt: Date, expiresAt: Date,
  usageLimit: { type: Number, default: 0 }, perCustomerLimit: { type: Number, default: 1 },
  usedCount: { type: Number, default: 0 },
  categories: [ref('Category')], products: [ref('Product')],
  active: { type: Boolean, default: true },
}, { timestamps: true });
export default mongoose.model('Coupon', schema);
