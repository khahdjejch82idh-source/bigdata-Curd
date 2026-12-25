// ============================================================
//  seed.js - insert starter data into the database (Task 1)
//  Run:  npm run seed
//  Note: clears the books collection first, then inserts fresh data
// ============================================================

require('dotenv').config();

const { connectToDatabase, getBooksCollection, closeDatabase } = require('./db');

const seedBooks = [
  {
    title: 'Introduction to Big Data',
    author: 'Mohamed Saeed',
    publisher: 'University Press',
    category: 'Big Data',
    year: 2022,
    pages: 320,
  },
  {
    title: 'Database Systems: From Basics to Practice',
    author: 'Ahmed Fathy',
    publisher: 'Anglo Egyptian Bookshop',
    category: 'Databases',
    year: 2021,
    pages: 410,
  },
  {
    title: 'Node.js and Express for Web Applications',
    author: 'Sara Abdallah',
    publisher: 'Academic Books',
    category: 'Web Development',
    year: 2023,
    pages: 260,
  },
  {
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    publisher: "O'Reilly Media",
    category: 'Distributed Systems',
    year: 2017,
    pages: 616,
  },
  {
    title: 'MongoDB: The Definitive Guide',
    author: 'Shannon Bradshaw',
    publisher: "O'Reilly Media",
    category: 'Databases',
    year: 2019,
    pages: 514,
  },
  {
    title: 'The Pragmatic Programmer',
    author: 'Andrew Hunt and David Thomas',
    publisher: 'Addison-Wesley',
    category: 'Software Engineering',
    year: 1999,
    pages: 352,
  },
];

async function seed() {
  await connectToDatabase();

  const books = getBooksCollection();
  const removed = await books.deleteMany({});
  console.log(`Removed ${removed.deletedCount} old book(s)`);

  const now = new Date();
  const docs = seedBooks.map((book) => ({ ...book, createdAt: now, updatedAt: now }));

  const result = await books.insertMany(docs);
  console.log(`Inserted ${result.insertedCount} books into collection "${books.collectionName}"`);

  const total = await books.countDocuments();
  console.log(`Total books now: ${total}`);

  await closeDatabase();
}

seed().catch(async (err) => {
  console.error('Seeding failed:', err.message);
  await closeDatabase();
  process.exit(1);
});
