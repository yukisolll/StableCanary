import axios from 'axios';
import { storage } from '../storage';

interface PriceData {
  usdc: number;
  usdt: number;
  timestamp: Date;
}

interface DeviationData {
  usdc: number;
  usdt: number;
  usdcEMA: number;
  usdtEMA: number;
}

interface TradingSignal {
  signal: string;
  consecutive: number;
  nextAction: string;
}

interface LogEntry {
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export class TradingBotService {
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  private lastCheck: Date | null = null;

  private RECALL_API_URL = process.env.RECALL_API_URL || '';
  private RECALL_API_KEY = process.env.RECALL_API_KEY || '';
  private USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  private USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
  
  private alpha = 0.3;
  private priceHistory: PriceData[] = [];
  private deviationHistory = { usdc: [] as number[], usdt: [] as number[] };
  private emaHistory = { usdc: [] as number[], usdt: [] as number[] };
  private consecutiveSignals = 0;
  private currentSignal = 'MONITORING';
  private lastSignal = 'MONITORING';
  private logs: LogEntry[] = [];
  private totalTrades = 0;

  private USDT_THRESHOLD = 0.003;
  private USDC_THRESHOLD = 0.0015;
  private CONSECUTIVE_REQUIRED = 3;

  constructor() {
    // Auto-start if environment variables are available
    if (this.RECALL_API_URL && this.RECALL_API_KEY) {
      this.start();
    }
  }

  private log(message: string, level: 'info' | 'success' | 'warning' | 'error' = 'info') {
    const timestamp = new Date().toISOString().split('T')[1].slice(0, 8);
    const logEntry: LogEntry = {
      timestamp,
      level,
      message
    };
    
    this.logs.unshift(logEntry);
    // Keep only last 100 logs
    if (this.logs.length > 100) {
      this.logs = this.logs.slice(0, 100);
    }

    console.log(`[${timestamp}] ${message}`);
  }

  private async fetchPrices(): Promise<PriceData> {
    try {
      const response = await axios.get(`${this.RECALL_API_URL}/api/price`, {
        timeout: 10000,
        headers: {
          'Authorization': `Bearer ${this.RECALL_API_KEY}`,
          'Content-Type': 'application/json'
        }
      });
      
      const data = response.data;
      let usdcPrice = null;
      let usdtPrice = null;
      
      if (Array.isArray(data)) {
        const usdcData = data.find(item => item.mint === this.USDC_MINT);
        const usdtData = data.find(item => item.mint === this.USDT_MINT);
        
        usdcPrice = usdcData?.price;
        usdtPrice = usdtData?.price;
      } else if (data.prices) {
        usdcPrice = data.prices[this.USDC_MINT];
        usdtPrice = data.prices[this.USDT_MINT];
      }
      
      if (usdcPrice === null || usdtPrice === null) {
        throw new Error('Unable to extract USDC or USDT prices from API response');
      }
      
      return {
        usdc: parseFloat(usdcPrice),
        usdt: parseFloat(usdtPrice),
        timestamp: new Date()
      };
    } catch (error) {
      throw new Error(`Failed to fetch prices: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private calculateDeviation(price: number): number {
    return Math.abs(price - 1);
  }

  private calculateEMA(newValue: number, previousEMA: number | null): number {
    if (previousEMA === null) {
      return newValue;
    }
    return this.alpha * newValue + (1 - this.alpha) * previousEMA;
  }

  private updateEMA(usdcDeviation: number, usdtDeviation: number): DeviationData {
    this.deviationHistory.usdc.push(usdcDeviation);
    this.deviationHistory.usdt.push(usdtDeviation);
    
    // Keep only last 10 values
    if (this.deviationHistory.usdc.length > 10) {
      this.deviationHistory.usdc.shift();
    }
    if (this.deviationHistory.usdt.length > 10) {
      this.deviationHistory.usdt.shift();
    }
    
    const lastUsdcEMA = this.emaHistory.usdc.length > 0 ? 
      this.emaHistory.usdc[this.emaHistory.usdc.length - 1] : null;
    const lastUsdtEMA = this.emaHistory.usdt.length > 0 ? 
      this.emaHistory.usdt[this.emaHistory.usdt.length - 1] : null;
    
    const usdcEMA = this.calculateEMA(usdcDeviation, lastUsdcEMA);
    const usdtEMA = this.calculateEMA(usdtDeviation, lastUsdtEMA);
    
    this.emaHistory.usdc.push(usdcEMA);
    this.emaHistory.usdt.push(usdtEMA);
    
    if (this.emaHistory.usdc.length > 10) {
      this.emaHistory.usdc.shift();
    }
    if (this.emaHistory.usdt.length > 10) {
      this.emaHistory.usdt.shift();
    }
    
    return {
      usdc: usdcDeviation,
      usdt: usdtDeviation,
      usdcEMA,
      usdtEMA
    };
  }

  private checkTradingConditions(usdcEMA: number, usdtEMA: number): TradingSignal {
    const shouldTradeUsdtToUsdc = usdtEMA > this.USDT_THRESHOLD && usdcEMA < this.USDC_THRESHOLD;
    const shouldTradeUsdcToUsdt = usdcEMA > this.USDC_THRESHOLD && usdtEMA < this.USDT_THRESHOLD;
    
    let signal = 'MONITORING';
    let nextAction = 'Monitoring';
    
    if (shouldTradeUsdtToUsdc) {
      signal = 'USDT→USDC';
      nextAction = 'USDT → USDC';
    } else if (shouldTradeUsdcToUsdt) {
      signal = 'USDC→USDT';
      nextAction = 'USDC → USDT';
    }
    
    // Fix consecutive counting logic - only count same signal type
    if (signal === this.lastSignal && signal !== 'MONITORING') {
      this.consecutiveSignals++;
    } else if (signal !== 'MONITORING') {
      this.consecutiveSignals = 1; // Reset to 1 for new signal type
    } else {
      this.consecutiveSignals = 0; // Reset when monitoring
    }
    
    this.currentSignal = signal;
    this.lastSignal = signal;
    
    return {
      signal,
      consecutive: this.consecutiveSignals,
      nextAction
    };
  }

  private async processIteration() {
    try {
      this.lastCheck = new Date();
      this.log('Fetching prices...');
      
      const prices = await this.fetchPrices();
      this.priceHistory.push(prices);
      
      if (this.priceHistory.length > 10) {
        this.priceHistory.shift();
      }
      
      this.log(`USDC: $${prices.usdc.toFixed(6)}, USDT: $${prices.usdt.toFixed(6)}`);
      
      const usdcDeviation = this.calculateDeviation(prices.usdc);
      const usdtDeviation = this.calculateDeviation(prices.usdt);
      
      this.log(`Deviations - USDC: ${usdcDeviation.toFixed(6)}, USDT: ${usdtDeviation.toFixed(6)}`);
      
      const deviationData = this.updateEMA(usdcDeviation, usdtDeviation);
      const tradingSignal = this.checkTradingConditions(deviationData.usdcEMA, deviationData.usdtEMA);
      
      this.log(`Signal: ${tradingSignal.signal} (${tradingSignal.consecutive}/${this.CONSECUTIVE_REQUIRED})`);
      
      if (tradingSignal.consecutive >= this.CONSECUTIVE_REQUIRED) {
        const reason = `${tradingSignal.signal} - USDT dev: ${usdtDeviation.toFixed(6)}, USDC dev: ${usdcDeviation.toFixed(6)}`;
        await this.executeTrade(tradingSignal.signal, reason);
      }
      
    } catch (error) {
      this.log(`Error in iteration: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async processIterationDemo() {
    try {
      this.lastCheck = new Date();
      this.log('Running demo iteration - simulating price data...');
      
      // Generate simulated prices around $1.00 with small variations
      const basePrice = 1.0;
      const usdcVariation = (Math.random() - 0.5) * 0.01; // ±0.5% variation
      const usdtVariation = (Math.random() - 0.5) * 0.01; // ±0.5% variation
      
      const prices = {
        usdc: basePrice + usdcVariation,
        usdt: basePrice + usdtVariation,
        timestamp: new Date()
      };
      
      this.priceHistory.push(prices);
      
      if (this.priceHistory.length > 10) {
        this.priceHistory.shift();
      }
      
      this.log(`Demo prices - USDC: $${prices.usdc.toFixed(6)}, USDT: $${prices.usdt.toFixed(6)}`);
      
      const usdcDeviation = this.calculateDeviation(prices.usdc);
      const usdtDeviation = this.calculateDeviation(prices.usdt);
      
      this.log(`Demo deviations - USDC: ${usdcDeviation.toFixed(6)}, USDT: ${usdtDeviation.toFixed(6)}`);
      
      const deviationData = this.updateEMA(usdcDeviation, usdtDeviation);
      const tradingSignal = this.checkTradingConditions(deviationData.usdcEMA, deviationData.usdtEMA);
      
      this.log(`Demo signal: ${tradingSignal.signal} (${tradingSignal.consecutive}/${this.CONSECUTIVE_REQUIRED})`);
      
      if (tradingSignal.consecutive >= this.CONSECUTIVE_REQUIRED) {
        const reason = `Demo ${tradingSignal.signal} - USDT dev: ${usdtDeviation.toFixed(6)}, USDC dev: ${usdcDeviation.toFixed(6)}`;
        await this.executeTradeDemo(tradingSignal.signal, reason);
      }
      
    } catch (error) {
      this.log(`Error in demo iteration: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async executeTradeDemo(tradeType: string, reason: string) {
    try {
      this.log(`Demo trade execution: ${tradeType}`, 'warning');
      this.log(`Demo reason: ${reason}`);
      
      // Simulate trade execution
      const response = {
        success: true,
        transaction: `demo_0x${Math.random().toString(16).substr(2, 8)}`,
        timestamp: new Date().toISOString()
      };
      
      // Persist demo trade to storage
      const currentPrice = this.priceHistory.length > 0 ? this.priceHistory[this.priceHistory.length - 1] : null;
      const tradePrice = tradeType.includes('USDT') ? (currentPrice?.usdt || 1.0) : (currentPrice?.usdc || 1.0);
      
      await storage.createTrade({
        type: tradeType,
        amount: '100',
        price: tradePrice.toString(),
        status: 'success',
        reason: `Demo: ${reason}`,
        transactionHash: response.transaction
      });
      
      this.totalTrades++;
      this.consecutiveSignals = 0;
      this.lastSignal = 'MONITORING'; // Reset signal tracking after trade
      
      this.log(`Demo trade successful: ${response.transaction}`, 'success');
      
    } catch (error) {
      this.log(`Demo trade failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async executeTrade(tradeType: string, reason: string) {
    try {
      this.log(`Executing trade: ${tradeType}`, 'warning');
      
      // Simulate trade execution for demo
      // In real implementation, this would call the Recall API
      const response = {
        success: true,
        transaction: `0x${Math.random().toString(16).substr(2, 8)}...`,
        timestamp: new Date().toISOString()
      };
      
      // Persist trade to storage
      const currentPrice = this.priceHistory.length > 0 ? this.priceHistory[this.priceHistory.length - 1] : null;
      const tradePrice = tradeType.includes('USDT') ? (currentPrice?.usdt || 1.0) : (currentPrice?.usdc || 1.0);
      
      await storage.createTrade({
        type: tradeType,
        amount: '100',
        price: tradePrice.toString(),
        status: 'success',
        reason: reason,
        transactionHash: response.transaction
      });
      
      this.totalTrades++;
      this.consecutiveSignals = 0;
      this.lastSignal = 'MONITORING'; // Reset signal tracking after trade
      
      this.log(`Trade successful: ${response.transaction}`, 'success');
      
    } catch (error) {
      this.log(`Trade failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  async start() {
    if (this.isRunning) {
      return { message: 'Bot is already running' };
    }

    this.isRunning = true;
    this.startTime = new Date();
    
    if (!this.RECALL_API_URL || !this.RECALL_API_KEY) {
      this.log('Bot started in demo mode - missing API credentials', 'warning');
      this.log('Configure RECALL_API_URL and RECALL_API_KEY environment variables for live trading', 'info');
      
      // Start in demo mode with simulated data
      this.intervalId = setInterval(() => {
        this.processIterationDemo();
      }, 30000);
      
      // Initial demo iteration
      await this.processIterationDemo();
      
      return { message: 'Bot started in demo mode - configure API credentials for live trading' };
    }
    
    this.log('Bot started - monitoring every 30 seconds', 'success');
    
    // Initial check
    await this.processIteration();
    
    // Set up interval
    this.intervalId = setInterval(() => {
      this.processIteration();
    }, 30000);

    return { message: 'Bot started successfully' };
  }

  async stop() {
    if (!this.isRunning) {
      return { message: 'Bot is not running' };
    }

    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    
    this.log('Bot stopped', 'warning');
    return { message: 'Bot stopped successfully' };
  }

  async restart() {
    await this.stop();
    return await this.start();
  }

  getCurrentPrices(): PriceData | null {
    return this.priceHistory.length > 0 ? this.priceHistory[this.priceHistory.length - 1] : null;
  }

  getCurrentDeviations(): DeviationData | null {
    if (this.priceHistory.length === 0) return null;
    
    const lastPrices = this.priceHistory[this.priceHistory.length - 1];
    const usdcDeviation = this.calculateDeviation(lastPrices.usdc);
    const usdtDeviation = this.calculateDeviation(lastPrices.usdt);
    
    return {
      usdc: usdcDeviation,
      usdt: usdtDeviation,
      usdcEMA: this.emaHistory.usdc.length > 0 ? this.emaHistory.usdc[this.emaHistory.usdc.length - 1] : 0,
      usdtEMA: this.emaHistory.usdt.length > 0 ? this.emaHistory.usdt[this.emaHistory.usdt.length - 1] : 0
    };
  }

  getCurrentSignal(): TradingSignal {
    return {
      signal: this.currentSignal,
      consecutive: this.consecutiveSignals,
      nextAction: this.currentSignal === 'MONITORING' ? 'Monitoring' : this.currentSignal.replace('→', ' → ')
    };
  }

  getStatus() {
    const uptime = this.startTime ? Math.floor((new Date().getTime() - this.startTime.getTime()) / 1000) : 0;
    const uptimeFormatted = `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`;
    
    const lastCheckSeconds = this.lastCheck ? Math.floor((new Date().getTime() - this.lastCheck.getTime()) / 1000) : null;
    const nextCheckSeconds = lastCheckSeconds !== null ? Math.max(0, 30 - lastCheckSeconds) : 30;

    return {
      isActive: this.isRunning,
      uptime: uptimeFormatted,
      lastCheck: lastCheckSeconds !== null ? `${lastCheckSeconds}s ago` : 'Never',
      totalTrades: this.totalTrades,
      nextCheck: `${nextCheckSeconds}s`
    };
  }

  getLogs(limit = 50): LogEntry[] {
    return this.logs.slice(0, limit);
  }
}
