import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';

export const SPREADSHEET_ID =
  process.env.GOOGLE_SHEET_ID || '1ZSYnzCBHqvrW8jKNYTfVzHmEW2G138X8G-nwr5_c9Ac';

const CACHE_TTL_MS = 45 * 1000; // 45 seconds TTL

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const globalForSheets = globalThis as unknown as {
  __uppclSheetsCache?: Map<string, CacheEntry<any[][]>>;
  __uppclSheetsMetaCache?: Map<string, CacheEntry<any>>;
  __uppclInFlightMeta?: Map<string, Promise<any>>;
  __uppclInFlightValues?: Map<string, Promise<any[][]>>;
};

if (!globalForSheets.__uppclSheetsCache) {
  globalForSheets.__uppclSheetsCache = new Map<string, CacheEntry<any[][]>>();
}
if (!globalForSheets.__uppclSheetsMetaCache) {
  globalForSheets.__uppclSheetsMetaCache = new Map<string, CacheEntry<any>>();
}
if (!globalForSheets.__uppclInFlightMeta) {
  globalForSheets.__uppclInFlightMeta = new Map<string, Promise<any>>();
}
if (!globalForSheets.__uppclInFlightValues) {
  globalForSheets.__uppclInFlightValues = new Map<string, Promise<any[][]>>();
}

const sheetsCache = globalForSheets.__uppclSheetsCache;
const sheetsMetaCache = globalForSheets.__uppclSheetsMetaCache;
const inFlightMeta = globalForSheets.__uppclInFlightMeta;
const inFlightValues = globalForSheets.__uppclInFlightValues;

export function getGoogleAuth(readonly = false) {
  const scopes = readonly
    ? ['https://www.googleapis.com/auth/spreadsheets.readonly']
    : ['https://www.googleapis.com/auth/spreadsheets'];

  // 1. Check for entire JSON string in environment variable (Ideal for Vercel)
  const envJson =
    process.env.GOOGLE_SERVICE_ACCOUNT_KEY ||
    process.env.GOOGLE_CREDENTIALS_JSON ||
    process.env.GOOGLE_CREDENTIALS;

  if (envJson) {
    try {
      const credentials = typeof envJson === 'string' ? JSON.parse(envJson) : envJson;
      return new google.auth.GoogleAuth({
        credentials,
        scopes,
      });
    } catch (err) {
      console.error('Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY environment variable:', err);
    }
  }

  // 2. Check for individual environment variables
  if (process.env.GOOGLE_CLIENT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) {
    return new google.auth.GoogleAuth({
      credentials: {
        client_email: process.env.GOOGLE_CLIENT_EMAIL,
        private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      },
      scopes,
    });
  }

  // 3. Check for local credentials.json file (Local development)
  const keyFilePath = path.join(process.cwd(), 'credentials.json');
  if (fs.existsSync(keyFilePath)) {
    return new google.auth.GoogleAuth({
      keyFile: keyFilePath,
      scopes,
    });
  }

  throw new Error(
    'Google Service Account credentials not found. When deploying on Vercel, set the GOOGLE_SERVICE_ACCOUNT_KEY environment variable with the contents of your credentials.json file.'
  );
}

export function getGoogleSheets(readonly = false) {
  const auth = getGoogleAuth(readonly);
  return google.sheets({ version: 'v4', auth });
}

/**
 * Exponential Backoff Retry helper for Google Sheets API HTTP 429 / Quota Exceeded errors
 */
