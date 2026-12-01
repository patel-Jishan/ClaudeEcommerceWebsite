import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  name: { type: String, required: true },
  type: { type: String, required: true },
  tagline: String,
  products: [ref('Product')],
  startsAt: Date, endsAt: Date,
  active: { type: Boolean, default: true },
}, { timestamps: true });
export default mongoose.model('Campaign', schema);
