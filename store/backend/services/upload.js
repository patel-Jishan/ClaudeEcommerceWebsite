import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';
export const cloudinaryConfigured = () => Object.values(env.cloudinary).every(Boolean);
if (cloudinaryConfigured()) cloudinary.config({ ...env.cloudinary, secure: true });
export const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) => cb(/^image\/(jpeg|png|webp|avif)$/.test(f.mimetype) ? null : new AppError(400, 'Upload a JPG, PNG, WebP or AVIF image'), true) });
export function uploadImage(buffer) {
  if (!cloudinaryConfigured()) throw new AppError(503, 'Image upload needs Cloudinary keys on the server. You can paste an image URL instead.');
  return new Promise((resolve, reject) => cloudinary.uploader.upload_stream({ folder: 'vyra', resource_type: 'image', transformation: [{ width: 1800, crop: 'limit', quality: 'auto' }] },
    (err, r) => (err ? reject(new AppError(502, `Cloudinary: ${err.message}`)) : resolve(r.secure_url))).end(buffer));
}
