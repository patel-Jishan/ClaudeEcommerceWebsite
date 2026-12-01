import { AppError, paginate, escapeRegex, slugify } from '../utils/helpers.js';
import { toAll } from '../services/realtime.js';

// Shared list/create/update/delete for admin-managed content
export function crud(Model, { search = ['name'], sort = '-createdAt', populate, filters = [], prepare, beforeDelete } = {}) {
  const changed = () => toAll('catalog:changed');
  return {
    async list(req, res) {
      const f = {};
      const q = String(req.query.search || '').slice(0, 80);
      if (q) f.$or = search.map((k) => ({ [k]: new RegExp(escapeRegex(q), 'i') }));
      for (const k of filters) if (typeof req.query[k] === 'string' && req.query[k] !== '') f[k] = req.query[k];
      res.json(await paginate(Model, f, req.query, { sort, populate }));
    },
    async get(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new AppError(404, 'Not found');
      res.json(doc);
    },
    async create(req, res) {
      const data = prepare ? await prepare(req.body, null) : req.body;
      const doc = await Model.create(data);
      changed(); res.status(201).json(doc);
    },
    async update(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new AppError(404, 'Not found');
      const data = prepare ? await prepare(req.body, doc) : req.body;
      doc.set(data);
      await doc.save();
      changed(); res.json(doc);
    },
    async remove(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new AppError(404, 'Not found');
      if (beforeDelete) await beforeDelete(doc);
      await doc.deleteOne();
      changed(); res.json({ ok: true });
    },
  };
}
export const withSlug = (data) => ({ ...data, slug: slugify(data.name) });
