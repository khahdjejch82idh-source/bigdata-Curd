// ============================================================
//  routes/books.js — كل عمليات الـ CRUD على الكتب
//  GET    /api/books      → عرض كل الكتب (وفيه بحث ?q=)
//  GET    /api/books/:id  → كتاب واحد
//  POST   /api/books      → إضافة كتاب جديد
//  PATCH  /api/books/:id  → تعديل كتاب
//  DELETE /api/books/:id  → مسح كتاب
// ============================================================

const express = require('express');
const { ObjectId } = require('mongodb');
const { getBooksCollection } = require('../db');

const router = express.Router();

// الـ ObjectId لازم يكون 24 حرف hex — أي حاجة تانية معناها ID غلط
const ID_PATTERN = /^[0-9a-fA-F]{24}$/;

// قواعد الحقول: النوع، هل مطلوب، والحد الأدنى/الأعلى
const FIELDS = {
  title: { label: 'العنوان', type: 'string', required: true, maxLength: 300 },
  author: { label: 'المؤلف', type: 'string', required: true, maxLength: 200 },
  publisher: { label: 'الناشر', type: 'string', maxLength: 200 },
  category: { label: 'التصنيف', type: 'string', maxLength: 100 },
  year: { label: 'سنة النشر', type: 'int', min: 1000, max: 2100 },
  pages: { label: 'عدد الصفحات', type: 'int', min: 1, max: 20000 },
};

// بنلف أي دالة async في try/catch أوتوماتيك عشان أي إيرور يوصل لمعالج الإيرورز
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// نهرب أي رموز خاصة قبل ما نستخدم النص في بحث regex
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// فحص البيانات اللي جاية من الفورم
// partial = true معناها تعديل (مش لازم كل الحقول موجودة)
function validateBody(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { data, errors: ['البيانات اللي جاية لازم تكون JSON object'] };
  }

  for (const [field, rule] of Object.entries(FIELDS)) {
    const provided = Object.prototype.hasOwnProperty.call(body, field);

    if (!provided) {
      if (!partial && rule.required) errors.push(`${rule.label} مطلوب`);
      continue;
    }

    const raw = body[field];

    if (rule.type === 'string') {
      if (raw === null || raw === undefined) {
        if (!rule.required) continue;
        errors.push(`${rule.label} مطلوب`);
        continue;
      }
      if (typeof raw !== 'string') {
        errors.push(`${rule.label} لازم يكون نص`);
        continue;
      }
      const value = raw.trim();
      if (rule.required && !value) {
        errors.push(`${rule.label} مطلوب`);
        continue;
      }
      if (rule.maxLength && value.length > rule.maxLength) {
        errors.push(`${rule.label} طويل أوي (أقصى ${rule.maxLength} حرف)`);
        continue;
      }
      data[field] = value;
      continue;
    }

    // الحقول الرقمية (سنة النشر / عدد الصفحات)
    if (raw === '' || raw === null) {
      if (rule.required) {
        errors.push(`${rule.label} مطلوب`);
      }
      continue;
    }
    const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      errors.push(`${rule.label} لازم يكون رقم صحيح`);
      continue;
    }
    if (rule.min !== undefined && num < rule.min) {
      errors.push(`${rule.label} لازم يكون ${rule.min} أو أكبر`);
      continue;
    }
    if (rule.max !== undefined && num > rule.max) {
      errors.push(`${rule.label} لازم يكون ${rule.max} أو أقل`);
      continue;
    }
    data[field] = num;
  }

  return { data, errors };
}

// ------------------------------------------------------------------
// 1) عرض كل الكتب   GET /api/books
//    ?q= للبحث في العنوان/المؤلف/الناشر/التصنيف   ?limit= عدد النتائج
// ------------------------------------------------------------------
router.get(
  '/',
  wrap(async (req, res) => {
    const filter = {};
    const q = String(req.query.q || '').trim();

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: rx }, { author: rx }, { publisher: rx }, { category: rx }];
    }

    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500)
      : 200;

    const books = await getBooksCollection()
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();

    res.json({ count: books.length, books });
  })
);

// ------------------------------------------------------------------
// 2) كتاب واحد   GET /api/books/:id
// ------------------------------------------------------------------
router.get(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'ID غير صالح — لازم يكون 24 حرف hex' });
    }

    const book = await getBooksCollection().findOne({ _id: new ObjectId(id) });

    if (!book) {
      return res.status(404).json({ error: 'الكتاب مش موجود' });
    }

    res.json(book);
  })
);

// ------------------------------------------------------------------
// 3) إضافة كتاب   POST /api/books
// ------------------------------------------------------------------
router.post(
  '/',
  wrap(async (req, res) => {
    const { data, errors } = validateBody(req.body);

    if (errors.length) {
      return res.status(400).json({ error: 'بيانات ناقصة أو غلط', details: errors });
    }

    const now = new Date();
    const doc = { ...data, createdAt: now, updatedAt: now };

    const result = await getBooksCollection().insertOne(doc);
    const created = await getBooksCollection().findOne({ _id: result.insertedId });

    res.status(201).json(created);
  })
);

// ------------------------------------------------------------------
// 4) تعديل كتاب   PATCH /api/books/:id
// ------------------------------------------------------------------
router.patch(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'ID غير صالح — لازم يكون 24 حرف hex' });
    }

    const { data, errors } = validateBody(req.body, { partial: true });

    if (errors.length) {
      return res.status(400).json({ error: 'بيانات غلط', details: errors });
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'مفيش أي حقل صالح للتعديل' });
    }

    const updated = await getBooksCollection().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { ...data, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ error: 'الكتاب مش موجود' });
    }

    res.json(updated);
  })
);

// ------------------------------------------------------------------
// 5) مسح كتاب   DELETE /api/books/:id
// ------------------------------------------------------------------
router.delete(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'ID غير صالح — لازم يكون 24 حرف hex' });
    }

    const deleted = await getBooksCollection().findOneAndDelete({ _id: new ObjectId(id) });

    if (!deleted) {
      return res.status(404).json({ error: 'الكتاب مش موجود' });
    }

    res.json({ deleted: true, book: deleted });
  })
);

module.exports = router;
