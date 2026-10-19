import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';

export const SPREADSHEET_ID =
  process.env.GOOGLE_SHEET_ID || '1ZSYnzCBHqvrW8jKNYTfVzHmEW2G138X8G-nwr5_c9Ac';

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

