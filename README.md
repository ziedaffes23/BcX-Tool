# BCX Connect

LC Thyna's 27.28 partnership CRM. Members use their own Google account. Google Sheets stores the shared records. The deployable source contains no partner records.

## Google Sheets without an OAuth client ID

Run `node scripts/bundle-workbook.cjs` to generate `BCX-Workbook.gs` (also supplied separately). In the workbook open **Extensions → Apps Script**. Add the generated code in a new script file, save, and reload the workbook. Choose **BCX Connect → Open CRM** and approve the requested workbook access. Members can now update shared records from the CRM inside Sheets. For a standalone URL, deploy that script as a web app executing as the user accessing the web app, restricted to the intended users.

## Team access on the Vercel website

1. In the team's Google Cloud project, enable the Google Sheets API and configure the OAuth consent screen. Include the Google Sheets scope `https://www.googleapis.com/auth/spreadsheets`. For a testing app, add the intended members as test users.
2. Create an OAuth client of type **Web application**. Add the production website origin to **Authorized JavaScript origins**. For local testing, also add `http://localhost:8080`.
3. Set the Vercel project environment variable `GOOGLE_CLIENT_ID` to the web client ID and deploy. The browser uses the public client ID. OAuth tokens stay in memory. Each member needs access to the workbook and edit permission to save changes.
4. Choose **Connect Google** on the website. The existing workbook is configured in `public/config.js`. Refresh sheet reloads direct spreadsheet edits. A save checks the latest row and sends changed fields to Sheets.

## Run locally

With Node.js installed, run `npm run build`, then `python -m http.server 8080 --bind 127.0.0.1 --directory dist`. Open http://localhost:8080. Configure the client ID before building for live mode.

## Daily use

Open a partner name to update its owner, pipeline stage, next follow-up, priority, contact details or notes. An empty partner owner falls back to the department owner. Follow-ups shows dated actions for open partners, ordered by date. Clear the date when completed or replace it with the next appointment.

Use **Department targets** to enter each department's signed-partner goal. The overall target appears once all departments have allocations. Conversion is signed contracts divided by registered partners. Achievement is signed contracts divided by the allocated target. A dash indicates a zero denominator.

## Workbook

The CRM uses the dedicated **BCX CRM Partners** and **BCX CRM Targets** tabs. Keep their headers and stable IDs intact. The legacy outreach, funnel and audit tabs remain available for reference. Edits on those legacy tabs are independent of the CRM.

The separately delivered local HTML file includes private contact records and stores edits in the browser on that device. Keep it outside the repository and deployment. Its changes do not synchronize to the team workbook.
