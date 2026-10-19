const { google } = require('googleapis');
const path = require('path');

const SPREADSHEET_ID = '1ZSYnzCBHqvrW8jKNYTfVzHmEW2G138X8G-nwr5_c9Ac';

async function setup() {
  try {
    const auth = new google.auth.GoogleAuth({
      keyFile: path.join(__dirname, 'credentials.json'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    
    console.log("Checking if Master_Data tab exists...");
    const sheetMeta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const exists = sheetMeta.data.sheets.some(s => s.properties.title === 'Master_Data');

    if (!exists) {
      console.log("Creating Master_Data tab...");
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [{ addSheet: { properties: { title: 'Master_Data' } } }]
        }
      });
    }

    console.log("Adding dummy data...");
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Master_Data!A1:I4',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [
          ['Substation', 'Incoming Feeder', 'Outgoing Feeder', 'Project Area', 'Meter Make Type', 'Energy Assessed', 'Total Energy Consumption', '%', 'TYPE'],
          ['FARIDPUR RURAL', 'INC-1', 'WARD BANK', 'RURAL', 'HPL', '0', '110.32', '0%', 'O/G'],
          ['FARIDPUR RURAL', 'INC-1', 'KAPOOR PUR', 'RURAL', 'HPL', '0', '252.47', '0%', 'O/G'],
          ['FARIDPUR RURAL', 'INC-2', 'PACHOMI', 'RURAL', 'HPL', '0', '500.23', '0%', 'O/G']
        ]
      }
    });

    console.log("Master Data setup complete!");
  } catch (error) {
    console.error("ERROR:", error.message);
  }
}

setup();
