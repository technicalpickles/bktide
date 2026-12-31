/**
 * Error handling utilities
 */
import * as sourceMap from 'source-map-support';
import { logger } from '../services/logger.js';

/**
 * Initialize error handling for the application. The uncaughtException and
 * unhandledRejection handlers live in index.ts.
 */
export function initializeErrorHandling(): void {
  // Install source map support for better stack traces
  sourceMap.install({
    handleUncaughtExceptions: false,
    hookRequire: true
  });
  
  logger.debug('Error handling system initialized');
}

/**
 * Log an error with proper formatting
 * @param error The error to log
 */
export function logError(error: unknown): void {
  if (error instanceof Error) {
    logger.error(error, 'Error occurred');
  } else {
    logger.error({ error }, 'Unknown error occurred');
  }
}

/**
 * Wrap an async function with better error handling
 * 
 * @param fn Function to wrap
 * @returns Wrapped function with better error handling
 */
export function withErrorHandling<T extends (...args: any[]) => Promise<any>>(
  fn: T
): (...args: Parameters<T>) => Promise<ReturnType<T>> {
  return async function(...args: Parameters<T>): Promise<ReturnType<T>> {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof Error) {
        logger.error(error, 'Error occurred');
      } else {
        logger.error({ error }, 'Unknown error occurred');
      }
      throw error;
    }
  };
} 