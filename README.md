# Big Data Project - Full CRUD Page with Node, Express and MongoDB

One simple page with full **CRUD** (read, create, update, delete) connected to **MongoDB**, where the data
actually changes inside the database - not in memory and not in a file.

The project was built as connected tasks: each task builds on the one before it, ending with the final page.

---

## 1) Requirements

| Requirement | Suggested version | How to check |
|---|---|---|
| Node.js | 18 or newer | `node -v` |
| npm | ships with Node | `npm -v` |
| MongoDB Community Server | 6 or 7 | `mongod --version` |

**Important:** MongoDB must be *running* in the background, not just installed. Section 5 shows how to check.

---

## 2) What each task does

### Task 1 - Project setup and MongoDB connection
- Project folder + `package.json` with the required libraries: `express`, the official `mongodb` driver
  (**not** mongoose) and `dotenv`.
- Database connection in `db.js`: reads the URI from `.env`, sends a `ping` to prove the connection works,
  and creates an index on the title.
- Express server in `server.js`, running on port 3000.
- `seed.js` inserts starter data (6 books) into the `books` collection.

### Task 2 - Displaying the data on the page (GET)
- The page `public/index.html` is served by the server at `http://localhost:3000`.
- The page requests `GET /api/books` and renders the data in a **table**: title, author, publisher, year,
  pages, category.
- A search box (`?q=`) searches title, author, publisher and category.
- The book count is shown at the top.

### Task 3 - Adding a new book (POST)
- A form on the same page (title and author required, the rest optional).
- Pressing "Save book" sends `POST /api/books` with a JSON body; the server inserts into MongoDB and the
  page refreshes the table immediately, without a manual reload.
- The server validates the input (required fields, year between 1000 and 2100, pages a positive whole
  number) and answers `400` with the list of problems when something is missing.

### Task 4 - Update and delete, plus error handling (PATCH / DELETE)
- The **Edit** button in each row fills the form with that book's data and switches the button to
  "Save changes"; saving sends `PATCH /api/books/:id` and updates only the changed fields.
- The **Delete** button asks for confirmation, then sends `DELETE /api/books/:id`.
- Error handling:
  - Bad `ID` (not 24 hex characters) -> **400** "Invalid ID".
  - Book not found (valid ID, already deleted) -> **404** "Book not found".
  - Missing or invalid fields -> **400** with the list of problems.
  - Broken JSON body -> **400**.
  - Unknown API route -> **404**.
  - Any unexpected server error -> **500** with a clear message.

---

## 3) The API

| Method | Path | What it does | Returns |
|---|---|---|---|
| GET | `/api/health` | Checks that the server and database are up | `{ ok: true, database: "bigdata" }` |
| GET | `/api/books` | All books (supports `?q=` search and `?limit=`) | `{ count, books: [...] }` |
| GET | `/api/books/:id` | One book | the book |
| POST | `/api/books` | Create a book | `201` + the created book |
| PATCH | `/api/books/:id` | Update specific fields | the updated book |
| DELETE | `/api/books/:id` | Delete a book | `{ deleted: true, book: {...} }` |

A book document looks like this:

```json
{
  "_id": "656e2b1c8f1b2c001234abcd",
  "title": "Introduction to Big Data",
  "author": "Mohamed Saeed",
  "publisher": "University Press",
  "category": "Big Data",
  "year": 2022,
  "pages": 320,
  "createdAt": "2026-12-25T10:00:00.000Z",
  "updatedAt": "2026-12-25T10:00:00.000Z"
}
```

---

## 4) Every file and what it does

```
bigdata-crud/
├── package.json          <- project name, dependencies and scripts (start / seed / test)
├── .env.example          <- settings template (copy it to .env and adjust if needed)
├── .gitignore            <- keeps node_modules and .env out of GitHub
├── server.js             <- entry point: Express + middleware + routes + error handler
├── db.js                 <- MongoDB connection (official driver) + collection + close
├── routes/
│   └── books.js          <- all CRUD operations + validation + 400/404 errors
├── public/
│   └── index.html        <- the single page (HTML + CSS + JS in one file)
├── seed.js               <- inserts starter data (clears the collection first)
└── test/
    └── e2e.js            <- full test suite (23 checks) that needs no local MongoDB
```

- **`server.js`**: loads `.env` with `dotenv`, enables `express.json()` so JSON bodies are parsed, serves
  the `public` folder as static files, mounts the books routes under `/api/books`, and ends with a central
  error handler that turns any error into a clear JSON response.
- **`db.js`**: one `MongoClient`, opens the connection once, and provides `getBooksCollection()` to the
  rest of the project.
- **`routes/books.js`**: the five routes. It contains `validateBody` for field checks and `wrap`, which
  catches async errors and forwards them to the error handler instead of crashing the server.
- **`public/index.html`**: the form, the table, and the `fetch` calls for every action, with success/error
  toasts and a confirmation before deleting.
- **`seed.js`**: `npm run seed` clears the old books and inserts 6 new ones.
- **`test/e2e.js`**: starts a temporary in-memory database (`mongodb-memory-server`) and exercises every
  request. **Testing only** - the application code reads its URI from `.env` and nothing else.

---

## 5) Running it on your machine, step by step

