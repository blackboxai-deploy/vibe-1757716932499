'use client';

import { useState, useEffect, useCallback } from 'react';
import { Message, ChatRoom } from '@/lib/types';
import { mockRooms, mockMessages, mockUsers, generateMessageId, getRandomAutoResponse } from '@/lib/mockData';
import { useAuth } from './useAuth';

const STORAGE_KEYS = {
  MESSAGES: 'chat_app_messages',
  ROOMS: 'chat_app_rooms',
  TYPING: 'chat_app_typing'
};

export const useChat = () => {
  const { user } = useAuth();
  const [currentRoom, setCurrentRoom] = useState<string>('general');
  const [rooms, setRooms] = useState<ChatRoom[]>(mockRooms);
  const [messages, setMessages] = useState<Record<string, Message[]>>(mockMessages);
  const [typingUsers, setTypingUsers] = useState<Record<string, string[]>>({});
  const [searchQuery, setSearchQuery] = useState('');

  // Load data from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedMessages = localStorage.getItem(STORAGE_KEYS.MESSAGES);
        const storedRooms = localStorage.getItem(STORAGE_KEYS.ROOMS);
        
        if (storedMessages) {
          const parsedMessages = JSON.parse(storedMessages);
          // Convert timestamp strings back to Date objects
          Object.keys(parsedMessages).forEach(roomId => {
            parsedMessages[roomId] = parsedMessages[roomId].map((msg: any) => ({
              ...msg,
              timestamp: new Date(msg.timestamp)
            }));
          });
          setMessages(parsedMessages);
        }
        
        if (storedRooms) {
          const parsedRooms = JSON.parse(storedRooms);
          setRooms(parsedRooms.map((room: any) => ({
            ...room,
            createdAt: new Date(room.createdAt)
          })));
        }
      } catch (error) {
        console.error('Error loading chat data:', error);
      }
    }
  }, []);

  // Save data to localStorage when it changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEYS.MESSAGES, JSON.stringify(messages));
        localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(rooms));
      } catch (error) {
        console.error('Error saving chat data:', error);
      }
    }
  }, [messages, rooms]);

  const sendMessage = useCallback((content: string, type: Message['type'] = 'text') => {
    if (!user || !currentRoom || !content.trim()) return;

    const newMessage: Message = {
      id: generateMessageId(),
      content: content.trim(),
      userId: user.id,
      chatRoomId: currentRoom,
      timestamp: new Date(),
      type,
      status: 'sent',
      reactions: []
    };

    setMessages(prev => ({
      ...prev,
      [currentRoom]: [...(prev[currentRoom] || []), newMessage]
    }));

    // Update room's last message and clear unread count for current user
    setRooms(prev => prev.map(room => 
      room.id === currentRoom 
        ? { ...room, lastMessage: newMessage, unreadCount: 0 }
        : room
    ));

    // Simulate auto-response after a delay (only in general room)
    if (currentRoom === 'general') {
      setTimeout(() => {
        const autoResponseMessage: Message = {
          id: generateMessageId(),
          content: getRandomAutoResponse(),
          userId: mockUsers[Math.floor(Math.random() * mockUsers.length)].id,
          chatRoomId: currentRoom,
          timestamp: new Date(),
          type: 'text',
          status: 'sent',
          reactions: []
        };

        setMessages(prev => ({
          ...prev,
          [currentRoom]: [...(prev[currentRoom] || []), autoResponseMessage]
        }));
      }, 1000 + Math.random() * 3000); // Random delay between 1-4 seconds
    }
  }, [user, currentRoom]);

  const joinRoom = useCallback((roomId: string) => {
    setCurrentRoom(roomId);
    
    // Mark messages as read
    setRooms(prev => prev.map(room => 
      room.id === roomId 
        ? { ...room, unreadCount: 0 }
        : room
    ));
  }, []);

  const addReaction = useCallback((messageId: string, emoji: string) => {
    if (!user) return;

    setMessages(prev => {
      const newMessages = { ...prev };
      Object.keys(newMessages).forEach(roomId => {
        newMessages[roomId] = newMessages[roomId].map(msg => {
          if (msg.id === messageId) {
            const reactions = msg.reactions || [];
            const existingReaction = reactions.find(r => r.userId === user.id && r.emoji === emoji);
            
            if (existingReaction) {
              // Remove reaction
              return {
                ...msg,
                reactions: reactions.filter(r => !(r.userId === user.id && r.emoji === emoji))
              };
            } else {
              // Add reaction
              return {
                ...msg,
                reactions: [...reactions, { emoji, userId: user.id, timestamp: new Date() }]
              };
            }
          }
          return msg;
        });
      });
      return newMessages;
    });
  }, [user]);

  const setTyping = useCallback((roomId: string, isTyping: boolean) => {
    if (!user) return;

    setTypingUsers(prev => {
      const roomTyping = prev[roomId] || [];
      if (isTyping) {
        return {
          ...prev,
          [roomId]: roomTyping.includes(user.id) ? roomTyping : [...roomTyping, user.id]
        };
      } else {
        return {
          ...prev,
          [roomId]: roomTyping.filter(id => id !== user.id)
        };
      }
    });

    // Clear typing indicator after 3 seconds
    if (isTyping) {
      setTimeout(() => {
        setTypingUsers(prev => ({
          ...prev,
          [roomId]: (prev[roomId] || []).filter(id => id !== user.id)
        }));
      }, 3000);
    }
  }, [user]);

  const searchMessages = useCallback((query: string): Message[] => {
    if (!query.trim()) return [];

    const allMessages: Message[] = [];
    Object.values(messages).forEach(roomMessages => {
      allMessages.push(...roomMessages);
    });

    return allMessages.filter(msg => 
      msg.content.toLowerCase().includes(query.toLowerCase()) ||
      mockUsers.find(u => u.id === msg.userId)?.displayName.toLowerCase().includes(query.toLowerCase())
    ).sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }, [messages]);

  const getCurrentRoomMessages = useCallback(() => {
    return currentRoom ? (messages[currentRoom] || []) : [];
  }, [messages, currentRoom]);

  const getCurrentRoom = useCallback(() => {
    return rooms.find(room => room.id === currentRoom);
  }, [rooms, currentRoom]);

  const getTypingUsers = useCallback((roomId: string) => {
    const typingUserIds = typingUsers[roomId] || [];
    return mockUsers.filter(u => typingUserIds.includes(u.id) && u.id !== user?.id);
  }, [typingUsers, user]);

  return {
    currentRoom,
    rooms,
    messages: getCurrentRoomMessages(),
    allMessages: messages,
    users: mockUsers,
    isTyping: typingUsers,
    searchQuery,
    sendMessage,
    joinRoom,
    addReaction,
    setTyping,
    searchMessages,
    setSearchQuery,
    getCurrentRoom,
    getTypingUsers
  };
};