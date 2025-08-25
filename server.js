import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Store connected users and rooms
const users = new Map();
const rooms = new Map();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Handle user joining
  socket.on('join', (userData) => {
    const { username, room } = userData;
    
    // Store user info
    users.set(socket.id, { username, room, id: socket.id });
    
    // Join the room
    socket.join(room);
    
    // Add user to room
    if (!rooms.has(room)) {
      rooms.set(room, new Set());
    }
    rooms.get(room).add(socket.id);
    
    // Notify room about new user
    socket.to(room).emit('userJoined', {
      username,
      message: `${username} joined the chat`,
      timestamp: new Date().toISOString()
    });
    
    // Send room users list
    const roomUsers = Array.from(rooms.get(room) || [])
      .map(id => users.get(id))
      .filter(user => user);
    
    io.to(room).emit('roomUsers', roomUsers);
    
    console.log(`${username} joined room: ${room}`);
  });

  // Handle sending messages
  socket.on('sendMessage', (messageData) => {
    const user = users.get(socket.id);
    if (user) {
      const message = {
        id: Date.now(),
        username: user.username,
        text: messageData.text,
        timestamp: new Date().toISOString(),
        userId: socket.id
      };
      
      // Send message to all users in the room
      io.to(user.room).emit('newMessage', message);
      console.log(`Message from ${user.username} in ${user.room}: ${messageData.text}`);
    }
  });

  // Handle typing indicators
  socket.on('typing', (data) => {
    const user = users.get(socket.id);
    if (user) {
      socket.to(user.room).emit('userTyping', {
        username: user.username,
        isTyping: data.isTyping
      });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      const { username, room } = user;
      
      // Remove user from room
      if (rooms.has(room)) {
        rooms.get(room).delete(socket.id);
        if (rooms.get(room).size === 0) {
          rooms.delete(room);
        }
      }
      
      // Remove user
      users.delete(socket.id);
      
      // Notify room about user leaving
      socket.to(room).emit('userLeft', {
        username,
        message: `${username} left the chat`,
        timestamp: new Date().toISOString()
      });
      
      // Update room users list
      const roomUsers = Array.from(rooms.get(room) || [])
        .map(id => users.get(id))
        .filter(user => user);
      
      io.to(room).emit('roomUsers', roomUsers);
      
      console.log(`${username} disconnected from room: ${room}`);
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Chat server running on port ${PORT}`);
});
