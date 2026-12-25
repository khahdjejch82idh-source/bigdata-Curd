// ============================================================
//  db.js — التوصيل بقاعدة البيانات MongoDB
//  بنستخدم الـ driver الرسمي (mongodb) مش mongoose زي ما الدكتور طلب.
//  الملف ده هو المكان الوحيد اللي بيعرف فيه المشروع إزاي يوصل للداتابيز.
// ============================================================

const { MongoClient } = require('mongodb');

let client = null;
let db = null;

const DEFAULT_DB_NAME = 'bigdata_crud';
const BOOKS_COLLECTION = 'books';

// بنقرا العنوان من ملف .env — لو مش موجود بنوقف برسالة واضحة
function getUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI مش موجود. اعمل ملف .env (انسخ .env.example) وحط فيه عنوان الداتابيز'
    );
  }
  return uri;
}

// التوصيل بالداتابيز (بتتنادى مرة واحدة عند تشغيل السيرفر)
async function connectToDatabase(uri = getUri()) {
  if (db) return db;

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();

  db = client.db(process.env.DB_NAME || DEFAULT_DB_NAME);

  // ping عشان نتأكد إن التوصيل شغال فعلاً
  await db.command({ ping: 1 });

  // فهرس على العنوان — بيخلّي البحث أسرع (مش شرط بس حلو يبان في الشغل)
  await db.collection(BOOKS_COLLECTION).createIndex({ title: 1 });

  console.log(`✅ متوصل بـ MongoDB — الداتابيز: ${db.databaseName}`);
  return db;
}

// أي مكان في المشروع عايز الداتابيز ينده الدالة دي
function getDb() {
  if (!db) {
    throw new Error('الداتابيز لسه مش متوصلة — نادي connectToDatabase() الأول');
  }
  return db;
}

// الكولكشن اللي فيها الكتب
function getBooksCollection() {
  return getDb().collection(BOOKS_COLLECTION);
}

// قفل التوصيل (بيستخدم في آخر الاختبارات أو لما السيرفر يقف)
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
