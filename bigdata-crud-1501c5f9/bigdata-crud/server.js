// ============================================================
//  server.js - application entry point
//  What it does:
//   1. Loads settings from .env
//   2. Connects to MongoDB
//   3. Starts Express and serves the page from the public folder
//   4. Mounts the books API under /api/books
//  Run:  npm start   then open http://localhost:3000
// ============================================================

require('dotenv').config();

const path = require('path');
const express = require('express');

const { connectToDatabase, getDb, closeDatabase } = require('./db');
const booksRouter = require('./routes/books');

function createApp() {
  const app = express();

  // 1) Parse JSON request bodies
  app.use(express.json());

  // 2) Serve the page and static files from the public folder
  app.use(express.static(path.join(__dirname, 'public')));

  // 3) Quick health check: are the server and the database up?
  app.get('/api/health', async (req, res, next) => {
    try {
      await getDb().command({ ping: 1 });
      res.json({ ok: true, database: getDb().databaseName });
    } catch (err) {
      next(err);
    }
  });

  // 4) Books routes (CRUD)
  app.use('/api/books', booksRouter);

  // 5) Any unknown API route -> 404
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Route not found', path: req.originalUrl });
  });

  // 6) Any other path opens the page
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // 7) Central error handler - every error from any route lands here
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // Malformed JSON body
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body is not valid JSON' });
    }

    // Duplicate key in the database
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An entry with the same value already exists' });
    }

    console.error('Error:', err);
    res.status(500).json({ error: 'Internal server error', details: err.message });
  });

  return app;
}

// Start the server - returns { server, port }
async function start(portOverride) {
  await connectToDatabase();

  const app = createApp();
  const rawPort = portOverride === undefined ? process.env.PORT : portOverride;
  const wantedPort = rawPort === undefined || rawPort === '' ? 3000 : Number(rawPort);

  return new Promise((resolve, reject) => {
    const server = app.listen(wantedPort, () => {
      const port = server.address().port;
      console.log(`Server running on http://localhost:${port}`);
      console.log(`  Page:  http://localhost:${port}`);
      console.log(`  API:   http://localhost:${port}/api/books`);
      resolve({ server, port, app });
    });

    server.on('error', reject);
  });
}

// Close the server and the database connection
async function stop(handle) {
  if (handle && handle.server) {
    await new Promise((resolve) => handle.server.close(resolve));
  }
  await closeDatabase();
}

// If this file is run directly (node server.js) -> start the server
if (require.main === module) {
  start().catch((err) => {
    console.error('Server stopped:', err.message);
    if (/MONGODB_URI/.test(err.message)) {
      console.error('  Create a .env file with MONGODB_URI in it (see .env.example)');
    } else {
      console.error('  Make sure MongoDB is running (mongod) or that your Atlas URI is correct.');
    }
    process.exit(1);
  });
}

module.exports = { createApp, start, stop };
