// ============================================================
//  server.js — نقطة تشغيل المشروع
//  بيعمل إيه؟
//   1. يقرا الإعدادات من ملف .env
//   2. يوصّل بـ MongoDB
//   3. يشغّل Express ويقدّم البيدج من فولدر public
//   4. يفتح راوتس الـ API تحت /api/books
//  التشغيل:  npm start   وبعدين افتح http://localhost:3000
// ============================================================

require('dotenv').config();

const path = require('path');
const express = require('express');

const { connectToDatabase, getDb, closeDatabase } = require('./db');
const booksRouter = require('./routes/books');

function createApp() {
  const app = express();

  // 1) نفهم جسم الطلبات اللي جاية JSON
  app.use(express.json());

  // 2) البيدج والملفات الثابتة من فولدر public
  app.use(express.static(path.join(__dirname, 'public')));

  // 3) فحص سريع: السيرفر والداتابيز شغالين؟
  app.get('/api/health', async (req, res, next) => {
    try {
      await getDb().command({ ping: 1 });
      res.json({ ok: true, database: getDb().databaseName });
    } catch (err) {
      next(err);
    }
  });

  // 4) راوتس الكتب (CRUD)
  app.use('/api/books', booksRouter);

  // 5) أي راوت API مش موجود → 404
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'الراوت مش موجود', path: req.originalUrl });
  });

  // 6) أي لينك تاني يفتح البيدج
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // 7) معالج الإيرورز المركزي — أي إيرور في أي راوت بيوصل هنا
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // لو جسم الطلب JSON مكسور
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'جسم الطلب مش JSON صالح' });
    }

    // لو فيه مفتاح مكرر في الداتابيز
    if (err.code === 11000) {
      return res.status(409).json({ error: 'فيه عنصر بنفس القيمة موجود بالفعل' });
    }

    console.error('❌ إيرور:', err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر', details: err.message });
  });

  return app;
}

// تشغيل السيرفر — بترجع { server, port }
async function start(portOverride) {
  await connectToDatabase();

  const app = createApp();
  const rawPort = portOverride === undefined ? process.env.PORT : portOverride;
  const wantedPort = rawPort === undefined || rawPort === '' ? 3000 : Number(rawPort);

  return new Promise((resolve, reject) => {
    const server = app.listen(wantedPort, () => {
      const port = server.address().port;
      console.log(`✅ السيرفر شغال على http://localhost:${port}`);
      console.log(`   البيدج:  http://localhost:${port}`);
      console.log(`   الـ API: http://localhost:${port}/api/books`);
      resolve({ server, port, app });
    });

    server.on('error', reject);
  });
}

// قفل السيرفر والداتابيز
async function stop(handle) {
  if (handle && handle.server) {
    await new Promise((resolve) => handle.server.close(resolve));
  }
  await closeDatabase();
}

// لو الملف ده هو اللي اتشغّل مباشرة (node server.js) → شغّل السيرفر
if (require.main === module) {
  start().catch((err) => {
    console.error('❌ السيرفر وقف:', err.message);
    if (/MONGODB_URI/.test(err.message)) {
      console.error('   اعمل ملف .env فيه MONGODB_URI (شوف ملف .env.example)');
    } else {
      console.error('   اتأكد إن MongoDB شغال على جهازك (mongod) أو إن رابط Atlas صح.');
    }
    process.exit(1);
  });
}

module.exports = { createApp, start, stop };
