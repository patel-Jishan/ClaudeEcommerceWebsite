import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const schema = new Schema({ user: ref('User', { required: true, unique: true }), products: [ref('Product')] }, { timestamps: true });
export default mongoose.model('Wishlist', schema);