export async function withSheetsRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      const status = err?.status || err?.code || err?.response?.status;
      const msg = (err?.message || '').toString().toLowerCase();
      const isRateLimit =
        status === 429 ||
        msg.includes('quota exceeded') ||
        msg.includes('rate limit') ||
        msg.includes('too many requests') ||
        msg.includes('user-rate limit exceeded');

      if (isRateLimit && attempt <= retries) {
        const jitter = Math.floor(Math.random() * 400);
        const delay = 1500 * attempt + jitter;
        console.warn(`[Sheets Retry] Rate limit hit (attempt ${attempt}/${retries}). Waiting ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
}

function extractSheetNameFromRange(sheetOrRange: string): string {
  const bangIdx = sheetOrRange.indexOf('!');
  const rawSheet = bangIdx >= 0 ? sheetOrRange.slice(0, bangIdx) : sheetOrRange;
  return rawSheet.replace(/^'|'$/g, '').trim().toLowerCase();
}

function normalizeCacheRange(range: string): string {
  return range.trim();
}

/**
 * Cache-aware wrapper around sheets.spreadsheets.get (metadata) with 45s TTL and in-flight dedup
 */
export async function getCachedSpreadsheetMeta(
  sheets: any,
  spreadsheetId = SPREADSHEET_ID,
  forceRefresh = false
) {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = sheetsMetaCache.get(spreadsheetId);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  const existingFlight = inFlightMeta.get(spreadsheetId);
  if (existingFlight && !forceRefresh) {
    return existingFlight;
  }

  const promise = (async () => {
    try {
      const res = await withSheetsRetry(() =>
        sheets.spreadsheets.get({ spreadsheetId })
      );
      sheetsMetaCache.set(spreadsheetId, { data: res, timestamp: Date.now() });
      return res;
    } finally {
      inFlightMeta.delete(spreadsheetId);
    }
  })();

  inFlightMeta.set(spreadsheetId, promise);
  return promise;
}

/**
 * Cache-aware wrapper around sheets.spreadsheets.values.get (45s TTL + in-flight dedup + retry)
 */
export async function cachedValuesGet(
  sheets: any,
  spreadsheetId: string,
  range: string,
  options?: Record<string, any>
): Promise<{ data: { values: any[][] } }> {
  const renderOpt = options?.valueRenderOption || 'FORMATTED_VALUE';
  const normRange = normalizeCacheRange(range);
  const cacheKey = `${spreadsheetId}::${normRange}::${renderOpt}`;
  const now = Date.now();

  const cached = sheetsCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return { data: { values: cached.data } };
  }

  const existingFlight = inFlightValues.get(cacheKey);
  if (existingFlight) {
    const vals = await existingFlight;
    return { data: { values: vals } };
  }

  const promise = (async () => {
    try {
      const res: any = await withSheetsRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId,
          range: normRange,
          ...(options || {}),
        })
      );
      const values: any[][] = res?.data?.values || [];
      sheetsCache.set(cacheKey, { data: values, timestamp: Date.now() });
      return values;
    } finally {
      inFlightValues.delete(cacheKey);
    }
  })();

  inFlightValues.set(cacheKey, promise);
  const values = await promise;
  return { data: { values } };
}

/**
 * Cache-aware wrapper around sheets.spreadsheets.values.batchGet
 * Reads multiple ranges in a SINGLE Google API call (counts as 1 read request) & caches each range for 45s.
 */
export async function cachedValuesBatchGet(
  sheets: any,
  spreadsheetId: string,
  ranges: string[],
  options?: Record<string, any>
): Promise<Map<string, any[][]>> {
  const renderOpt = options?.valueRenderOption || 'FORMATTED_VALUE';
  const resultMap = new Map<string, any[][]>();
  const uniqueRanges = Array.from(new Set(ranges.map((r) => normalizeCacheRange(r)).filter(Boolean)));
  const missingRanges: string[] = [];
  const now = Date.now();

  for (const r of uniqueRanges) {
    const cacheKey = `${spreadsheetId}::${r}::${renderOpt}`;
    const cached = sheetsCache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      resultMap.set(r, cached.data);
    } else {
      missingRanges.push(r);
    }
  }

  if (missingRanges.length === 0) {
    return resultMap;
  }

  // Split into chunks of 30 ranges to prevent overly long GET URL query strings while minimizing API calls
  const CHUNK_SIZE = 30;
  for (let i = 0; i < missingRanges.length; i += CHUNK_SIZE) {
    const chunk = missingRanges.slice(i, i + CHUNK_SIZE);
    const res: any = await withSheetsRetry(() =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: chunk,
        ...(options || {}),
      })
    );

    const valueRanges: any[] = res?.data?.valueRanges || [];
    chunk.forEach((requestedRange, idx) => {
      const vals: any[][] = valueRanges[idx]?.values || [];
      const cacheKey = `${spreadsheetId}::${requestedRange}::${renderOpt}`;
      sheetsCache.set(cacheKey, { data: vals, timestamp: Date.now() });
      resultMap.set(requestedRange, vals);
    });
  }

  return resultMap;
}

/**
 * Invalidate cached entries for a specific sheet tab (or entire spreadsheet if omitted)
 * Call immediately after any POST / PUT / PATCH / append / update.
 */
export function invalidateSheetCache(
  sheetTitleOrRange?: string,
  spreadsheetId = SPREADSHEET_ID,
  invalidateMeta = false
) {
  if (invalidateMeta || !sheetTitleOrRange) {
    sheetsMetaCache.delete(spreadsheetId);
  }

  if (!sheetTitleOrRange) {
    for (const key of Array.from(sheetsCache.keys())) {
      if (key.startsWith(`${spreadsheetId}::`)) {
        sheetsCache.delete(key);
      }
    }
    return;
  }

  const targetSheet = extractSheetNameFromRange(sheetTitleOrRange);
  for (const key of Array.from(sheetsCache.keys())) {
    if (!key.startsWith(`${spreadsheetId}::`)) continue;
    const parts = key.split('::');
    const cachedRange = parts[1] || '';
    const cachedSheet = extractSheetNameFromRange(cachedRange);
    if (cachedSheet === targetSheet) {
      sheetsCache.delete(key);
    }
  }
}

// Return Indian Standard Time (IST / Asia/Kolkata, UTC+5:30)
// This ensures Vercel's UTC cloud servers write the exact local Indian time & date to Google Sheets
export function getIndianDateTime() {
  const now = new Date();

  // Date in Asia/Kolkata: DD/MM/YYYY
  const dateFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const dateParts = dateFormatter.formatToParts(now);
  const day = dateParts.find(p => p.type === 'day')?.value || '01';
  const month = dateParts.find(p => p.type === 'month')?.value || '01';
  const year = dateParts.find(p => p.type === 'year')?.value || '2026';

  const dateStr = `${day}/${month}/${year}`;
  const tabTitle = `${day}-${month}-${year}`;

  // Time in Asia/Kolkata: HH:MM (24-hour)
  const timeFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const timeParts = timeFormatter.formatToParts(now);
  let hour = timeParts.find(p => p.type === 'hour')?.value || '00';
  if (hour === '24') hour = '00';
  const minute = timeParts.find(p => p.type === 'minute')?.value || '00';
  const timeStr = `${hour}:${minute}`;

  return { dateStr, timeStr, tabTitle };
}

