const express = require('express');
const Database = require('better-sqlite3');
const { nanoid } = require('nanoid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const db = new Database('urls.db');


db.exec(`
  CREATE TABLE IF NOT EXISTS urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    short_code TEXT UNIQUE NOT NULL,
    original_url TEXT NOT NULL,
    clicks INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);


app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));


function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
}


app.post('/api/shorten', (req, res) => {
  const { originalUrl } = req.body;

  if (!originalUrl || !isValidUrl(originalUrl)) {
    return res.status(400).json({ 
      error: 'Please provide a valid URL starting with http:// or https://' 
    });
  }

  try {
   
    const existing = db.prepare('SELECT short_code FROM urls WHERE original_url = ?').get(originalUrl);
    if (existing) {
      const shortUrl = `${req.protocol}://${req.get('host')}/${existing.short_code}`;
      return res.status(200).json({
        originalUrl,
        shortCode: existing.short_code,
        shortUrl
      });
    }

   
    let shortCode = nanoid(6);
    while (db.prepare('SELECT 1 FROM urls WHERE short_code = ?').get(shortCode)) {
      shortCode = nanoid(6);
    }

    
    const insert = db.prepare('INSERT INTO urls (short_code, original_url) VALUES (?, ?)');
    insert.run(shortCode, originalUrl);

    const shortUrl = `${req.protocol}://${req.get('host')}/${shortCode}`;

    res.status(201).json({
      originalUrl,
      shortCode,
      shortUrl
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/urls', (req, res) => {
  const rows = db.prepare('SELECT short_code, original_url, clicks, created_at FROM urls ORDER BY created_at DESC').all();
  res.json(rows);
});


app.get('/:code', (req, res) => {
  const { code } = req.params;

  const row = db.prepare('SELECT original_url FROM urls WHERE short_code = ?').get(code);

  if (!row) {
    return res.status(404).send('<h1>404 - Short URL Not Found</h1>');
  }


  db.prepare('UPDATE urls SET clicks = clicks + 1 WHERE short_code = ?').run(code);


  return res.redirect(302, row.original_url);
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});