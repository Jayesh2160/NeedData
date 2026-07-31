// DOM Elements
const usernameScreen = document.getElementById('username-screen');
const chatScreen = document.getElementById('chat-screen');
const usernameForm = document.getElementById('username-form');
const usernameInput = document.getElementById('username-input');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const charCounter = document.getElementById('char-counter');
const messageContainer = document.getElementById('message-container');
const toastContainer = document.getElementById('toast-container');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');

let socket = null;
let currentUsername = localStorage.getItem('chat_username') || '';

// Handle Username Session Initialization
if (currentUsername) {
  showChatScreen();
  initSocketConnection();
} else {
  // Focus username input immediately
  usernameInput.focus();
}

// Username Submit Handler
usernameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const username = usernameInput.value.trim();
  
  if (username.length < 1 || username.length > 25) {
    showToast('Username must be between 1 and 25 characters.');
    return;
  }
  
  currentUsername = username;
  localStorage.setItem('chat_username', username);
  
  showChatScreen();
  initSocketConnection();
});

// Show Chat and Hide Join Screen
function showChatScreen() {
  usernameScreen.classList.add('hidden');
  chatScreen.style.display = 'flex';
  messageInput.focus();
}

// Initialize Socket.io Connection
function initSocketConnection() {
  // Connect to the socket server
  socket = io();

  // Connection Lifecycle Listeners
  socket.on('connect', () => {
    statusDot.classList.add('connected');
    statusText.textContent = 'Connected';
  });

  socket.on('disconnect', () => {
    statusDot.classList.remove('connected');
    statusText.textContent = 'Disconnected';
  });

  socket.on('connect_error', () => {
    statusDot.classList.remove('connected');
    statusText.textContent = 'Connection Error';
    showToast('Unable to connect to the server.');
  });

  // Receive initial messages list (up to last 50)
  socket.on('message_history', (messages) => {
    messageContainer.innerHTML = '';
    messages.forEach((msg) => {
      appendMessage(msg);
    });
    scrollToBottom();
  });

  // Receive a new single message
  socket.on('message', (msg) => {
    appendMessage(msg);
    scrollToBottom();
  });

  // Receive errors from the server (e.g. rate limit exceeded, invalid payload)
  socket.on('error_message', (errorMsg) => {
    showToast(errorMsg);
  });
}

// Send Message Submit Handler
messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  
  if (!socket || !socket.connected) {
    showToast('Not connected to the server. Trying to reconnect...');
    return;
  }

  const text = messageInput.value.trim();
  
  if (!text) return;
  
  if (text.length > 280) {
    showToast('Message exceeds character limit.');
    return;
  }

  // Emit event to server
  socket.emit('send_message', {
    username: currentUsername,
    text: text
  });

  // Reset input and counter
  messageInput.value = '';
  updateCharCounter();
});

// Character Counter event listener
messageInput.addEventListener('input', updateCharCounter);

function updateCharCounter() {
  const currentLength = messageInput.value.length;
  charCounter.textContent = `${currentLength}/280`;

  // Visual warning if close to limit (e.g., > 240 chars)
  if (currentLength > 240) {
    charCounter.classList.add('warning');
  } else {
    charCounter.classList.remove('warning');
  }
}

// Append a message to the UI container securely
function appendMessage(msg) {
  const { username, text, timestamp } = msg;
  const isSentByMe = username === currentUsername;
  
  const messageElement = document.createElement('div');
  messageElement.classList.add('message-item');
  messageElement.classList.add(isSentByMe ? 'sent' : 'received');

  // Format timestamp (e.g. "04:32 PM")
  const timeString = new Date(timestamp).toLocaleTimeString([], { 
    hour: '2-digit', 
    minute: '2-digit' 
  });

  // Meta details (username & timestamp)
  const metaElement = document.createElement('div');
  metaElement.classList.add('message-meta');
  
  if (isSentByMe) {
    metaElement.innerHTML = `<span class="message-time">${timeString}</span> You`;
  } else {
    // Sanitize user input via textContent
    const usernameSpan = document.createElement('span');
    usernameSpan.textContent = username;
    usernameSpan.style.fontWeight = '600';
    
    const timeSpan = document.createElement('span');
    timeSpan.classList.add('message-time');
    timeSpan.textContent = timeString;

    metaElement.appendChild(usernameSpan);
    metaElement.appendChild(timeSpan);
  }

  // Message body text
  const bubbleElement = document.createElement('div');
  bubbleElement.classList.add('message-bubble');
  bubbleElement.textContent = text; // Safe text injection, preventing HTML/XSS

  messageElement.appendChild(metaElement);
  messageElement.appendChild(bubbleElement);
  
  messageContainer.appendChild(messageElement);
}

// Scroll chat window to bottom
function scrollToBottom() {
  messageContainer.scrollTop = messageContainer.scrollHeight;
}

// Toast notification creator
function showToast(message) {
  const toast = document.createElement('div');
  toast.classList.add('toast');
  
  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  toast.appendChild(textSpan);
  
  toastContainer.appendChild(toast);
  
  // Slide out and remove toast after duration
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => {
      toast.remove();
    });
  }, 4000);
}
