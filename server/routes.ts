import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { TradingBotService } from "./services/trading-bot";
import { z } from "zod";

const botService = new TradingBotService();

export async function registerRoutes(app: Express): Promise<Server> {
  // Bot control endpoints
  app.post("/api/bot/control", async (req, res) => {
    try {
      const { action } = req.body;
      
      if (!['start', 'stop', 'restart'].includes(action)) {
        return res.status(400).json({ error: 'Invalid action' });
      }
      
      let result;
      switch (action) {
        case 'start':
          result = await botService.start();
          break;
        case 'stop':
          result = await botService.stop();
          break;
        case 'restart':
          result = await botService.restart();
          break;
      }
      
      res.json({ success: true, ...result });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get current prices
  app.get("/api/bot/prices", async (req, res) => {
    try {
      const prices = botService.getCurrentPrices();
      res.json(prices);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get deviations and EMA
  app.get("/api/bot/deviations", async (req, res) => {
    try {
      const deviations = botService.getCurrentDeviations();
      res.json(deviations);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get trading signal
  app.get("/api/bot/signal", async (req, res) => {
    try {
      const signal = botService.getCurrentSignal();
      res.json(signal);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get bot status
  app.get("/api/bot/status", async (req, res) => {
    try {
      const status = botService.getStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get recent trades
  app.get("/api/bot/trades", async (req, res) => {
    try {
      const trades = await storage.getRecentTrades(20);
      res.json(trades);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Get system logs
  app.get("/api/bot/logs", async (req, res) => {
    try {
      const logs = botService.getLogs(50);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
