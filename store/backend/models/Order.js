import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refund Initiated', 'Refunded'];
const schema = new Schema({
  number: { type: String, required: true, unique: true },
  user: ref('User', { required: true, index: true }),
  items: [{ _id: false, product: ref('Product'), variantId: Schema.Types.ObjectId, name: String, sku: String, image: String, size: String, color: String, category: ref('Category'), price: Number, qty: Number }],
  address: { name: String, phone: String, line1: String, line2: String, city: String, state: String, pincode: String },
  amounts: { mrp: Number, subtotal: Number, productDiscount: Number, couponDiscount: Number, shipping: Number, total: Number },
  couponCode: String,
  paymentMethod: { type: String, enum: ['razorpay', 'cod'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refund_pending', 'refunded'], default: 'pending' },
  status: { type: String, enum: ORDER_STATUSES, default: 'Pending', index: true },
  history: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
  stockHeld: { type: Boolean, default: true },
  expiresAt: Date,
  shipment: { orderId: String, shipmentId: String, awb: String, courier: String, labelUrl: String, trackingStatus: String },
}, { timestamps: true });
schema.index({ createdAt: -1 });
export default mongoose.model('Order', schema);
