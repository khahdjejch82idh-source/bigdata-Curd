// ============================================================
//  routes/books.js - all CRUD operations on books
//  GET    /api/books      -> list every book (supports ?q= search)
//  GET    /api/books/:id  -> a single book
//  POST   /api/books      -> create a book
//  PATCH  /api/books/:id  -> update a book
//  DELETE /api/books/:id  -> delete a book
// ============================================================

const express = require('express');
const { ObjectId } = require('mongodb');
const { getBooksCollection } = require('../db');

const router = express.Router();

// An ObjectId must be 24 hex characters - anything else means a bad ID
const ID_PATTERN = /^[0-9a-fA-F]{24}$/;

// Field rules: type, required flag, min/max values
const FIELDS = {
  title: { label: 'Title', type: 'string', required: true, maxLength: 300 },
  author: { label: 'Author', type: 'string', required: true, maxLength: 200 },
  publisher: { label: 'Publisher', type: 'string', maxLength: 200 },
  category: { label: 'Category', type: 'string', maxLength: 100 },
  year: { label: 'Year', type: 'int', min: 1000, max: 2100 },
  pages: { label: 'Pages', type: 'int', min: 1, max: 20000 },
};

// Wrap async handlers so any error reaches the central error handler
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Escape regex special characters before using user text in a search
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Validate the data coming from the form.
// partial = true means an update, where not every field has to be present.
function validateBody(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { data, errors: ['Request body must be a JSON object'] };
  }

  for (const [field, rule] of Object.entries(FIELDS)) {
    const provided = Object.prototype.hasOwnProperty.call(body, field);

    if (!provided) {
      if (!partial && rule.required) errors.push(`${rule.label} is required`);
      continue;
    }

    const raw = body[field];

    if (rule.type === 'string') {
      if (raw === null || raw === undefined) {
        if (!rule.required) continue;
        errors.push(`${rule.label} is required`);
        continue;
      }
      if (typeof raw !== 'string') {
        errors.push(`${rule.label} must be text`);
        continue;
      }
      const value = raw.trim();
      if (rule.required && !value) {
        errors.push(`${rule.label} is required`);
        continue;
      }
      if (rule.maxLength && value.length > rule.maxLength) {
        errors.push(`${rule.label} is too long (max ${rule.maxLength} characters)`);
        continue;
      }
      data[field] = value;
      continue;
    }

    // Numeric fields (year / pages)
    if (raw === '' || raw === null) {
      if (rule.required) {
        errors.push(`${rule.label} is required`);
      }
      continue;
    }
    const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      errors.push(`${rule.label} must be a whole number`);
      continue;
    }
    if (rule.min !== undefined && num < rule.min) {
      errors.push(`${rule.label} must be ${rule.min} or greater`);
      continue;
    }
    if (rule.max !== undefined && num > rule.max) {
      errors.push(`${rule.label} must be ${rule.max} or less`);
      continue;
    }
    data[field] = num;
  }

  return { data, errors };
}

// ------------------------------------------------------------------
// 1) List books   GET /api/books
//    ?q= searches title/author/publisher/category   ?limit= max rows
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
// 2) Single book   GET /api/books/:id
// ------------------------------------------------------------------
router.get(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'Invalid ID - it must be 24 hex characters' });
    }

    const book = await getBooksCollection().findOne({ _id: new ObjectId(id) });

    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }

    res.json(book);
  })
);

// ------------------------------------------------------------------
// 3) Create a book   POST /api/books
// ------------------------------------------------------------------
router.post(
  '/',
  wrap(async (req, res) => {
    const { data, errors } = validateBody(req.body);

    if (errors.length) {
      return res.status(400).json({ error: 'Missing or invalid fields', details: errors });
    }

    const now = new Date();
    const doc = { ...data, createdAt: now, updatedAt: now };

    const result = await getBooksCollection().insertOne(doc);
    const created = await getBooksCollection().findOne({ _id: result.insertedId });

    res.status(201).json(created);
  })
);

// ------------------------------------------------------------------
// 4) Update a book   PATCH /api/books/:id
// ------------------------------------------------------------------
router.patch(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'Invalid ID - it must be 24 hex characters' });
    }

    const { data, errors } = validateBody(req.body, { partial: true });

    if (errors.length) {
      return res.status(400).json({ error: 'Invalid fields', details: errors });
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'No valid field to update' });
    }

    const updated = await getBooksCollection().findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { ...data, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Book not found' });
    }

    res.json(updated);
  })
);

// ------------------------------------------------------------------
// 5) Delete a book   DELETE /api/books/:id
// ------------------------------------------------------------------
router.delete(
  '/:id',
  wrap(async (req, res) => {
    const { id } = req.params;

    if (!ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'Invalid ID - it must be 24 hex characters' });
    }

    const deleted = await getBooksCollection().findOneAndDelete({ _id: new ObjectId(id) });

    if (!deleted) {
      return res.status(404).json({ error: 'Book not found' });
    }

    res.json({ deleted: true, book: deleted });
  })
);

module.exports = router;
