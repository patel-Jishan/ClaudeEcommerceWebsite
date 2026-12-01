import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  product: ref('Product', { required: true, index: true }), variantId: Schema.Types.ObjectId, sku: String,
  change: { type: Number, required: true }, stockAfter: Number,
  reason: { type: String, required: true }, order: ref('Order'), admin: ref('Admin'),
}, { timestamps: true });
export default mongoose.model('InventoryHistory', schema);
