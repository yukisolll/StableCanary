import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Activity, 
  Bot, 
  TrendingUp, 
  TrendingDown, 
  RefreshCw, 
  Play, 
  Square,
  Zap,
  Clock,
  Target,
  DollarSign
} from "lucide-react";
import { cn } from "@/lib/utils";

interface PriceData {
  usdc: number;
  usdt: number;
  timestamp: string;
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

interface Trade {
  id: string;
  timestamp: string;
  type: string;
  amount: number;
  price: number;
  status: string;
  reason: string;
}

interface BotStatus {
  isActive: boolean;
  uptime: string;
  lastCheck: string;
  totalTrades: number;
  nextCheck: string;
}

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
}

export default function TradingDashboard() {
  const { data: priceData, isLoading: priceLoading } = useQuery<PriceData>({
    queryKey: ["/api/bot/prices"],
    refetchInterval: 5000,
  });

  const { data: deviationData, isLoading: deviationLoading } = useQuery<DeviationData>({
    queryKey: ["/api/bot/deviations"],
    refetchInterval: 5000,
  });

  const { data: tradingSignal, isLoading: signalLoading } = useQuery<TradingSignal>({
    queryKey: ["/api/bot/signal"],
    refetchInterval: 5000,
  });

  const { data: botStatus, isLoading: statusLoading } = useQuery<BotStatus>({
    queryKey: ["/api/bot/status"],
    refetchInterval: 2000,
  });

  const { data: recentTrades, isLoading: tradesLoading } = useQuery<Trade[]>({
    queryKey: ["/api/bot/trades"],
    refetchInterval: 10000,
  });

  const { data: logs, isLoading: logsLoading } = useQuery<LogEntry[]>({
    queryKey: ["/api/bot/logs"],
    refetchInterval: 3000,
  });

  const handleBotControl = async (action: 'start' | 'stop' | 'restart') => {
    try {
      const response = await fetch(`/api/bot/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (response.ok) {
        // Refetch status after control action
        window.location.reload();
      }
    } catch (error) {
      console.error('Bot control error:', error);
    }
  };

  const getSignalColor = (signal: string) => {
    switch (signal) {
      case 'USDT→USDC': return 'bg-red-500/10 text-red-500';
      case 'USDC→USDT': return 'bg-green-500/10 text-green-500';
      default: return 'bg-yellow-500/10 text-yellow-500';
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <div className="w-64 bg-card border-r border-border flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-border">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
              <Bot className="h-4 w-4 text-accent-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-foreground">Stable Canary</h1>
              <p className="text-xs text-muted-foreground">Trading Bot v1.0</p>
            </div>
          </div>
        </div>

        {/* Bot Status */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-foreground">Bot Status</h3>
            <span className={cn(
              "flex items-center text-sm",
              botStatus?.isActive ? "text-accent" : "text-destructive"
            )}>
              <span className={cn(
                "inline-block w-2 h-2 rounded-full mr-2",
                botStatus?.isActive 
                  ? "bg-accent animate-pulse" 
                  : "bg-destructive"
              )}></span>
              {botStatus?.isActive ? 'Active' : 'Stopped'}
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Uptime</span>
              <span className="text-foreground font-mono">
                {statusLoading ? '...' : (botStatus?.uptime || '0h 0m')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Last Check</span>
              <span className="text-foreground font-mono">
                {statusLoading ? '...' : (botStatus?.lastCheck || 'Never')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Trades</span>
              <span className="text-foreground font-mono">
                {statusLoading ? '...' : (botStatus?.totalTrades || 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4">
          <ul className="space-y-2">
            <li>
              <div className="flex items-center space-x-3 px-3 py-2 rounded-md bg-secondary text-secondary-foreground">
                <TrendingUp className="w-4 h-4" />
                <span className="text-sm">Dashboard</span>
              </div>
            </li>
          </ul>
        </nav>

        {/* API Status */}
        <div className="p-4 border-t border-border">
          <h3 className="text-xs font-medium text-muted-foreground mb-2">API Connection</h3>
          <div className="flex items-center space-x-2">
            <span className="inline-block w-2 h-2 rounded-full bg-accent animate-pulse"></span>
            <span className="text-xs text-foreground">Connected</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">recall.network</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        {/* Header Bar */}
        <div className="bg-card border-b border-border p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-foreground">Trading Dashboard</h2>
              <p className="text-muted-foreground">Monitor USDC/USDT price deviations and automated trading</p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Next Check In</p>
                <p className="text-lg font-mono text-foreground">
                  {statusLoading ? '...' : (botStatus?.nextCheck || '30s')}
                </p>
              </div>
              <Button 
                variant="secondary" 
                size="sm"
                onClick={() => window.location.reload()}
                data-testid="button-refresh"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>
          </div>
        </div>

        {/* Main Dashboard Grid */}
        <div className="p-6 space-y-6">
          {/* Price Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* USDC Price Card */}
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-muted-foreground">USDC Price</h3>
                  <Badge variant="secondary" className="bg-accent/10 text-accent">Live</Badge>
                </div>
                <div className="space-y-2">
                  <p className="text-2xl font-bold font-mono text-foreground" data-testid="text-usdc-price">
                    {priceLoading ? '...' : `$${priceData?.usdc.toFixed(4) || '0.0000'}`}
                  </p>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-muted-foreground">Deviation:</span>
                    <span className="text-sm font-mono text-accent" data-testid="text-usdc-deviation">
                      {deviationLoading ? '...' : deviationData?.usdc.toFixed(6) || '0.000000'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* USDT Price Card */}
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-muted-foreground">USDT Price</h3>
                  <Badge variant="secondary" className="bg-accent/10 text-accent">Live</Badge>
                </div>
                <div className="space-y-2">
                  <p className="text-2xl font-bold font-mono text-foreground" data-testid="text-usdt-price">
                    {priceLoading ? '...' : `$${priceData?.usdt.toFixed(4) || '0.0000'}`}
                  </p>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-muted-foreground">Deviation:</span>
                    <span className="text-sm font-mono text-destructive" data-testid="text-usdt-deviation">
                      {deviationLoading ? '...' : deviationData?.usdt.toFixed(6) || '0.000000'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* EMA Deviation Card */}
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-muted-foreground">EMA Deviation</h3>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs text-muted-foreground">USDC EMA</p>
                    <p className="text-lg font-mono text-accent" data-testid="text-usdc-ema">
                      {deviationLoading ? '...' : deviationData?.usdcEMA.toFixed(6) || '0.000000'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">USDT EMA</p>
                    <p className="text-lg font-mono text-destructive" data-testid="text-usdt-ema">
                      {deviationLoading ? '...' : deviationData?.usdtEMA.toFixed(6) || '0.000000'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Trading Signal Card */}
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-muted-foreground">Trading Signal</h3>
                  <span className="inline-block w-2 h-2 rounded-full bg-yellow-500"></span>
                </div>
                <div className="space-y-2">
                  <Badge className={getSignalColor(tradingSignal?.signal || 'MONITORING')} data-testid="text-trading-signal">
                    {signalLoading ? '...' : (tradingSignal?.signal || 'MONITORING')}
                  </Badge>
                  <p className="text-xs text-muted-foreground" data-testid="text-consecutive-signals">
                    {signalLoading ? '...' : `${tradingSignal?.consecutive || 0}/3 consecutive signals`}
                  </p>
                  <p className="text-xs text-muted-foreground" data-testid="text-next-action">
                    {signalLoading ? '...' : `Next: ${tradingSignal?.nextAction || 'Monitoring'}`}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Trades and Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Trades */}
            <div className="lg:col-span-2">
              <Card>
                <CardContent className="p-0">
                  <div className="p-6 border-b border-border">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-foreground">Recent Trades</h3>
                      <Button variant="ghost" size="sm" data-testid="button-view-all-trades">
                        View All
                      </Button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    {tradesLoading ? (
                      <div className="p-6 text-center text-muted-foreground">Loading trades...</div>
                    ) : !recentTrades || recentTrades.length === 0 ? (
                      <div className="p-6 text-center text-muted-foreground">No trades executed yet</div>
                    ) : (
                      <table className="w-full text-sm">
                        <thead className="border-b border-border">
                          <tr className="text-muted-foreground">
                            <th className="text-left p-4">Time</th>
                            <th className="text-left p-4">Type</th>
                            <th className="text-left p-4">Amount</th>
                            <th className="text-left p-4">Price</th>
                            <th className="text-left p-4">Status</th>
                            <th className="text-left p-4">Reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentTrades.map((trade) => (
                            <tr key={trade.id} className="border-b border-border hover:bg-muted/20" data-testid={`row-trade-${trade.id}`}>
                              <td className="p-4 font-mono text-muted-foreground">
                                {new Date(trade.timestamp).toLocaleTimeString()}
                              </td>
                              <td className="p-4">
                                <Badge className={getSignalColor(trade.type)}>
                                  {trade.type}
                                </Badge>
                              </td>
                              <td className="p-4 font-mono">{trade.amount}</td>
                              <td className="p-4 font-mono">${typeof trade.price === 'number' ? trade.price.toFixed(4) : parseFloat(trade.price).toFixed(4)}</td>
                              <td className="p-4">
                                <Badge variant={trade.status === 'Success' ? 'default' : 'destructive'}>
                                  {trade.status}
                                </Badge>
                              </td>
                              <td className="p-4 text-xs text-muted-foreground">{trade.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* System Logs */}
            <Card>
              <CardContent className="p-0">
                <div className="p-6 border-b border-border">
                  <h3 className="text-lg font-semibold text-foreground">System Logs</h3>
                </div>
                <div className="p-4 h-80 overflow-y-auto font-mono text-xs space-y-2">
                  {logsLoading ? (
                    <div className="text-center text-muted-foreground">Loading logs...</div>
                  ) : !logs || logs.length === 0 ? (
                    <div className="text-center text-muted-foreground">No logs available</div>
                  ) : (
                    logs.map((log, index) => (
                      <div 
                        key={index} 
                        className={cn(
                          "text-muted-foreground",
                          log.level === 'error' && "text-destructive",
                          log.level === 'success' && "text-accent",
                          log.level === 'warning' && "text-yellow-500"
                        )}
                        data-testid={`log-entry-${index}`}
                      >
                        <span className="text-accent">[{log.timestamp}]</span> {log.message}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Bot Configuration */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-foreground">Bot Configuration</h3>
                <div className="flex space-x-2">
                  <Button 
                    variant="destructive" 
                    size="sm"
                    onClick={() => handleBotControl('stop')}
                    disabled={!botStatus?.isActive}
                    data-testid="button-stop-bot"
                  >
                    <Square className="h-4 w-4 mr-2" />
                    Stop Bot
                  </Button>
                  <Button 
                    variant="default" 
                    size="sm"
                    className="bg-accent hover:bg-accent/80 text-accent-foreground"
                    onClick={() => handleBotControl(botStatus?.isActive ? 'restart' : 'start')}
                    data-testid="button-start-restart-bot"
                  >
                    <Play className="h-4 w-4 mr-2" />
                    {botStatus?.isActive ? 'Restart Bot' : 'Start Bot'}
                  </Button>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">Check Interval</label>
                  <div className="bg-input border border-border rounded-md px-3 py-2">
                    <span className="font-mono text-foreground">30s</span>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">USDT Threshold</label>
                  <div className="bg-input border border-border rounded-md px-3 py-2">
                    <span className="font-mono text-foreground">0.003</span>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">USDC Threshold</label>
                  <div className="bg-input border border-border rounded-md px-3 py-2">
                    <span className="font-mono text-foreground">0.0015</span>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">Trade Amount</label>
                  <div className="bg-input border border-border rounded-md px-3 py-2">
                    <span className="font-mono text-foreground">100</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
