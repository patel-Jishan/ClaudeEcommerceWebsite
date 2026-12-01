import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({
  title: { type: String, required: true }, subtitle: String, description: String,
  placement: { type: String, enum: ['hero', 'promo', 'collection', 'announcement'], default: 'hero' },
  desktopImage: String, mobileImage: String,
  ctaText: String, ctaUrl: String,
  campaign: ref('Campaign'),
  order: { type: Number, default: 0 },
  startsAt: Date, endsAt: Date,
  active: { type: Boolean, default: true },
}, { timestamps: true });
schema.index({ active: 1, placement: 1, order: 1 });
export default mongoose.model('Banner', schema);
