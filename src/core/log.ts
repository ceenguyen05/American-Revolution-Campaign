/**
 * Minimal logger. Keeps a ring buffer for the debug panel; only the game's own warnings
 * and errors reach the console, under a neutral prefix. Library messages (e.g. the
 * renderer's) are captured into the buffer with a source tag and never printed, unless
 * printing is switched on for debugging.
 */
export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly level: LogLevel;
  readonly message: string;
  readonly time: number;
  /** 'game' for our own messages, otherwise the library that produced it. */
  readonly source: string;
}

const MAX_ENTRIES = 200;
const entries: LogEntry[] = [];
const errorCounts = new Map<string, number>();
let silent = false;
let printCaptured = false;

function store(level: LogLevel, message: string, source: string): void {
  entries.push({ level, message, time: Date.now(), source });
  if (entries.length > MAX_ENTRIES) entries.shift();
  if (level === 'error') errorCounts.set(source, (errorCounts.get(source) ?? 0) + 1);
}

function print(level: LogLevel, line: string, detail: unknown[]): void {
  if (silent || level === 'info') return;
  if (level === 'warn') console.warn(line, ...detail);
  else console.error(line, ...detail);
}

function push(level: LogLevel, message: string, detail: unknown[]): void {
  store(level, message, 'game');
  print(level, `[game] ${message}`, detail);
}

export const log = {
  info: (message: string, ...detail: unknown[]): void => push('info', message, detail),
  warn: (message: string, ...detail: unknown[]): void => push('warn', message, detail),
  error: (message: string, ...detail: unknown[]): void => push('error', message, detail),
  /** Stores a library message without printing it (printed only with setPrintCaptured). */
  capture: (source: string, level: LogLevel, message: string): void => {
    store(level, message, source);
    if (printCaptured) print(level, `[${source}] ${message}`, []);
  },
  recent: (): readonly LogEntry[] => entries,
  /** Errors logged so far, from one source or all of them. */
  errorCount: (source?: string): number =>
    source === undefined
      ? [...errorCounts.values()].reduce((a, b) => a + b, 0)
      : (errorCounts.get(source) ?? 0),
  /** Tests silence console output. */
  setSilent: (value: boolean): void => {
    silent = value;
  },
  /** `?debug` prints captured library messages too. */
  setPrintCaptured: (value: boolean): void => {
    printCaptured = value;
  },
};
