// ============================================================
//  db.js - MongoDB connection
//  Uses the official mongodb driver (not mongoose), as required.
//  This is the only file that knows how to reach the database.
// ============================================================

const { MongoClient } = require('mongodb');

let client = null;
let db = null;

const DEFAULT_DB_NAME = 'bigdata';
const BOOKS_COLLECTION = 'books';

// Read the connection string from .env - stop with a clear message if missing
function getUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI is missing. Create a .env file (copy .env.example) and set your connection string'
    );
  }
  return uri;
}

// Connect to the database (called once when the server starts)
async function connectToDatabase(uri = getUri()) {
  if (db) return db;

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();

  db = client.db(process.env.DB_NAME || DEFAULT_DB_NAME);

  // ping to make sure the connection actually works
  await db.command({ ping: 1 });

  // Index on title - makes search faster (not required, but good practice)
  await db.collection(BOOKS_COLLECTION).createIndex({ title: 1 });

  console.log(`Connected to MongoDB - database: ${db.databaseName}`);
  return db;
}

// Any part of the project that needs the database calls this
function getDb() {
  if (!db) {
    throw new Error('Database is not connected yet - call connectToDatabase() first');
  }
  return db;
}

// The collection that holds the books
function getBooksCollection() {
  return getDb().collection(BOOKS_COLLECTION);
}

// Close the connection (used at the end of the tests and on shutdown)
async function closeDatabase() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

module.exports = {
  connectToDatabase,
  getDb,
  getBooksCollection,
  closeDatabase,
  BOOKS_COLLECTION,
};
