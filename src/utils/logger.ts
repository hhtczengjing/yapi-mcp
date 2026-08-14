import fs from "fs";
import path from "path";
import os from "os";

export type LogLevel = "trace" | "debug" | "info" | "warn" | "error";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, any>;
}

class Logger {
  private logDir: string;
  private currentLogFile: string;
  private logLevel: LogLevel;
  private levelPriority = {
    trace: 0,
    debug: 1,
    info: 2,
    warn: 3,
    error: 4,
  };
  private lastCleanupTime: number = 0;
  private cleanupIntervalMs: number = 3600000; // 1 hour
  private writeQueue: string[] = [];
  private isWriting: boolean = false;

  constructor(logLevel: LogLevel = "info") {
    this.logLevel = logLevel;
    this.logDir = path.join(os.homedir(), ".yapi", "logs");
    this.currentLogFile = this.getLogFilePath();
    this.ensureLogDir();
  }

  private getLogFilePath(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const date = String(now.getDate()).padStart(2, "0");
    const dateStr = `${year}-${month}-${date}`;
    return path.join(this.logDir, `${dateStr}.log`);
  }

  private ensureLogDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private formatLog(entry: LogEntry): string {
    const levelStr = entry.level.toUpperCase().padEnd(5);
    const message = `${entry.timestamp} [${levelStr}] ${entry.message}`;

    if (entry.context && Object.keys(entry.context).length > 0) {
      return message + "\n" + JSON.stringify(entry.context, null, 2);
    }

    return message;
  }

  private cleanupOldLogs(): void {
    const now = Date.now();
    // Only cleanup every hour to avoid excessive file operations
    if (now - this.lastCleanupTime < this.cleanupIntervalMs) {
      return;
    }
    this.lastCleanupTime = now;

    // Run cleanup in background without blocking
    setImmediate(() => {
      try {
        const files = fs.readdirSync(this.logDir);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        files.forEach((file) => {
          if (!file.endsWith(".log")) return;

          const filePath = path.join(this.logDir, file);
          const stat = fs.statSync(filePath);

          // Delete files older than 7 days
          if (stat.mtime < sevenDaysAgo) {
            try {
              fs.unlinkSync(filePath);
            } catch (error) {
              // Silently ignore deletion errors
            }
          }
        });
      } catch (error) {
        // Silently ignore cleanup errors
      }
    });
  }

  private async flushWriteQueue(): Promise<void> {
    if (this.isWriting || this.writeQueue.length === 0) {
      return;
    }

    this.isWriting = true;

    try {
      const logsToWrite = this.writeQueue.splice(0);
      const logContent = logsToWrite.join("\n") + "\n";

      // Check if log file changed (date change)
      const newLogFile = this.getLogFilePath();
      if (newLogFile !== this.currentLogFile) {
        this.currentLogFile = newLogFile;
      }

      // Use promise-based append
      await fs.promises.appendFile(this.currentLogFile, logContent);
    } catch (error) {
      console.error("Failed to write log file:", error);
    } finally {
      this.isWriting = false;

      // Continue flushing if more logs were queued
      if (this.writeQueue.length > 0) {
        setImmediate(() => this.flushWriteQueue());
      }
    }
  }

  private write(entry: LogEntry): void {
    const formattedLog = this.formatLog(entry);

    // Add to queue
    this.writeQueue.push(formattedLog);

    // Start async flush (non-blocking)
    setImmediate(() => this.flushWriteQueue());

    // 同时输出到控制台（如果日志级别足够）
    if (this.levelPriority[entry.level] >= this.levelPriority[this.logLevel]) {
      const consoleMethod =
        entry.level === "error"
          ? console.error
          : entry.level === "warn"
            ? console.warn
            : console.log;
      consoleMethod(formattedLog);
    }

    // Cleanup old logs (throttled, background)
    this.cleanupOldLogs();
  }

  setLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  trace(message: string, context?: Record<string, any>): void {
    this.write({
      timestamp: new Date().toISOString(),
      level: "trace",
      message,
      context,
    });
  }

  debug(message: string, context?: Record<string, any>): void {
    this.write({
      timestamp: new Date().toISOString(),
      level: "debug",
      message,
      context,
    });
  }

  info(message: string, context?: Record<string, any>): void {
    this.write({
      timestamp: new Date().toISOString(),
      level: "info",
      message,
      context,
    });
  }

  warn(message: string, context?: Record<string, any>): void {
    this.write({
      timestamp: new Date().toISOString(),
      level: "warn",
      message,
      context,
    });
  }

  error(message: string, context?: Record<string, any>): void {
    this.write({
      timestamp: new Date().toISOString(),
      level: "error",
      message,
      context,
    });
  }

  getLogDir(): string {
    return this.logDir;
  }

  getCurrentLogFile(): string {
    return this.currentLogFile;
  }

  // Graceful shutdown: flush remaining logs
  async shutdown(): Promise<void> {
    while (this.isWriting || this.writeQueue.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      await this.flushWriteQueue();
    }
  }
}

// 全局单例
let globalLogger: Logger;

export function getLogger(logLevel?: LogLevel): Logger {
  if (!globalLogger) {
    globalLogger = new Logger(logLevel || "info");
  }
  if (logLevel) {
    globalLogger.setLevel(logLevel);
  }
  return globalLogger;
}

export default getLogger();
