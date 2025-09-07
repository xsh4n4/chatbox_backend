import {
  users,
  rooms,
  messages,
  roomMembers,
  directMessages,
  type User,
  type UpsertUser,
  type Room,
  type InsertRoom,
  type Message,
  type InsertMessage,
  type RoomMember,
  type InsertRoomMember,
  type DirectMessage,
  type InsertDirectMessage,
  type RoomWithCreator,
  type MessageWithUser,
  type DirectMessageWithUser,
  type DirectConversation,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, sql } from "drizzle-orm";

// Interface for storage operations
export interface IStorage {
  // User operations
  // (IMPORTANT) these user operations are mandatory for Replit Auth.
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Room operations
  getRooms(): Promise<RoomWithCreator[]>;
  getRoomById(id: string): Promise<RoomWithCreator | undefined>;
  getRoomByName(name: string): Promise<Room | undefined>;
  getRoomByInviteCode(inviteCode: string): Promise<Room | undefined>;
  createRoom(room: InsertRoom): Promise<Room>;
  getUserRooms(userId: string): Promise<RoomWithCreator[]>;
  getAllUsers(): Promise<User[]>;
  
  // Room membership operations
  addUserToRoom(roomId: string, userId: string): Promise<RoomMember>;
  removeUserFromRoom(roomId: string, userId: string): Promise<void>;
  isUserInRoom(roomId: string, userId: string): Promise<boolean>;
  
  // Message operations
  getRoomMessages(roomId: string, limit?: number): Promise<MessageWithUser[]>;
  createMessage(message: InsertMessage): Promise<MessageWithUser>;
  
