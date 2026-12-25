// ============================================================
//  test/e2e.js - full end-to-end test of the project
//  Runs a temporary in-memory database (mongodb-memory-server),
//  then sends real HTTP requests to the real server.
//  Run:  npm test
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
    console.log(`PASS  ${name}`);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log(`FAIL  ${name}\n      ${err.message}`);
  }
}

async function main() {
  console.log('Starting a temporary database...');
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  process.env.MONGODB_URI = uri;
  process.env.DB_NAME = 'bigdata_test';

  const { start, stop } = require('../server');
  const handle = await start(0); // 0 = any free port
  const base = `http://127.0.0.1:${handle.port}`;

  const json = async (res) => ({ status: res.status, body: await res.json() });

  try {
    // ---------- the page ----------
    await check('GET / returns an HTML page with the CRUD app', async () => {
      const res = await fetch(base + '/');
      const html = await res.text();
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/html/);
      assert.match(html, /CRUD/i);
      assert.match(html, /api\/books/);
    });

    await check('GET /api/health confirms the database is connected', async () => {
      const { status, body } = await json(await fetch(base + '/api/health'));
      assert.equal(status, 200);
      assert.equal(body.ok, true);
    });

    // ---------- READ ----------
    await check('GET /api/books returns an empty list at first', async () => {
      const { status, body } = await json(await fetch(base + '/api/books'));
      assert.equal(status, 200);
      assert.equal(body.count, 0);
      assert.deepEqual(body.books, []);
    });

    // ---------- CREATE ----------
    let createdId;

    await check('POST /api/books creates a book (201)', async () => {
      const res = await fetch(base + '/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Introduction to Big Data',
          author: 'Mohamed Saeed',
          publisher: 'University Press',
          category: 'Big Data',
          year: 2022,
          pages: 320,
        }),
      });
      const { status, body } = await json(res);
      assert.equal(status, 201);
      assert.ok(body._id, 'response must include _id');
      assert.equal(body.title, 'Introduction to Big Data');
      assert.equal(body.year, 2022);
      assert.ok(body.createdAt, 'createdAt must be set');
      createdId = body._id;
    });

    await check('POST without a title returns 400 with details', async () => {
      const { status, body } = await json(
        await fetch(base + '/api/books', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ author: 'Someone' }),
        })
      );
      assert.equal(status, 400);
      assert.ok(Array.isArray(body.details));
      assert.ok(body.details.some((item) => item.includes('Title')));
    });

    await check('POST with an out-of-range year (999) returns 400', async () => {
      const { status } = await json(
        await fetch(base + '/api/books', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'A book', author: 'An author', year: 999 }),
        })
      );
      assert.equal(status, 400);
    });

    await check('POST with a broken JSON body returns 400', async () => {
      const res = await fetch(base + '/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"title": "incomplete',
      });
      assert.equal(res.status, 400);
    });

    await check('GET /api/books/:id returns the book', async () => {
      const { status, body } = await json(await fetch(`${base}/api/books/${createdId}`));
      assert.equal(status, 200);
      assert.equal(body._id, createdId);
    });

    await check('GET /api/books/:id with a bad ID returns 400', async () => {
      const { status, body } = await json(await fetch(base + '/api/books/abc123'));
      assert.equal(status, 400);
      assert.match(body.error, /ID/);
    });

    await check('GET /api/books/:id for a missing book returns 404', async () => {
      const { status } = await json(
        await fetch(base + '/api/books/000000000000000000000000')
      );
      assert.equal(status, 404);
    });

    // ---------- UPDATE ----------
    await check('PATCH updates only the fields that were sent', async () => {
      const { status, body } = await json(
        await fetch(`${base}/api/books/${createdId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 350, publisher: 'Academic Books' }),
        })
      );
      assert.equal(status, 200);
      assert.equal(body.pages, 350);
      assert.equal(body.publisher, 'Academic Books');
      assert.equal(body.title, 'Introduction to Big Data');
    });

    await check('PATCH with a bad ID returns 400', async () => {
      const { status } = await json(
        await fetch(`${base}/api/books/xyz`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 10 }),
        })
      );
      assert.equal(status, 400);
    });

    await check('PATCH for a missing book returns 404', async () => {
      const { status } = await json(
        await fetch(base + '/api/books/000000000000000000000000', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: 10 }),
        })
      );
      assert.equal(status, 404);
    });

    await check('PATCH with an empty body returns 400', async () => {
      const { status } = await json(
        await fetch(`${base}/api/books/${createdId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
      );
      assert.equal(status, 400);
    });

    // ---------- search ----------
    await check('GET /api/books?q= searches the data', async () => {
      const { status, body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('Big Data'))
      );
      assert.equal(status, 200);
      assert.equal(body.count, 1);
    });

    await check('searching for a word that is not there returns 0', async () => {
      const { body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('nothing matches this'))
      );
      assert.equal(body.count, 0);
    });

    // ---------- DELETE ----------
    await check('DELETE removes the book', async () => {
      const { status, body } = await json(
        await fetch(`${base}/api/books/${createdId}`, { method: 'DELETE' })
      );
      assert.equal(status, 200);
      assert.equal(body.deleted, true);
    });

    await check('after deleting, GET :id returns 404', async () => {
      const { status } = await json(await fetch(`${base}/api/books/${createdId}`));
      assert.equal(status, 404);
    });

    await check('deleting the same book again returns 404', async () => {
      const { status } = await json(
        await fetch(`${base}/api/books/${createdId}`, { method: 'DELETE' })
      );
      assert.equal(status, 404);
    });

    await check('DELETE with a bad ID returns 400', async () => {
      const { status } = await json(await fetch(base + '/api/books/123', { method: 'DELETE' }));
      assert.equal(status, 400);
    });

    // ---------- unknown route ----------
    await check('an unknown API route returns 404 JSON', async () => {
      const { status, body } = await json(await fetch(base + '/api/unknown'));
      assert.equal(status, 404);
      assert.match(body.error, /not found/i);
    });

    // ---------- the seed script ----------
    await check('npm run seed inserts the starter data', async () => {
      execFileSync(process.execPath, ['seed.js'], {
        cwd: ROOT,
        env: { ...process.env, MONGODB_URI: uri, DB_NAME: 'bigdata_test' },
        stdio: 'pipe',
      });
      const { body } = await json(await fetch(base + '/api/books'));
      assert.equal(body.count, 6);
    });

    await check('after seeding, search works on the real data', async () => {
      const { body } = await json(
        await fetch(base + '/api/books?q=' + encodeURIComponent('Kleppmann'))
      );
      assert.equal(body.count, 1);
      assert.match(body.books[0].title, /Data-Intensive/);
    });
  } finally {
    await stop(handle);
    await mongod.stop();
  }

  console.log('\n' + '-'.repeat(52));
  console.log(`Result: ${passed} passed, ${failures.length} failed`);

  if (failures.length) {
    for (const failure of failures) {
      console.log(`\nFAIL  ${failure.name}\n      ${failure.message}`);
    }
    process.exit(1);
  }

  console.log('All tests passed');
}

main().catch((err) => {
  console.error('Test run crashed:', err);
  process.exit(1);
});
