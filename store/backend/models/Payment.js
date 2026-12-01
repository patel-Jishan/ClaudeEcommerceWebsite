import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  order: ref('Order', { required: true, index: true }), user: ref('User'),
  provider: { type: String, default: 'razorpay' },
  providerOrderId: { type: String, index: true }, providerPaymentId: { type: String, index: true }, refundId: String,
  amount: { type: Number, required: true },
  status: { type: String, enum: ['created', 'paid', 'failed', 'refund_pending', 'refunded'], default: 'created' },
  error: String,
}, { timestamps: true });
export default mongoose.model('Payment', schema);
