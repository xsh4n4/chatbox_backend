# Overview

This is a real-time chat application built with a modern web stack featuring React frontend, Express.js backend, and PostgreSQL database. The app enables users to create and join chat rooms, send messages in real-time using WebSocket connections, and includes user authentication via OIDC system. The application follows a clean architecture with shared TypeScript schemas between client and server, and uses modern UI components for a polished user experience.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React with TypeScript using Vite for build tooling and development
- **UI Components**: Shadcn/ui component library built on Radix UI primitives for accessibility
- **Styling**: Tailwind CSS with custom design tokens and CSS variables for theming
- **State Management**: TanStack Query for server state management and caching
- **Routing**: Wouter for lightweight client-side routing
- **Real-time Communication**: Native WebSocket API for real-time messaging and typing indicators

## Backend Architecture
- **Framework**: Express.js with TypeScript for the REST API server
- **Authentication**: Passport.js with OpenID Connect strategy for Auth integration
- **Session Management**: Express sessions with PostgreSQL session store for persistence
- **WebSocket Server**: ws library for handling real-time connections and message broadcasting
- **API Design**: RESTful endpoints for CRUD operations with WebSocket events for real-time features

## Database Design
- **Database**: PostgreSQL with Neon serverless hosting
- **ORM**: Drizzle ORM for type-safe database operations and schema management
- **Schema Structure**:
  - Users table for authentication (mandatory for Auth)
  - Rooms table for chat room management
  - Messages table for chat history
  - Room members junction table for user-room relationships
  - Sessions table for session persistence (mandatory for Auth)

## Authentication & Authorization
- **Provider**: OIDC authentication system
- **Session Handling**: Server-side sessions with secure HTTP-only cookies
- **Authorization**: Route-level middleware for protecting authenticated endpoints
- **User Management**: Automatic user creation/updates through OIDC claims

## Real-time Features
- **Message Broadcasting**: WebSocket connections with room-based message distribution
- **Typing Indicators**: Real-time typing status with automatic timeout handling
- **Connection Management**: User presence tracking and automatic cleanup on disconnect
- **Message Delivery**: Instant message delivery with fallback to polling for message history

# External Dependencies

## Database Services
- **Neon Database**: Serverless PostgreSQL hosting with connection pooling
- **Drizzle Kit**: Database migration and schema management tooling

## Authentication Services
- **Auth**: OIDC provider for user authentication and authorization
- **OpenID Client**: OIDC protocol implementation for authentication flows

## Frontend Libraries
- **Radix UI**: Headless UI component primitives for accessibility
- **Tailwind CSS**: Utility-first CSS framework for styling
- **TanStack Query**: Data fetching and state management for server state
- **Wouter**: Minimalist routing library for single-page application navigation

## Backend Libraries
- **Passport.js**: Authentication middleware with OIDC strategy support
- **ws**: WebSocket library for real-time communication
- **bcryptjs**: Password hashing utility (for potential future use)
- **connect-pg-simple**: PostgreSQL session store for Express sessions

## Development Tools
- **Vite**: Frontend build tool with hot module replacement
- **TypeScript**: Type safety across frontend and backend
- **ESBuild**: Fast JavaScript bundler for production builds
- **Development**: Integration with development environment and deployment