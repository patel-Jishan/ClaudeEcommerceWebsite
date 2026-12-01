import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const variant = new Schema({ size: { type: String, default: '' }, color: { type: String, default: '' }, sku: String, stock: { type: Number, min: 0, default: 0 } });
const schema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true },
  description: { type: String, required: true },
  category: ref('Category', { required: true, index: true }),
  subcategory: ref('Subcategory', { index: true }),
  brand: { type: String, trim: true, index: true },
  sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
  price: { type: Number, required: true, min: 1 },
  discountPrice: { type: Number, min: 1 },
  sellingPrice: { type: Number, required: true, index: true },
  discountPercent: { type: Number, default: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  lowStockThreshold: { type: Number, default: 5 },
  images: [String],
  variants: [variant],
  specifications: [{ _id: false, key: String, value: String }],
  featured: { type: Boolean, default: false },
  trending: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  rating: { type: Number, default: 0 }, reviewCount: { type: Number, default: 0 }, sold: { type: Number, default: 0 },
}, { timestamps: true });
schema.index({ name: 'text', brand: 'text', description: 'text' });
schema.pre('validate', function () {
  if (this.discountPrice && this.discountPrice > this.price) this.invalidate('discountPrice', 'Discounted price cannot exceed price');
  this.sellingPrice = this.discountPrice || this.price;
  this.discountPercent = Math.round(((this.price - this.sellingPrice) / this.price) * 100) || 0;
  if (this.variants?.length) this.stock = this.variants.reduce((a, v) => a + v.stock, 0);
});
export default mongoose.model('Product', schema);
