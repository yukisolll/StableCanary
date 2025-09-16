#!/usr/bin/env node

const axios = require('axios');
const fs = require('fs');
require('dotenv').config();

class StableCanaryBot {
  constructor() {
    this.RECALL_API_URL = process.env.RECALL_API_URL || '';
    this.RECALL_API_KEY = process.env.RECALL_API_KEY || '';
    this.USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    this.USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
    
    // EMA parameters
    this.alpha = 0.3;
    this.priceHistory = [];
    this.deviationHistory = { usdc: [], usdt: [] };
    this.emaHistory = { usdc: [], usdt: [] };
    this.consecutiveSignals = 0;
    this.lastTradeType = null;
    
    // Trading thresholds
    this.USDT_THRESHOLD = 0.003;
    this.USDC_THRESHOLD = 0.0015;
    this.CONSECUTIVE_REQUIRED = 3;
    this.TRADE_AMOUNT = 100;
    
    this.startTime = new Date();
    this.totalTrades = 0;
    this.lastCheck = null;
    
    if (!this.RECALL_API_URL || !this.RECALL_API_KEY) {
      console.error('❌ [ERROR] Missing required environment variables: RECALL_API_URL and RECALL_API_KEY');
      process.exit(1);
    }
    
    this.log('🚀 Stable Canary Bot starting up...');
    this.log(`📡 API URL: ${this.RECALL_API_URL}`);
  }
  
  log(message) {
    const timestamp = new Date().toISOString().split('T')[1].slice(0, 8);
    console.log(`[${timestamp}] ${message}`);
  }
  
  async fetchPrices() {
    try {
      const response = await axios.get(`${this.RECALL_API_URL}/api/price`, {
        timeout: 10000,
        headers: {
          'Authorization': `Bearer ${this.RECALL_API_KEY}`,
          'Content-Type': 'application/json'
        }
      });
      
      const data = response.data;
      
      // Extract USDC and USDT prices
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
      throw new Error(`Failed to fetch prices: ${error.message}`);
    }
  }
  
  calculateDeviation(price) {
    return Math.abs(price - 1);
  }
  
  calculateEMA(newValue, previousEMA) {
    if (previousEMA === null) {
      return newValue;
    }
    return this.alpha * newValue + (1 - this.alpha) * previousEMA;
  }
  
  updateEMA(usdcDeviation, usdtDeviation) {
    // Store raw deviations
    this.deviationHistory.usdc.push(usdcDeviation);
    this.deviationHistory.usdt.push(usdtDeviation);
    
    // Keep only last 10 values for history
    if (this.deviationHistory.usdc.length > 10) {
      this.deviationHistory.usdc.shift();
    }
    if (this.deviationHistory.usdt.length > 10) {
      this.deviationHistory.usdt.shift();
    }
    
    // Calculate EMA
    const lastUsdcEMA = this.emaHistory.usdc.length > 0 ? 
      this.emaHistory.usdc[this.emaHistory.usdc.length - 1] : null;
    const lastUsdtEMA = this.emaHistory.usdt.length > 0 ? 
      this.emaHistory.usdt[this.emaHistory.usdt.length - 1] : null;
    
    const usdcEMA = this.calculateEMA(usdcDeviation, lastUsdcEMA);
    const usdtEMA = this.calculateEMA(usdtDeviation, lastUsdtEMA);
    
    this.emaHistory.usdc.push(usdcEMA);
    this.emaHistory.usdt.push(usdtEMA);
    
    // Keep only last 10 EMA values
    if (this.emaHistory.usdc.length > 10) {
      this.emaHistory.usdc.shift();
    }
    if (this.emaHistory.usdt.length > 10) {
      this.emaHistory.usdt.shift();
    }
    
    return { usdcEMA, usdtEMA };
  }
  
  async executeTrade(fromToken, toToken, amount, reason) {
    try {
      this.log(`🔄 Executing trade: ${amount} ${fromToken} → ${toToken}`);
      this.log(`📝 Reason: ${reason}`);
      
      const response = await axios.post(`${this.RECALL_API_URL}/api/trade/execute`, {
        from: fromToken,
        to: toToken,
        amount: amount,
        reason: reason,
        timestamp: new Date().toISOString()
      }, {
        timeout: 10000,
        headers: {
          'Authorization': `Bearer ${this.RECALL_API_KEY}`,
          'Content-Type': 'application/json'
        }
      });
      
      this.totalTrades++;
      this.lastTradeType = `${fromToken}→${toToken}`;
      this.consecutiveSignals = 0; // Reset after trade
      
      this.log(`✅ Trade successful: ${JSON.stringify(response.data)}`);
      return response.data;
    } catch (error) {
      this.log(`❌ Trade failed: ${error.message}`);
      if (error.response) {
        this.log(`📊 Response data: ${JSON.stringify(error.response.data)}`);
      }
      throw error;
    }
  }
  
