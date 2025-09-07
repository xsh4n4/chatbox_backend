import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./Auth";
import { insertRoomSchema, insertMessageSchema, insertDirectMessageSchema } from "@shared/schema";
import { z } from "zod";

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  roomId?: string;
}

interface TypingData {
  userId: string;
  username: string;
  roomId: string;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Room routes
  app.get('/api/rooms', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const rooms = await storage.getUserRooms(userId);
      res.json(rooms);
    } catch (error) {
      console.error("Error fetching rooms:", error);
      res.status(500).json({ message: "Failed to fetch rooms" });
    }
  });

  app.post('/api/rooms', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const roomData = insertRoomSchema.parse({
        ...req.body,
        createdBy: userId,
      });

      // Check if room name already exists
      const existingRoom = await storage.getRoomByName(roomData.name);
      if (existingRoom) {
        return res.status(400).json({ message: "Room name already exists" });
      }

      const room = await storage.createRoom(roomData);
      res.json(room);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid room data", errors: error.errors });
      }
      console.error("Error creating room:", error);
      res.status(500).json({ message: "Failed to create room" });
    }
  });

  app.get('/api/rooms/:roomId', isAuthenticated, async (req: any, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.user.claims.sub;

      // Check if user is in the room
      const isInRoom = await storage.isUserInRoom(roomId, userId);
      if (!isInRoom) {
        return res.status(403).json({ message: "Access denied to this room" });
      }

      const room = await storage.getRoomById(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      res.json(room);
    } catch (error) {
      console.error("Error fetching room:", error);
      res.status(500).json({ message: "Failed to fetch room" });
    }
  });

  app.post('/api/rooms/:roomId/join', isAuthenticated, async (req: any, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.user.claims.sub;

      // Check if room exists
      const room = await storage.getRoomById(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Check if user is already in room
      const isAlreadyMember = await storage.isUserInRoom(roomId, userId);
      if (isAlreadyMember) {
        return res.status(400).json({ message: "Already a member of this room" });
      }

      await storage.addUserToRoom(roomId, userId);
      res.json({ message: "Successfully joined room" });
    } catch (error) {
      console.error("Error joining room:", error);
      res.status(500).json({ message: "Failed to join room" });
    }
  });

  // Join room by invite code
  app.post('/api/rooms/join-by-code', isAuthenticated, async (req: any, res) => {
    try {
      const { inviteCode } = req.body;
      const userId = req.user.claims.sub;

      if (!inviteCode) {
        return res.status(400).json({ message: "Invite code is required" });
      }

      // Find room by invite code
      const room = await storage.getRoomByInviteCode(inviteCode);
      if (!room) {
        return res.status(404).json({ message: "Invalid invite code" });
      }

      // Check if user is already in room
      const isAlreadyMember = await storage.isUserInRoom(room.id, userId);
      if (isAlreadyMember) {
        return res.status(400).json({ message: "Already a member of this room" });
      }

      await storage.addUserToRoom(room.id, userId);
      const roomWithCreator = await storage.getRoomById(room.id);
      res.json({ message: "Successfully joined room", room: roomWithCreator });
    } catch (error) {
      console.error("Error joining room by code:", error);
      res.status(500).json({ message: "Failed to join room" });
    }
  });

  // Get all users (for user search)
  app.get('/api/users', isAuthenticated, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  // Message routes
  app.get('/api/rooms/:roomId/messages', isAuthenticated, async (req: any, res) => {
    try {
      const { roomId } = req.params;
      const userId = req.user.claims.sub;

      // Check if user is in the room
      const isInRoom = await storage.isUserInRoom(roomId, userId);
      if (!isInRoom) {
        return res.status(403).json({ message: "Access denied to this room" });
      }

      const messages = await storage.getRoomMessages(roomId);
      res.json(messages);
    } catch (error) {
      console.error("Error fetching messages:", error);
      res.status(500).json({ message: "Failed to fetch messages" });
    }
  });

  // Direct message routes
  app.get('/api/direct-conversations', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const conversations = await storage.getDirectConversations(userId);
      res.json(conversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ message: "Failed to fetch conversations" });
    }
  });

  app.get('/api/direct-messages/:partnerId', isAuthenticated, async (req: any, res) => {
    try {
      const { partnerId } = req.params;
      const userId = req.user.claims.sub;
      const messages = await storage.getDirectMessages(userId, partnerId);
      res.json(messages);
    } catch (error) {
      console.error("Error fetching direct messages:", error);
      res.status(500).json({ message: "Failed to fetch direct messages" });
    }
  });

  app.post('/api/direct-messages', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const messageData = insertDirectMessageSchema.parse({
        ...req.body,
        senderId: userId,
      });

      const message = await storage.createDirectMessage(messageData);
      res.json(message);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid message data", errors: error.errors });
      }
      console.error("Error sending direct message:", error);
      res.status(500).json({ message: "Failed to send message" });
    }
  });

  const httpServer = createServer(app);

  // WebSocket server for real-time communication
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Store active connections
  const connections = new Map<string, AuthenticatedWebSocket[]>();
  const typingUsers = new Map<string, Map<string, TypingData>>();

  wss.on('connection', (ws: AuthenticatedWebSocket, request) => {
    console.log('New WebSocket connection');

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());

        switch (message.type) {
          case 'authenticate':
            // In a real implementation, you'd validate the token
            // For now, we'll trust the provided userId
            ws.userId = message.userId;
            console.log(`User ${message.userId} authenticated`);
            break;

          case 'join_room':
            if (!ws.userId) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
              return;
            }

            const { roomId } = message;
            
            // Verify user has access to room
            const hasAccess = await storage.isUserInRoom(roomId, ws.userId);
            if (!hasAccess) {
              ws.send(JSON.stringify({ type: 'error', message: 'Access denied to room' }));
              return;
            }

            ws.roomId = roomId;
            
            // Add to room connections
            if (!connections.has(roomId)) {
              connections.set(roomId, []);
            }
            connections.get(roomId)!.push(ws);

            // Initialize typing users for room if not exists
            if (!typingUsers.has(roomId)) {
              typingUsers.set(roomId, new Map());
            }

            ws.send(JSON.stringify({ type: 'joined_room', roomId }));
            console.log(`User ${ws.userId} joined room ${roomId}`);
            break;

          case 'send_message':
            if (!ws.userId || !ws.roomId) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated or not in a room' }));
              return;
            }

            try {
              const messageData = insertMessageSchema.parse({
                roomId: ws.roomId,
                userId: ws.userId,
                content: message.content,
              });

              const newMessage = await storage.createMessage(messageData);
              
              // Broadcast message to all users in the room
              const roomConnections = connections.get(ws.roomId) || [];
              const messagePayload = JSON.stringify({
                type: 'new_message',
                message: newMessage,
              });

              roomConnections.forEach(conn => {
                if (conn.readyState === WebSocket.OPEN) {
                  conn.send(messagePayload);
                }
              });

              // Clear typing indicator for this user
              const roomTyping = typingUsers.get(ws.roomId);
              if (roomTyping && roomTyping.has(ws.userId)) {
                roomTyping.delete(ws.userId);
                broadcastTypingUpdate(ws.roomId, roomConnections);
              }

            } catch (error) {
              ws.send(JSON.stringify({ type: 'error', message: 'Failed to send message' }));
            }
            break;

          case 'typing_start':
            if (!ws.userId || !ws.roomId) return;
            
            const user = await storage.getUser(ws.userId);
            if (!user) return;

            const roomTypingMap = typingUsers.get(ws.roomId);
            if (roomTypingMap) {
              roomTypingMap.set(ws.userId, {
                userId: ws.userId,
                username: user.firstName || user.email || 'User',
                roomId: ws.roomId,
              });
              
              const roomConnections = connections.get(ws.roomId) || [];
              broadcastTypingUpdate(ws.roomId, roomConnections);
            }
            break;

          case 'typing_stop':
            if (!ws.userId || !ws.roomId) return;
            
            const typingMap = typingUsers.get(ws.roomId);
            if (typingMap && typingMap.has(ws.userId)) {
              typingMap.delete(ws.userId);
              
              const roomConnections = connections.get(ws.roomId) || [];
              broadcastTypingUpdate(ws.roomId, roomConnections);
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
      }
    });

    ws.on('close', () => {
      // Clean up connections
      if (ws.roomId && ws.userId) {
        const roomConnections = connections.get(ws.roomId);
        if (roomConnections) {
          const index = roomConnections.indexOf(ws);
          if (index > -1) {
            roomConnections.splice(index, 1);
          }
        }

        // Clean up typing indicators
        const typingMap = typingUsers.get(ws.roomId);
        if (typingMap && typingMap.has(ws.userId)) {
          typingMap.delete(ws.userId);
          const remainingConnections = connections.get(ws.roomId) || [];
          broadcastTypingUpdate(ws.roomId, remainingConnections);
        }
      }
      console.log('WebSocket connection closed');
    });
  });

  function broadcastTypingUpdate(roomId: string, connections: AuthenticatedWebSocket[]) {
    const typingMap = typingUsers.get(roomId);
    const typingList = typingMap ? Array.from(typingMap.values()) : [];
    
    const payload = JSON.stringify({
      type: 'typing_update',
      typingUsers: typingList,
    });

    connections.forEach(conn => {
      if (conn.readyState === WebSocket.OPEN) {
        conn.send(payload);
      }
    });
  }

  // Initialize default rooms
  setTimeout(async () => {
    try {
      const existingGeneral = await storage.getRoomByName('general');
      if (!existingGeneral) {
        // Create a system user for default rooms
        const systemUser = await storage.upsertUser({
          id: 'system',
          email: 'system@chatflow.app',
          firstName: 'System',
          lastName: 'User',
        });

        await storage.createRoom({
          name: 'general',
          description: 'General discussion room for everyone',
          createdBy: systemUser.id,
        });
        
        console.log('Default general room created');
      }
    } catch (error) {
      console.error('Error creating default rooms:', error);
    }
  }, 1000);

  return httpServer;
}

function broadcastTypingUpdate(roomId: string, connections: AuthenticatedWebSocket[]) {
  // This function is defined twice - removing duplicate
}
