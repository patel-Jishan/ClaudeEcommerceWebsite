import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  user: ref('User', { required: true, unique: true }),
  items: [{ product: ref('Product', { required: true }), variantId: Schema.Types.ObjectId, qty: { type: Number, min: 1, max: 10, required: true } }],
  couponCode: String,
}, { timestamps: true });
export default mongoose.model('Cart', schema);
