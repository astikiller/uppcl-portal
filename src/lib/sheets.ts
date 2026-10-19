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
