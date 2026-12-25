// ============================================================
//  test/e2e.js — اختبار كامل للمشروع من غير ما تحتاج MongoDB متسطّب
//  بيشغّل قاعدة بيانات مؤقتة في الرام (mongodb-memory-server)
//  وبعدين يجرب كل الطلبات على السيرفر الحقيقي.
//  التشغيل:  npm test
// ============================================================

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { MongoMemoryServer } = require('mongodb-memory-server');

const ROOT = path.join(__dirname, '..');

let passed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`✅ ${name}`);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log(`❌ ${name}\n   ${err.message}`);
  }
}

async function main() {
  console.log('⏳ بشغّل قاعدة بيانات مؤقتة...');
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  process.env.MONGODB_URI = uri;
  process.env.DB_NAME = 'bigdata_test';

  const { start, stop } = require('../server');
  const handle = await start(0); // 0 = أي بورت فاضي
  const base = `http://127.0.0.1:${handle.port}`;

  const json = async (res) => ({ status: res.status, body: await res.json() });

  try {
    // ---------- البيدج ----------
    await check('GET / بيرجّع بيدج HTML فيها CRUD', async () => {
      const res = await fetch(base + '/');
      const html = await res.text();
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/html/);
      assert.match(html, /CRUD/);
      assert.match(html, /api\/books/);
    });

    await check('GET /api/health بيأكد إن الداتابيز متوصلة', async () => {
      const { status, body } = await json(await fetch(base + '/api/health'));
      assert.equal(status, 200);
      assert.equal(body.ok, true);
    });

    // ---------- READ ----------
    await check('GET /api/books بيرجّع لستة فاضية في الأول', async () => {
      const { status, body } = await json(await fetch(base + '/api/books'));
      assert.equal(status, 200);
      assert.equal(body.count, 0);
      assert.deepEqual(body.books, []);
    });

    // ---------- CREATE ----------
    let createdId;

    await check('POST /api/books بيضيف كتاب (201)', async () => {
      const res = await fetch(base + '/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'مقدمة في علم البيانات الضخمة',
          author: 'محمد سعيد',
          publisher: 'دار النشر الجامعي',
          category: 'Big Data',
          year: 2022,
          pages: 320,
        }),
      });
      const { status, body } = await json(res);
      assert.equal(status, 201);
      assert.ok(body._id, 'لازم يرجع _id');
      assert.equal(body.title, 'مقدمة في علم البيانات الضخمة');
      assert.equal(body.year, 2022);
      assert.ok(body.createdAt, 'لازم يحدد وقت الإنشاء');
      createdId = body._id;
    });

    await check('POST بدون العنوان بيرجّع 400 مع تفاصيل', async () => {
      const { status, body } = await json(
        await fetch(base + '/api/books', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ author: 'حد' }),
        })
      );
      assert.equal(status, 400);
      assert.ok(Array.isArray(body.details));
      assert.ok(body.details.some((item) => item.includes('العنوان')));
    });

    await check('POST بسنة غلط (999) بيرجّع 400', async () => {
      const { status } = await json(
        await fetch(base + '/api/books', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'كتاب', author: 'مؤلف', year: 999 }),
        })
      );
      assert.equal(status, 400);
    });

    await check('POST بجسم JSON مكسور بيرجّع 400', async () => {
      const res = await fetch(base + '/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"title": "ناقص',
      });
      assert.equal(res.status, 400);
    });

    await check('GET /api/books/:id بيرجّع الكتاب', async () => {
      const { status, body } = await json(await fetch(`${base}/api/books/${createdId}`));
      assert.equal(status, 200);
      assert.equal(body._id, createdId);
    });

    await check('GET /api/books/:id بـ ID غلط بيرجّع 400', async () => {
      const { status, body } = await json(await fetch(base + '/api/books/abc123'));
      assert.equal(status, 400);
      assert.match(body.error, /ID/);
    });

    await check('GET /api/books/:id مش موجود بيرجّع 404', async () => {
      const { status } = await json(
        await fetch(base + '/api/books/000000000000000000000000')
      );
      assert.equal(status, 404);
    });

    // ---------- UPDATE ----------
    await check('PATCH بيعدّل حقول محددة بس', async () => {
      const { status, body } = await json(
        await fetch(`${base}/api/books/${createdId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 350, publisher: 'دار المعارف' }),
        })
      );
      assert.equal(status, 200);
      assert.equal(body.pages, 350);
      assert.equal(body.publisher, 'دار المعارف');
      assert.equal(body.title, 'مقدمة في علم البيانات الضخمة');
    });

    await check('PATCH بـ ID غلط بيرجّع 400', async () => {
      const { status } = await json(
        await fetch(base + '/api/books/xyz', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 10 }),
        })
      );
      assert.equal(status, 400);
    });

    await check('PATCH لكتاب مش موجود بيرجّع 404', async () => {
      const { status } = await json(
        await fetch(base + '/api/books/000000000000000000000000', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 10 }),
        })
      );
      assert.equal(status, 404);
    });

    await check('PATCH بجسم فاضي بيرجّع 400', async () => {
      const { status } = await json(
        await fetch(`${base}/api/books/${createdId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
      );
      assert.equal(status, 400);
    });

    // ---------- البحث ----------
    await check('GET /api/books?q= بيدور في البيانات', async () => {
      const { status, body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('البيانات'))
      );
      assert.equal(status, 200);
      assert.equal(body.count, 1);
    });

    await check('بحث بكلمة مش موجودة بيرجّع 0', async () => {
      const { body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('حاجة مش موجودة'))
      );
      assert.equal(body.count, 0);
    });

    // ---------- DELETE ----------
    await check('DELETE بيمسح الكتاب', async () => {
      const { status, body } = await json(
        await fetch(`${base}/api/books/${createdId}`, { method: 'DELETE' })
      );
      assert.equal(status, 200);
      assert.equal(body.deleted, true);
    });

    await check('بعد المسح GET :id بيرجّع 404', async () => {
      const { status } = await json(await fetch(`${base}/api/books/${createdId}`));
      assert.equal(status, 404);
    });

    await check('DELETE تاني لنفس الكتاب بيرجّع 404', async () => {
      const { status } = await json(
        await fetch(`${base}/api/books/${createdId}`, { method: 'DELETE' })
      );
      assert.equal(status, 404);
    });

    await check('DELETE بـ ID غلط بيرجّع 400', async () => {
      const { status } = await json(await fetch(base + '/api/books/123', { method: 'DELETE' }));
      assert.equal(status, 400);
    });

    // ---------- راوت مش موجود ----------
    await check('راوت API مش موجود بيرجّع 404 JSON', async () => {
      const { status, body } = await json(await fetch(base + '/api/unknown'));
      assert.equal(status, 404);
      assert.match(body.error, /مش موجود/);
    });

    // ---------- سكربت الـ seed ----------
    await check('npm run seed بيدخل البيانات المبدئية', async () => {
      execFileSync(process.execPath, ['seed.js'], {
        cwd: ROOT,
        env: { ...process.env, MONGODB_URI: uri, DB_NAME: 'bigdata_test' },
        stdio: 'pipe',
      });
      const { body } = await json(await fetch(base + '/api/books'));
      assert.equal(body.count, 6);
    });

    await check('بعد الـ seed البحث شغال على البيانات الحقيقية', async () => {
      const { body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('الصلابي'))
      );
      assert.equal(body.count, 1);
      assert.match(body.books[0].title, /محمد الفاتح/);
    });
  } finally {
    await stop(handle);
    await mongod.stop();
  }

  console.log('\n' + '─'.repeat(52));
  console.log(`النتيجة: ${passed} اختبار نجح، ${failures.length} فشل`);

  if (failures.length) {
    for (const failure of failures) {
      console.log(`\n❌ ${failure.name}\n   ${failure.message}`);
    }
    process.exit(1);
  }

  console.log('🎉 كل الاختبارات نجحت');
}

main().catch((err) => {
  console.error('❌ الاختبار وقف:', err);
  process.exit(1);
});