  checkTradingConditions(usdcEMA, usdtEMA, usdcPrice, usdtPrice) {
    const shouldTradeUsdtToUsdc = usdtEMA > this.USDT_THRESHOLD && usdcEMA < this.USDC_THRESHOLD;
    const shouldTradeUsdcToUsdt = usdcEMA > this.USDC_THRESHOLD && usdtEMA < this.USDT_THRESHOLD;
    
    let signal = null;
    let nextAction = 'MONITORING';
    
    if (shouldTradeUsdtToUsdc) {
      signal = 'USDT→USDC';
      nextAction = 'USDT → USDC';
      this.consecutiveSignals++;
    } else if (shouldTradeUsdcToUsdt) {
      signal = 'USDC→USDT';
      nextAction = 'USDC → USDT';
      this.consecutiveSignals++;
    } else {
      this.consecutiveSignals = 0;
    }
    
    this.log(`📊 USDC EMA: ${usdcEMA.toFixed(6)}, USDT EMA: ${usdtEMA.toFixed(6)}`);
    this.log(`🎯 Signal: ${signal || 'NONE'} (${this.consecutiveSignals}/${this.CONSECUTIVE_REQUIRED})`);
    
    return {
      signal: signal || 'MONITORING',
      consecutive: this.consecutiveSignals,
      nextAction,
      shouldTrade: this.consecutiveSignals >= this.CONSECUTIVE_REQUIRED,
      tradeType: signal
    };
  }
  
  async processIteration() {
    try {
      this.lastCheck = new Date();
      this.log('🔍 Fetching prices...');
      
      const prices = await this.fetchPrices();
      this.priceHistory.push(prices);
      
      // Keep only last 10 price records
      if (this.priceHistory.length > 10) {
        this.priceHistory.shift();
      }
      
      this.log(`💰 USDC: $${prices.usdc.toFixed(6)}, USDT: $${prices.usdt.toFixed(6)}`);
      
      // Calculate deviations
      const usdcDeviation = this.calculateDeviation(prices.usdc);
      const usdtDeviation = this.calculateDeviation(prices.usdt);
      
      this.log(`📈 Deviations - USDC: ${usdcDeviation.toFixed(6)}, USDT: ${usdtDeviation.toFixed(6)}`);
      
      // Update EMA
      const { usdcEMA, usdtEMA } = this.updateEMA(usdcDeviation, usdtDeviation);
      
      // Check trading conditions
      const tradingDecision = this.checkTradingConditions(usdcEMA, usdtEMA, prices.usdc, prices.usdt);
      
      // Execute trade if conditions are met
      if (tradingDecision.shouldTrade) {
        const reason = `${tradingDecision.tradeType} - USDT dev: ${usdtDeviation.toFixed(6)}, USDC dev: ${usdcDeviation.toFixed(6)} at ${new Date().toLocaleTimeString()}`;
        
        if (tradingDecision.tradeType === 'USDT→USDC') {
          await this.executeTrade('USDT', 'USDC', this.TRADE_AMOUNT, reason);
        } else if (tradingDecision.tradeType === 'USDC→USDT') {
          await this.executeTrade('USDC', 'USDT', this.TRADE_AMOUNT, reason);
        }
      }
      
    } catch (error) {
      this.log(`❌ Error in iteration: ${error.message}`);
    }
  }
  
  getStats() {
    const uptime = Math.floor((new Date() - this.startTime) / 1000);
    const uptimeFormatted = `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m ${uptime % 60}s`;
    
    return {
      uptime: uptimeFormatted,
      totalTrades: this.totalTrades,
      lastCheck: this.lastCheck ? `${Math.floor((new Date() - this.lastCheck) / 1000)}s ago` : 'Never',
      lastTradeType: this.lastTradeType || 'None',
      consecutiveSignals: this.consecutiveSignals,
      currentPrices: this.priceHistory.length > 0 ? this.priceHistory[this.priceHistory.length - 1] : null,
      currentEMA: {
        usdc: this.emaHistory.usdc.length > 0 ? this.emaHistory.usdc[this.emaHistory.usdc.length - 1] : null,
        usdt: this.emaHistory.usdt.length > 0 ? this.emaHistory.usdt[this.emaHistory.usdt.length - 1] : null
      }
    };
  }
  
  start() {
    this.log('⚡ Bot started - monitoring every 30 seconds');
    this.log(`🎯 Thresholds: USDT > ${this.USDT_THRESHOLD}, USDC < ${this.USDC_THRESHOLD}`);
    this.log(`🔄 Trade amount: ${this.TRADE_AMOUNT} tokens`);
    
    // Initial check
    this.processIteration();
    
    // Set up interval for 30 seconds
    setInterval(() => {
      this.processIteration();
    }, 30000);
    
    // Status report every 5 minutes
    setInterval(() => {
      const stats = this.getStats();
      this.log(`📊 Status: Uptime: ${stats.uptime}, Trades: ${stats.totalTrades}, Last check: ${stats.lastCheck}`);
    }, 300000);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down Stable Canary Bot...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down Stable Canary Bot...');
  process.exit(0);
});

// Start the bot
const bot = new StableCanaryBot();
bot.start();

// Export for potential use in other modules
module.exports = StableCanaryBot;
