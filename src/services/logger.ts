import fs from 'node:fs';
import path from 'node:path';
import { pino } from 'pino';
import { XDGPaths } from '../utils/xdgPaths.js';

const logDir = XDGPaths.getAppLogDir('bktide');
fs.mkdirSync(logDir, { recursive: true });

const logFile = path.join(logDir, 'cli.log');

// Start a new file once this one gets big, keeping one old one. Another bktide
// that's still running just finishes writing to the old file.
const MAX_LOG_BYTES = 10 * 1024 * 1024;
try {
  if (fs.statSync(logFile).size > MAX_LOG_BYTES) {
    fs.renameSync(logFile, `${logFile}.1`);
  }
} catch {
  // No log yet, or it can't be moved. Neither should stop the command.
}

const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

/** The value of --log-level, or undefined when it's missing or not a known level. */
function logLevelFlag(argv: string[]): string | undefined {
  const index = argv.findIndex(arg => arg === '--log-level' || arg.startsWith('--log-level='));
  if (index === -1) return undefined;
  const value = argv[index].includes('=') ? argv[index].split('=')[1] : argv[index + 1];
  return LOG_LEVELS.includes(value) ? value : undefined;
}

// Check for the level flags early, before Commander parses options.
// Pino transports filter at initialization time (worker threads with immutable config),
// so we need to know the level before creating the logger.
const debugFlagPresent = process.argv.some(arg => arg === '--debug' || arg === '-d');
const effectiveLevel = debugFlagPresent
  ? 'debug'
  : (logLevelFlag(process.argv) || process.env.LOG_LEVEL || 'info');

export const logger = pino(
  {
    level: effectiveLevel,
    customLevels: {
      console: 80
    },
    transport: {
      targets: [
        // Direct console output (no pretty formatting)
        {
          target: 'pino-pretty',
          level: 'console',
          options: {
            colorize: false,
            useOnlyCustomProps: true,
            sync: true,
            minimumLevel: 'console',
            ignore: 'level,time,pid,hostname',
            errorProps: 'err,error,stack,message,code,details'
          }
        },
        // Debug output with pretty formatting (to stderr)
        {
          target: 'pino-pretty',
          level: effectiveLevel,  // Only show when --debug, --log-level or LOG_LEVEL enables it
          options: {
            destination: 2,  // stderr - keeps debug separate from stdout for JSON/Alfred
            colorize: true,
            sync: true,
            translateTime: 'HH:MM:ss.l',
            ignore: 'time,pid,hostname',
            errorProps: 'err,error,stack,message,code,details'
          }
        },
        // JSON file output for detailed logging. Must have the same level as the
        // stderr target: with dedupe, a message only goes to the targets with the
        // highest level that accepts it, so a lower level here gets nothing.
        {
          target: 'pino/file',
          level: effectiveLevel,
          options: { 
            destination: logFile,
            mkdir: true,
            sync: true  // so messages aren't lost when the process exits
          }
        }
      ],
      dedupe: true  // keeps console-level command output off stderr and out of the file
    },
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
      stack: (stack: string) => stack,
      details: (details: any) => details
    }
  }
);

// Convenience re-exports for existing codebases
export const { info, warn, error, debug, trace, fatal } = logger;

/**
 * Changes the logging level of the current logger instance.
 * Note: This only affects the logger threshold, not transport filtering.
 * For debug output to stderr and the log file, use the --debug or --log-level flag,
 * or the LOG_LEVEL env var, at startup.
 * @param level The new log level to set
 */
export function setLogLevel(level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | 'console'): void {
  logger.level = level;
}

/**
 * Helper function to measure and log execution time of async functions
 * @param label Description of the operation being timed
 * @param fn Function to execute and time
 * @param level Log level to use for output (defaults to 'debug')
 * @returns Result of the function execution
 */
export async function timeIt<T>(
  label: string, 
  fn: () => Promise<T>, 
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' = 'debug'
): Promise<T> {
  const start = process.hrtime.bigint();
  try {
    return await fn();
  } finally {
    const end = process.hrtime.bigint();
    const duration = Number(end - start) / 1_000_000; // Convert to milliseconds
    switch(level) {
      case 'trace': logger.trace({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
      case 'debug': logger.debug({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
      case 'info': logger.info({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
      case 'warn': logger.warn({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
      case 'error': logger.error({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
      case 'fatal': logger.fatal({ duration }, `${label} completed in ${duration.toFixed(2)}ms`); break;
    }
  }
} 