### Step 1: Install the dependencies
Open a terminal / CMD inside the project folder and run:

```bash
npm install
```

### Step 2: The `.env` file
Copy `.env.example` and name the copy `.env`:

- **Windows (CMD):** `copy .env.example .env`
- **Windows (PowerShell):** `Copy-Item .env.example .env`
- **Linux / macOS:** `cp .env.example .env`

It must contain:

```
MONGODB_URI=mongodb://127.0.0.1:27017/bigdata
DB_NAME=bigdata
PORT=3000
```

### Step 3: Make sure MongoDB is running

**Windows:**
```cmd
sc query MongoDB
```
If `STATE` is not `RUNNING`, start it:
```cmd
net start MongoDB
```
If the service is not installed at all, run `mongod` yourself:
```cmd
"C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe" --dbpath "C:\data\db"
```
(Create the folder `C:\data\db` first if it does not exist.)

**Linux (Ubuntu/Debian):**
```bash
sudo systemctl status mongod
sudo systemctl start mongod
```

**macOS:**
```bash
brew services start mongodb-community
```

**Quick check that it is up:** in a second terminal run `mongosh`. If you land on the `test>` prompt, it works.

### Step 4: Insert the starter data
```bash
npm run seed
```
You should see: `Inserted 6 books into collection "books"`.

### Step 5: Start the server
```bash
npm start
```
You should see:
```
Connected to MongoDB - database: bigdata
Server running on http://localhost:3000
```

### Step 6: Open the page
Open your browser at **http://localhost:3000**

You should see the six books in the table. Then try:
1. Add a new book from the form -> it appears in the table right away.
2. Press "Edit" on any row -> change something -> "Save changes".
3. Press "Delete" -> confirm -> the book disappears.
4. Go back to `mongosh` and run:
   ```js
   use bigdata
   db.books.find().pretty()
   ```
   The changes are in the database itself - that is the proof the CRUD is really wired to MongoDB.

### (Optional) Run the tests
```bash
npm test
```
It works without MongoDB installed (it downloads a temporary database the first time) and should print:
`Result: 23 passed, 0 failed`.

---

## 6) Uploading the project to GitHub

You already have a GitHub account, so you only need a new repository and a push.

### a) Create a new repository
1. Open https://github.com/new
2. Repository name: `bigdata-crud`
3. Choose **Public** (or Private if your instructor accepts it - Public is simpler to submit).
4. Do **not** tick "Add a README" or ".gitignore" (the project already has them).
5. Press **Create repository**.

### b) Push the project from your machine
Inside the project folder:

```bash
git init
git add .
git commit -m "Big Data CRUD project: Express + MongoDB"
git branch -M main
git remote add origin https://github.com/USERNAME/bigdata-crud.git
git push -u origin main
```

Replace `USERNAME` with your GitHub username (it is visible in the URL GitHub shows you after creating the
repository).

If Git asks you to sign in: on Windows a browser window usually opens - sign in normally.
If Git says `origin` already exists, run:
```bash
git remote set-url origin https://github.com/USERNAME/bigdata-crud.git
```

### c) Before you push
- `.gitignore` is already in place and keeps `node_modules/` and `.env` out - **do not remove it**.
  `node_modules` is huge and should not be committed, and `.env` holds your own settings.
- What actually gets pushed: the code + `package.json` + `package-lock.json` + `.env.example` +
  `README.md` + `public/` + `routes/` + `test/`.
- Anyone who clones the project runs `npm install`, then `cp .env.example .env`, and it works on their machine.
- After pushing, check the repository page: the files are there and the `node_modules` folder is **not**.

### d) Updating the project later
```bash
git add .
git commit -m "describe the change"
git push
```

### e) Submitting on the course platform
1. Copy the repository link from the browser (it looks like `https://github.com/USERNAME/bigdata-crud`).
2. If the platform asks for a file: use `Code -> Download ZIP` on the repository page and upload that ZIP.
3. If it asks for a link: paste the repository link and make sure it opens without signing in (when Public).
4. If it asks for the runnable project: upload the project ZIP **without** `node_modules` and `.env`
   (that is exactly how the ZIP we produced is packaged).

---

## 7) Common problems and fixes

| Problem | Cause | Fix |
|---|---|---|
| `MongoServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017` | MongoDB is not running | Start the MongoDB service (Step 3) |
| `MONGODB_URI is missing` | No `.env` file, or it has the wrong name | Copy `.env.example` to `.env` |
| `EADDRINUSE: port 3000` | Port 3000 is taken | Set `PORT=3001` in `.env` and open `localhost:3001` |
| Page is empty / "Could not load data" | The server is not running | Check the terminal window and run `npm start` again |
| `Cannot find module 'express'` | Dependencies not installed | `npm install` |
| Table is empty after starting | No data yet | `npm run seed` |
| `npm run seed` says 0 books | It ran against a different database | Check `DB_NAME` in `.env` |

---

## 8) Notes for grading

- The project uses the official **mongodb driver**, as required - no mongoose.
- Each of the four tasks maps to clear files/parts you can present on its own (see Section 2).
- Every API response is JSON, and every case (success / bad input / not found) returns the right HTTP status.
- The page is a single HTML file served by Express, so the "one simple page" requirement is met exactly.
