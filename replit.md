# Overview

This is a Stable Canary Trading Bot - a Node.js application that monitors USDC/USDT price deviations on Solana and executes automated trades through the Recall Network API. The system features real-time price monitoring with EMA-based deviation analysis, automated trading when specific conditions are met, and a comprehensive web dashboard for monitoring and control.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Library**: Shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with custom CSS variables for theming
- **State Management**: TanStack Query for server state management
- **Routing**: Wouter for lightweight client-side routing
- **Type Safety**: Full TypeScript support with strict configuration

## Backend Architecture
- **Runtime**: Node.js with Express server
- **Language**: TypeScript with ES modules
- **API Structure**: RESTful endpoints for bot control, price data, and trading operations
- **Trading Logic**: Centralized in `TradingBotService` class with EMA-based deviation analysis
- **Error Handling**: Comprehensive try/catch blocks with 10-second HTTP timeouts
- **Logging**: Structured logging system with timestamps and different log levels

## Data Storage
- **Database**: PostgreSQL with Drizzle ORM for type-safe database operations
- **Connection**: Neon Database serverless PostgreSQL
- **Schema**: Well-defined tables for users, trades, price history, and bot configuration
- **In-Memory Fallback**: MemStorage class for development/testing without database dependency

## Trading Algorithm
- **Price Monitoring**: 30-second intervals checking USDC/USDT prices
- **Deviation Analysis**: Exponential Moving Average (EMA) with α=0.3 for smoothing
- **Trading Triggers**: Requires 3 consecutive cycles meeting threshold conditions
- **Thresholds**: USDT threshold of 0.003 and USDC threshold of 0.0015
- **Trade Execution**: $100 trade amounts with comprehensive transaction logging

## Authentication & Authorization
- **API Authentication**: Recall Network API key-based authentication
- **Environment Variables**: Secure credential storage for API keys and database URLs
- **Session Management**: Express session handling with PostgreSQL session store

# External Dependencies

## Third-Party APIs
- **Recall Network API**: Primary integration for Solana price data and trade execution
- **Solana Network**: Blockchain network for USDC/USDT token operations

## External Services
- **Neon Database**: Serverless PostgreSQL hosting
- **Solana RPC**: Blockchain data and transaction broadcasting

## Key Libraries
- **axios**: HTTP client for API communications with timeout handling
- **drizzle-orm**: Type-safe database ORM with PostgreSQL dialect
- **@radix-ui**: Headless UI components for accessible interface elements
- **@tanstack/react-query**: Server state synchronization and caching
- **tailwindcss**: Utility-first CSS framework
- **zod**: Runtime type validation and schema definition

## Development Tools
- **Vite**: Fast build tool and development server
- **TypeScript**: Static type checking and enhanced developer experience
- **ESBuild**: Fast JavaScript bundler for production builds
- **Replit Plugins**: Development environment integration and error handling