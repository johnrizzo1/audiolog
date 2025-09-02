/**
 * Simple logger for AudioLog development
 * Provides consistent logging with timestamps and levels
 */

class Logger {
  constructor(module) {
    this.module = module;
    // Check if we're in Node.js or browser environment
    if (typeof process !== 'undefined' && process.argv) {
      this.isDev = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';
    } else if (typeof window !== 'undefined') {
      // In browser, check electronAPI first, then fallback to other indicators
      if (window.electronAPI && window.electronAPI.isDev) {
        this.isDev = window.electronAPI.isDev();
      } else {
        this.isDev = window.location.hostname === 'localhost' || 
                     window.location.hostname === '127.0.0.1' ||
                     window.location.search.includes('dev=true');
      }
    } else {
      this.isDev = false;
    }
  }

  formatMessage(level, message, ...args) {
    const timestamp = new Date().toISOString();
    const prefix = `[${timestamp}] [${level}] [${this.module}]`;
    return [prefix, message, ...args];
  }

  log(message, ...args) {
    console.log(...this.formatMessage('INFO', message, ...args));
  }

  info(message, ...args) {
    console.info(...this.formatMessage('INFO', message, ...args));
  }

  warn(message, ...args) {
    console.warn(...this.formatMessage('WARN', message, ...args));
  }

  error(message, ...args) {
    console.error(...this.formatMessage('ERROR', message, ...args));
  }

  debug(message, ...args) {
    if (this.isDev) {
      console.debug(...this.formatMessage('DEBUG', message, ...args));
    }
  }

  // Group related logs
  group(label) {
    if (this.isDev) {
      console.group(`[${this.module}] ${label}`);
    }
  }

  groupEnd() {
    if (this.isDev) {
      console.groupEnd();
    }
  }

  // Performance timing
  time(label) {
    if (this.isDev) {
      console.time(`[${this.module}] ${label}`);
    }
  }

  timeEnd(label) {
    if (this.isDev) {
      console.timeEnd(`[${this.module}] ${label}`);
    }
  }
}

// Factory function to create logger instances
function createLogger(module) {
  return new Logger(module);
}

// Export for both Node.js and browser environments
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createLogger };
} else {
  window.createLogger = createLogger;
}