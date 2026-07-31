const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_FILE = path.join(__dirname, 'chat.db');
const MAX_MESSAGES = 50;

// Initialize SQLite database
const db = new sqlite3.Database(DB_FILE, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to the SQLite database.');
  }
});

// Setup tables inside a promise-wrapped function
function initDatabase() {
  return new Promise((resolve, reject) => {
    db.run(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        text TEXT NOT NULL,
        timestamp INTEGER NOT NULL
      )
    `, (err) => {
      if (err) {
        console.error('Error creating table:', err.message);
        reject(err);
      } else {
        console.log('Messages table ready.');
        resolve();
      }
    });
  });
}

// Save a new message and enforce limits
function saveMessage(username, text) {
  return new Promise((resolve, reject) => {
    const timestamp = Date.now();
    
    db.serialize(() => {
      // 1. Insert the new message
      const insertStmt = db.prepare(`
        INSERT INTO messages (username, text, timestamp)
        VALUES (?, ?, ?)
      `);
      
      insertStmt.run(username, text, timestamp, function(err) {
        if (err) {
          console.error('Error inserting message:', err.message);
          return reject(err);
        }
        
        const insertedId = this.lastID;
        
        // 2. Delete messages beyond the limit
        db.run(`
          DELETE FROM messages
          WHERE id NOT IN (
            SELECT id FROM messages
            ORDER BY timestamp DESC, id DESC
            LIMIT ?
          )
        `, [MAX_MESSAGES], (err) => {
          if (err) {
            console.error('Error cleaning up old messages:', err.message);
            return reject(err);
          }
          resolve({ id: insertedId, username, text, timestamp });
        });
      });
      
      insertStmt.finalize();
    });
  });
}

// Fetch the recent messages sorted chronologically
function getRecentMessages() {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM (
        SELECT id, username, text, timestamp
        FROM messages
        ORDER BY timestamp DESC, id DESC
        LIMIT ?
      )
      ORDER BY timestamp ASC, id ASC
    `, [MAX_MESSAGES], (err, rows) => {
      if (err) {
        console.error('Error fetching messages:', err.message);
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });
}

// Close database on process exit
function closeDatabase() {
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err.message);
        reject(err);
      } else {
        console.log('Database connection closed.');
        resolve();
      }
    });
  });
}

module.exports = {
  initDatabase,
  saveMessage,
  getRecentMessages,
  closeDatabase
};
