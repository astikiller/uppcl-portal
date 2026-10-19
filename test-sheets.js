const { google } = require('googleapis');
const path = require('path');

const SPREADSHEET_ID = '1ZSYnzCBHqvrW8jKNYTfVzHmEW2G138X8G-nwr5_c9Ac';

async function test() {
  try {
    const auth = new google.auth.GoogleAuth({
      keyFile: path.join(__dirname, 'credentials.json'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    
    console.log("Fetching sheet meta...");
    const sheetMeta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    console.log("Success! Sheet title:", sheetMeta.data.properties.title);
  } catch (error) {
    console.error("ERROR:", error.message);
  }
}

test();
