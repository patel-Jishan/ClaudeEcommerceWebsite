import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { User, Admin, Address } from '../models/index.js';
import { startSession, endSession, permissionsFor } from '../middleware/auth.js';
import { AppError, escapeHtml as h } from '../utils/helpers.js';
import { sendEmail, layout, emailConfigured } from '../services/email.js';
import { notifyAdmins } from '../services/notify.js';
import { env } from '../config/env.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const publicUser = (u) => ({ _id: u._id, name: u.name, email: u.email, phone: u.phone, whatsappOptIn: u.whatsappOptIn, marketingOptIn: u.marketingOptIn, createdAt: u.createdAt });
const publicAdmin = (a) => ({ _id: a._id, name: a.name, email: a.email, role: a.role, permissions: permissionsFor(a.role) });
const mail = (u, subject, body, cta) => sendEmail({ to: u.email, name: u.name, subject, html: layout(subject, body, cta) }).catch((e) => console.error(e.message));

export async function register(req, res) {
  if (await User.exists({ email: req.body.email })) throw new AppError(409, 'An account with this email already exists');
  const user = await User.create({ ...req.body, password: await bcrypt.hash(req.body.password, 12) });
  startSession(res, 'user', user);
  mail(user, 'Your account is ready', `<p>Hi ${h(user.name)}, your registration is complete.</p>`);
  mail(user, 'Welcome', `<p>Welcome, ${h(user.name)}. New arrivals and offers are waiting.</p>`, { label: 'Start shopping', url: env.clientUrl });
  notifyAdmins('customer', 'New customer', user.name, '/admin/customers').catch(console.error);
  res.status(201).json({ user: publicUser(user) });
}
async function checkLogin(Model, { email, password }) {
  const account = await Model.findOne({ email }).select('+password');
  const ok = await bcrypt.compare(password, account?.password || '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZqzjUqHk2y0Y0Y0Y0Y0Y0Y0Y0Y0Y0Y');
  if (!account || !ok) throw new AppError(401, 'Email or password is incorrect');
  if (!account.active) throw new AppError(403, 'This account has been deactivated');
  return account;
}
export async function login(req, res) { const u = await checkLogin(User, req.body); startSession(res, 'user', u); res.json({ user: publicUser(u) }); }
export async function logout(_req, res) { endSession(res, 'user'); res.json({ ok: true }); }
export const me = (req, res) => res.json({ user: publicUser(req.user) });
export async function forgot(req, res) {
  const user = await User.findOne({ email: req.body.email, active: true });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetTokenHash: sha(token), resetExpires: new Date(Date.now() + 30 * 60e3) });
    const url = `${env.clientUrl}/reset-password?token=${token}`;
    if (emailConfigured()) mail(user, 'Reset your password', '<p>This link works once and expires in 30 minutes.</p>', { label: 'Reset password', url });
    else if (!env.prod) console.log(`[dev only] Password reset link for ${user.email}: ${url}`);
  }
  // Same answer either way, so the form cannot be used to discover accounts
  res.json({ message: emailConfigured() ? 'If that email has an account, a reset link is on its way.' : 'Email delivery is not set up on this server, so no email was sent. Contact support.' });
}
export async function reset(req, res) {
  const user = await User.findOneAndUpdate({ resetTokenHash: sha(req.body.token), resetExpires: { $gt: new Date() } },
    { password: await bcrypt.hash(req.body.password, 12), $unset: { resetTokenHash: 1, resetExpires: 1 }, $inc: { tokenVersion: 1 } });
  if (!user) throw new AppError(400, 'This reset link is invalid or has expired');
  res.json({ message: 'Password updated. Sign in with your new password.' });
}
export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.currentPassword, user.password))) throw new AppError(400, 'Current password is incorrect');
  user.password = await bcrypt.hash(req.body.password, 12);
  user.tokenVersion += 1;
  await user.save();
  startSession(res, 'user', user);
  res.json({ message: 'Password changed. Other devices have been signed out.' });
}
export async function updateProfile(req, res) {
  res.json({ user: publicUser(await User.findByIdAndUpdate(req.user._id, req.body, { returnDocument: 'after', runValidators: true })) });
}
export const listAddresses = async (req, res) => res.json(await Address.find({ user: req.user._id }).sort('-isDefault -createdAt'));
export async function saveAddress(req, res) {
  const own = { user: req.user._id };
  if (req.params.id && !(await Address.exists({ ...own, _id: req.params.id }))) throw new AppError(404, 'Address not found');
  if (!req.params.id && (await Address.countDocuments(own)) >= 10) throw new AppError(400, 'You can save up to 10 addresses');
  if (req.body.isDefault) await Address.updateMany(own, { isDefault: false });
  const a = req.params.id ? await Address.findOneAndUpdate({ ...own, _id: req.params.id }, req.body, { returnDocument: 'after' }) : await Address.create({ ...req.body, ...own });
  res.status(req.params.id ? 200 : 201).json(a);
}
export async function deleteAddress(req, res) { await Address.deleteOne({ _id: req.params.id, user: req.user._id }); res.json({ ok: true }); }

export async function adminLogin(req, res) { const a = await checkLogin(Admin, req.body); startSession(res, 'admin', a); res.json({ admin: publicAdmin(a) }); }
export async function adminLogout(_req, res) { endSession(res, 'admin'); res.json({ ok: true }); }
export const adminMe = (req, res) => res.json({ admin: publicAdmin(req.admin) });
