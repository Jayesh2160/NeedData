const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const dbModule = require('./database');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active connections and their rate limits
io.on('connection', async (socket) => {
  console.log('A user connected:', socket.id);
  
  // Track last message timestamp for rate limiting
  socket.lastMessageTime = 0;

  try {
    // Send recent messages to the newly connected user
    const history = await dbModule.getRecentMessages();
    socket.emit('message_history', history);
  } catch (err) {
    console.error('Error fetching chat history:', err);
    socket.emit('error_message', 'Failed to load chat history.');
  }

  // Handle incoming messages
  socket.on('send_message', async (data) => {
    const { username, text } = data || {};

    // 1. Rate limiting: Max 1 message per second
    const now = Date.now();
    if (now - socket.lastMessageTime < 1000) {
      socket.emit('error_message', 'You are sending messages too fast. Please wait 1 second.');
      return;
    }
    socket.lastMessageTime = now;

    // 2. Input Validation
    if (!username || typeof username !== 'string' || username.trim().length === 0) {
      socket.emit('error_message', 'Username is required.');
      return;
    }
    if (username.length > 25) {
      socket.emit('error_message', 'Username must be 25 characters or less.');
      return;
    }
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      socket.emit('error_message', 'Message content cannot be empty.');
      return;
    }
    if (text.length > 280) {
      socket.emit('error_message', 'Message is too long. Limit is 280 characters.');
      return;
    }

    try {
      // 3. Save message in database (database enforces the 50-message limit)
      const savedMsg = await dbModule.saveMessage(username.trim(), text.trim());
      
      // 4. Broadcast the message to all connected clients
      io.emit('message', savedMsg);
    } catch (err) {
      console.error('Error handling message:', err);
      socket.emit('error_message', 'Failed to save or broadcast message.');
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Initialize database first, then start server
async function startServer() {
  try {
    await dbModule.initDatabase();
    server.listen(PORT, () => {
      console.log(`Server is running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server due to database initialization error:', err);
    process.exit(1);
  }
}

// Clean shutdown
process.on('SIGINT', async () => {
  console.log('\nGracefully shutting down...');
  try {
    await dbModule.closeDatabase();
  } catch (err) {
    console.error('Error closing database during shutdown:', err);
  }
  process.exit(0);
});

startServer();
