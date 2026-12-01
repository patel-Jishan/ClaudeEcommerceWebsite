import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  user: ref('User', { required: true, index: true }),
  name: { type: String, required: true }, phone: { type: String, required: true },
  line1: { type: String, required: true }, line2: String,
  city: { type: String, required: true }, state: { type: String, required: true },
  pincode: { type: String, required: true, match: /^[1-9]\d{5}$/ },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true });
export default mongoose.model('Address', schema);
