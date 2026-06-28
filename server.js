const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. Initialize the Social Database
const db = new sqlite3.Database('./social.db');

db.serialize(() => {
    // Create Tables for the Social Graph
    db.run("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE, password TEXT, bio TEXT)");
    db.run("CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, user_id INTEGER, content TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)");
    db.run("CREATE TABLE IF NOT EXISTS likes (user_id INTEGER, post_id INTEGER, UNIQUE(user_id, post_id))");
    
    // Inject a dummy user and post so the feed isn't empty on launch
    db.get("SELECT COUNT(*) AS count FROM users", (err, row) => {
        if (row.count === 0) {
            db.run("INSERT INTO users (username, password, bio) VALUES ('tech_guru', 'password123', 'Building the future of the web.')");
            db.run("INSERT INTO posts (user_id, content) VALUES (1, 'Just set up my new social media profile! Hello world. 🚀')");
        }
    });
});

// 2. Authentication Routes
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    db.run("INSERT INTO users (username, password, bio) VALUES (?, ?, 'New to the platform!')", [username, password], function(err) {
        if (err) return res.status(400).json({ error: "Username already taken" });
        res.json({ success: true, userId: this.lastID, username: username });
    });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get("SELECT id, username FROM users WHERE username = ? AND password = ?", [username, password], (err, row) => {
        if (row) res.json({ success: true, userId: row.id, username: row.username });
        else res.status(401).json({ error: "Invalid credentials" });
    });
});

// 3. Global Feed Route (Gets all posts + author names + like counts)
app.get('/api/posts', (req, res) => {
    const query = `
        SELECT posts.id, posts.content, posts.created_at, users.username,
        (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id) AS like_count
        FROM posts 
        JOIN users ON posts.user_id = users.id 
        ORDER BY posts.created_at DESC
    `;
    db.all(query, [], (err, rows) => {
        res.json(rows);
    });
});

// 4. Create a New Post
app.post('/api/posts', (req, res) => {
    const { userId, content } = req.body;
    db.run("INSERT INTO posts (user_id, content) VALUES (?, ?)", [userId, content], function(err) {
        if (err) return res.status(500).json({ error: "Failed to post" });
        res.json({ success: true, postId: this.lastID });
    });
});

// 5. Like a Post Route
app.post('/api/posts/:id/like', (req, res) => {
    const { userId } = req.body;
    const postId = req.params.id;
    // 'INSERT OR IGNORE' prevents the same user from liking a post twice
    db.run("INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?, ?)", [userId, postId], function(err) {
        res.json({ success: true });
    });
});

// Start the server
app.listen(3000, () => {
    console.log("Social backend is live! Waiting for frontend...");
});