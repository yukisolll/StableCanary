import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, decimal, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const trades = pgTable("trades", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  type: text("type").notNull(), // USDT→USDC or USDC→USDT
  amount: decimal("amount", { precision: 18, scale: 8 }).notNull(),
  price: decimal("price", { precision: 18, scale: 8 }).notNull(),
  status: text("status").notNull().default('pending'), // pending, success, failed
  reason: text("reason").notNull(),
  transactionHash: text("transaction_hash"),
});

export const priceHistory = pgTable("price_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  usdcPrice: decimal("usdc_price", { precision: 18, scale: 8 }).notNull(),
  usdtPrice: decimal("usdt_price", { precision: 18, scale: 8 }).notNull(),
  usdcDeviation: decimal("usdc_deviation", { precision: 18, scale: 8 }).notNull(),
  usdtDeviation: decimal("usdt_deviation", { precision: 18, scale: 8 }).notNull(),
  usdcEMA: decimal("usdc_ema", { precision: 18, scale: 8 }),
  usdtEMA: decimal("usdt_ema", { precision: 18, scale: 8 }),
});

export const botConfig = pgTable("bot_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  checkInterval: integer("check_interval").notNull().default(30), // seconds
  usdtThreshold: decimal("usdt_threshold", { precision: 18, scale: 8 }).notNull().default('0.003'),
  usdcThreshold: decimal("usdc_threshold", { precision: 18, scale: 8 }).notNull().default('0.0015'),
  tradeAmount: decimal("trade_amount", { precision: 18, scale: 8 }).notNull().default('100'),
  consecutiveRequired: integer("consecutive_required").notNull().default(3),
  emaAlpha: decimal("ema_alpha", { precision: 18, scale: 8 }).notNull().default('0.3'),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertTradeSchema = createInsertSchema(trades).omit({
  id: true,
  timestamp: true,
});

export const insertPriceHistorySchema = createInsertSchema(priceHistory).omit({
  id: true,
  timestamp: true,
});

export const insertBotConfigSchema = createInsertSchema(botConfig).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type Trade = typeof trades.$inferSelect;

export type InsertPriceHistory = z.infer<typeof insertPriceHistorySchema>;
export type PriceHistory = typeof priceHistory.$inferSelect;

export type InsertBotConfig = z.infer<typeof insertBotConfigSchema>;
export type BotConfig = typeof botConfig.$inferSelect;