  // Direct message operations
  getDirectConversations(userId: string): Promise<DirectConversation[]>;
  getDirectMessages(userId1: string, userId2: string, limit?: number): Promise<DirectMessageWithUser[]>;
  createDirectMessage(message: InsertDirectMessage): Promise<DirectMessageWithUser>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  // (IMPORTANT) these user operations are mandatory for Replit Auth.

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Room operations
  async getRooms(): Promise<RoomWithCreator[]> {
    const roomsWithCreators = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        description: rooms.description,
        createdBy: rooms.createdBy,
        createdAt: rooms.createdAt,
        creator: users,
        memberCount: sql<number>`count(${roomMembers.userId})`,
      })
      .from(rooms)
      .innerJoin(users, eq(rooms.createdBy, users.id))
      .leftJoin(roomMembers, eq(rooms.id, roomMembers.roomId))
      .groupBy(rooms.id, users.id)
      .orderBy(rooms.createdAt);

    return roomsWithCreators;
  }

  async getRoomById(id: string): Promise<RoomWithCreator | undefined> {
    const [room] = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        description: rooms.description,
        createdBy: rooms.createdBy,
        createdAt: rooms.createdAt,
        creator: users,
        memberCount: sql<number>`count(${roomMembers.userId})`,
      })
      .from(rooms)
      .innerJoin(users, eq(rooms.createdBy, users.id))
      .leftJoin(roomMembers, eq(rooms.id, roomMembers.roomId))
      .where(eq(rooms.id, id))
      .groupBy(rooms.id, users.id);

    return room;
  }

  async getRoomByName(name: string): Promise<Room | undefined> {
    const [room] = await db.select().from(rooms).where(eq(rooms.name, name));
    return room;
  }

  async getRoomByInviteCode(inviteCode: string): Promise<Room | undefined> {
    const [room] = await db.select().from(rooms).where(eq(rooms.inviteCode, inviteCode));
    return room;
  }

  async createRoom(room: InsertRoom): Promise<Room> {
    const [newRoom] = await db
      .insert(rooms)
      .values(room)
      .returning();
    
    // Add the creator to the room members
    await this.addUserToRoom(newRoom.id, room.createdBy);
    
    return newRoom;
  }

  async getUserRooms(userId: string): Promise<RoomWithCreator[]> {
    const userRooms = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        description: rooms.description,
        createdBy: rooms.createdBy,
        createdAt: rooms.createdAt,
        creator: users,
      })
      .from(roomMembers)
      .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
      .innerJoin(users, eq(rooms.createdBy, users.id))
      .where(eq(roomMembers.userId, userId))
      .orderBy(rooms.createdAt);

    return userRooms;
  }

  async getAllUsers(): Promise<User[]> {
    const allUsers = await db.select().from(users).orderBy(users.firstName, users.email);
    return allUsers;
  }

  // Room membership operations
  async addUserToRoom(roomId: string, userId: string): Promise<RoomMember> {
    const [member] = await db
      .insert(roomMembers)
      .values({ roomId, userId })
      .returning();
    return member;
  }

  async removeUserFromRoom(roomId: string, userId: string): Promise<void> {
    await db
      .delete(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)));
  }

  async isUserInRoom(roomId: string, userId: string): Promise<boolean> {
    const [member] = await db
      .select()
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)));
    return !!member;
  }

  // Message operations
  async getRoomMessages(roomId: string, limit: number = 50): Promise<MessageWithUser[]> {
    const roomMessages = await db
      .select({
        id: messages.id,
        roomId: messages.roomId,
        userId: messages.userId,
        content: messages.content,
        createdAt: messages.createdAt,
        user: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.userId, users.id))
      .where(eq(messages.roomId, roomId))
      .orderBy(desc(messages.createdAt))
      .limit(limit);

    return roomMessages.reverse(); // Reverse to show oldest first
  }

  async createMessage(message: InsertMessage): Promise<MessageWithUser> {
    const [newMessage] = await db
      .insert(messages)
      .values(message)
      .returning();

    const [messageWithUser] = await db
      .select({
        id: messages.id,
        roomId: messages.roomId,
        userId: messages.userId,
        content: messages.content,
        createdAt: messages.createdAt,
        user: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.userId, users.id))
      .where(eq(messages.id, newMessage.id));

    return messageWithUser;
  }

  // Direct message operations
  async getDirectConversations(userId: string): Promise<DirectConversation[]> {
    // Get all users who have exchanged messages with the current user
    const conversations = await db
      .select({
        partnerId: sql<string>`CASE 
          WHEN ${directMessages.senderId} = ${userId} THEN ${directMessages.receiverId}
          ELSE ${directMessages.senderId}
        END`,
        partner: users,
        lastMessageId: sql<string>`MAX(${directMessages.id})`,
        lastMessageContent: sql<string>`(
          SELECT content FROM direct_messages dm2 
          WHERE dm2.id = MAX(${directMessages.id})
        )`,
        lastMessageTime: sql<Date>`MAX(${directMessages.createdAt})`,
      })
      .from(directMessages)
      .innerJoin(users, sql`${users.id} = CASE 
        WHEN ${directMessages.senderId} = ${userId} THEN ${directMessages.receiverId}
        ELSE ${directMessages.senderId}
      END`)
      .where(sql`${directMessages.senderId} = ${userId} OR ${directMessages.receiverId} = ${userId}`)
      .groupBy(sql`CASE 
        WHEN ${directMessages.senderId} = ${userId} THEN ${directMessages.receiverId}
        ELSE ${directMessages.senderId}
      END`, users.id)
      .orderBy(sql`MAX(${directMessages.createdAt}) DESC`);

    return conversations.map(conv => ({
      partnerId: conv.partnerId,
      partner: conv.partner,
      lastMessage: {
        id: conv.lastMessageId,
        content: conv.lastMessageContent,
        createdAt: conv.lastMessageTime,
      } as DirectMessage,
      unreadCount: 0, // TODO: Implement unread count
    }));
  }

  async getDirectMessages(userId1: string, userId2: string, limit: number = 50): Promise<DirectMessageWithUser[]> {
    const messages = await db
      .select({
        id: directMessages.id,
        senderId: directMessages.senderId,
        receiverId: directMessages.receiverId,
        content: directMessages.content,
        createdAt: directMessages.createdAt,
        sender: {
          id: sql<string>`sender.id`,
          email: sql<string>`sender.email`,
          firstName: sql<string>`sender.first_name`,
          lastName: sql<string>`sender.last_name`,
          profileImageUrl: sql<string>`sender.profile_image_url`,
          createdAt: sql<Date>`sender.created_at`,
          updatedAt: sql<Date>`sender.updated_at`,
        },
        receiver: {
          id: sql<string>`receiver.id`,
          email: sql<string>`receiver.email`,
          firstName: sql<string>`receiver.first_name`,
          lastName: sql<string>`receiver.last_name`,
          profileImageUrl: sql<string>`receiver.profile_image_url`,
          createdAt: sql<Date>`receiver.created_at`,
          updatedAt: sql<Date>`receiver.updated_at`,
        },
      })
      .from(directMessages)
      .innerJoin(users.as('sender'), eq(directMessages.senderId, sql`sender.id`))
      .innerJoin(users.as('receiver'), eq(directMessages.receiverId, sql`receiver.id`))
      .where(
        sql`(${directMessages.senderId} = ${userId1} AND ${directMessages.receiverId} = ${userId2}) OR 
           (${directMessages.senderId} = ${userId2} AND ${directMessages.receiverId} = ${userId1})`
      )
      .orderBy(desc(directMessages.createdAt))
      .limit(limit);

    return messages.reverse(); // Reverse to show oldest first
  }

  async createDirectMessage(message: InsertDirectMessage): Promise<DirectMessageWithUser> {
    const [newMessage] = await db
      .insert(directMessages)
      .values(message)
      .returning();

    const [messageWithUsers] = await db
      .select({
        id: directMessages.id,
        senderId: directMessages.senderId,
        receiverId: directMessages.receiverId,
        content: directMessages.content,
        createdAt: directMessages.createdAt,
        sender: {
          id: sql<string>`sender.id`,
          email: sql<string>`sender.email`,
          firstName: sql<string>`sender.first_name`,
          lastName: sql<string>`sender.last_name`,
          profileImageUrl: sql<string>`sender.profile_image_url`,
          createdAt: sql<Date>`sender.created_at`,
          updatedAt: sql<Date>`sender.updated_at`,
        },
        receiver: {
          id: sql<string>`receiver.id`,
          email: sql<string>`receiver.email`,
          firstName: sql<string>`receiver.first_name`,
          lastName: sql<string>`receiver.last_name`,
          profileImageUrl: sql<string>`receiver.profile_image_url`,
          createdAt: sql<Date>`receiver.created_at`,
          updatedAt: sql<Date>`receiver.updated_at`,
        },
      })
      .from(directMessages)
      .innerJoin(users.as('sender'), eq(directMessages.senderId, sql`sender.id`))
      .innerJoin(users.as('receiver'), eq(directMessages.receiverId, sql`receiver.id`))
      .where(eq(directMessages.id, newMessage.id));

    return messageWithUsers;
  }
}

export const storage = new DatabaseStorage();
