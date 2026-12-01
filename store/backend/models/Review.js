import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  product: ref('Product', { required: true, index: true }), user: ref('User', { required: true }),
  rating: { type: Number, required: true, min: 1, max: 5 }, title: String, comment: String,
  verifiedPurchase: { type: Boolean, default: false },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
}, { timestamps: true });
schema.index({ product: 1, user: 1 }, { unique: true });
export default mongoose.model('Review', schema);
