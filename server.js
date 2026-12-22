const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

const SECRET = 'codealpha_secret';

// ===== DATABASE =====
const db = new sqlite3.Database('./social.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE, password TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER, user_id INTEGER, text TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER, user_id INTEGER, UNIQUE(post_id, user_id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS followers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    follower_id INTEGER, following_id INTEGER, UNIQUE(follower_id, following_id)
  )`);
});

// ===== AUTH MIDDLEWARE =====
function auth(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ===== AUTH ROUTES =====
app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  const hash = bcrypt.hashSync(password, 8);
  db.run('INSERT INTO users (username, password) VALUES (?, ?)',
    [username, hash], function(err) {
      if (err) return res.status(400).json({ error: 'User already exists' });
      res.json({ id: this.lastID, username });
    });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT * FROM users WHERE username=?', [username], (err, user) => {
    if (!user || !bcrypt.compareSync(password, user.password))
      return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username }, SECRET);
    res.json({ token, username: user.username, id: user.id });
  });
});

// ===== POSTS =====
app.post('/api/posts', auth, (req, res) => {
  db.run('INSERT INTO posts (user_id, content) VALUES (?, ?)',
    [req.user.id, req.body.content], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.get('/api/posts', auth, (req, res) => {
  db.all(`SELECT p.*, u.username,
    (SELECT COUNT(*) FROM likes WHERE post_id=p.id) as likes,
    (SELECT COUNT(*) FROM comments WHERE post_id=p.id) as comments
    FROM posts p JOIN users u ON p.user_id=u.id
    ORDER BY p.id DESC`, [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
});

app.post('/api/posts/:id/like', auth, (req, res) => {
  const postId = req.params.id;
  db.get('SELECT * FROM likes WHERE post_id=? AND user_id=?',
    [postId, req.user.id], (err, row) => {
      if (row) {
        db.run('DELETE FROM likes WHERE id=?', [row.id]);
        res.json({ liked: false });
      } else {
        db.run('INSERT INTO likes (post_id, user_id) VALUES (?, ?)',
          [postId, req.user.id]);
        res.json({ liked: true });
      }
    });
});

app.post('/api/posts/:id/comment', auth, (req, res) => {
  db.run('INSERT INTO comments (post_id, user_id, text) VALUES (?, ?, ?)',
    [req.params.id, req.user.id, req.body.text], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
});

app.get('/api/posts/:id/comments', auth, (req, res) => {
  db.all(`SELECT c.*, u.username FROM comments c
    JOIN users u ON c.user_id=u.id
    WHERE c.post_id=? ORDER BY c.id ASC`,
    [req.params.id], (err, rows) => {
      res.json(rows || []);
    });
});

// ===== FOLLOW =====
app.post('/api/follow/:id', auth, (req, res) => {
  const targetId = req.params.id;
  if (targetId == req.user.id)
    return res.status(400).json({ error: 'Cannot follow yourself' });
  db.get('SELECT * FROM followers WHERE follower_id=? AND following_id=?',
    [req.user.id, targetId], (err, row) => {
      if (row) {
        db.run('DELETE FROM followers WHERE id=?', [row.id]);
        res.json({ following: false });
      } else {
        db.run('INSERT INTO followers (follower_id, following_id) VALUES (?, ?)',
          [req.user.id, targetId]);
        res.json({ following: true });
      }
    });
});

// ===== START =====
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Server running on http://localhost:${PORT}`));