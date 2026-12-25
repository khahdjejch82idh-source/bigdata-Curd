// ============================================================
//  seed.js — إدخال بيانات مبدئية في الداتابيز (Task 1)
//  التشغيل:  npm run seed
//  ⚠️ بينضّف كولكشن الكتب الأول وبعدين يدخل البيانات من جديد
// ============================================================

require('dotenv').config();

const { connectToDatabase, getBooksCollection, closeDatabase } = require('./db');

const seedBooks = [
  {
    title: 'الأم تسأل وطبيب الأطفال تجيب',
    author: 'وفاء محمد',
    publisher: 'دار المعارف',
    category: 'صحة الطفل',
    year: 2015,
    pages: 180,
  },
  {
    title: 'الشعب المصري في أمثاله العامية',
    author: 'إبراهيم أحمد شعلان',
    publisher: 'الهيئة العامة للكتاب، القاهرة',
    category: 'الأمثال العامية',
    year: 1987,
    pages: 287,
  },
  {
    title: 'محمد الفاتح وعوامل النهضة في عصره',
    author: 'علي محمد علي الصلابي',
    publisher: 'مكتبة الإيمان، المنصورة',
    category: 'التاريخ الإسلامي',
    year: 1997,
    pages: 195,
  },
  {
    title: 'مقدمة في علم البيانات الضخمة',
    author: 'محمد سعيد',
    publisher: 'دار النشر الجامعي',
    category: 'Big Data',
    year: 2022,
    pages: 320,
  },
  {
    title: 'قواعد البيانات من البداية',
    author: 'أحمد فتحي',
    publisher: 'مكتبة الأنجلو المصرية',
    category: 'قواعد بيانات',
    year: 2021,
    pages: 410,
  },
  {
    title: 'Node.js و Express في تطبيقات الويب',
    author: 'سارة عبد الله',
    publisher: 'دار الكتب العلمية',
    category: 'تطوير الويب',
    year: 2023,
    pages: 260,
  },
];

async function seed() {
  await connectToDatabase();

  const books = getBooksCollection();
  const removed = await books.deleteMany({});
  console.log(`🧹 اتمسح ${removed.deletedCount} كتاب قديم`);

  const now = new Date();
  const docs = seedBooks.map((book) => ({ ...book, createdAt: now, updatedAt: now }));

  const result = await books.insertMany(docs);
  console.log(`✅ تم إدخال ${result.insertedCount} كتاب في كولكشن "${books.collectionName}"`);

  const total = await books.countDocuments();
  console.log(`📚 إجمالي الكتب دلوقتي: ${total}`);

  await closeDatabase();
}

seed().catch(async (err) => {
  console.error('❌ فشل إدخال البيانات:', err.message);
  await closeDatabase();
  process.exit(1);
});
