import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  category: ref('Category', { required: true, index: true }),
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true },
  image: String,
  order: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true });
schema.index({ category: 1, slug: 1 }, { unique: true });
export default mongoose.model('Subcategory', schema);
