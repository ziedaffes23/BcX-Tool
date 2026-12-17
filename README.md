# AIESEC in Thyna · BCX Partner Desk

The Target list holds prospects. Assign a VP before outreach. A logged cold call, meeting, follow-up or successfully sent email puts a prospect into Sales funnel. Open a partner to see the contact history, documents, next date and stage. The Performance tab sums departmental targets after all allocations have been set.

## Shared dashboard and sender setup

1. Open the LC workbook as its editor. Choose Extensions → Apps Script. In a new script file paste the generated BCX-Workbook.gs. Generate it locally with `node scripts/bundle-workbook.cjs`. Save and reload the spreadsheet.
2. Use BCX Connect → Issue member access keys. Give each VP only their own key privately. Regenerating keys invalidates previous ones. Keys identify the VP in the outreach log. Keep spreadsheet edit access restricted to trusted administrators.
3. In Apps Script choose Deploy → New deployment → Web app. For the Vercel proxy, execute as the deploying account and allow access by Anyone. Each request must pass a valid member key. Use a committee account authorized to send partner outreach. Approve Sheets and MailApp access. Mail will originate from the deploying account with the VP's display name. Never publish member keys.
4. Set BCX_SCRIPT_URL to the new /exec URL in the Vercel production project environment and redeploy. Enter a VP key under Workspace. The register file is optional in team mode. Refresh reads other members’ changes. Test with a committee-controlled address before outreach.
5. If anonymous web app deployments are disabled by the Google Workspace administrator, run BCX Connect → Open outreach desk within Sheets and use the member key there. In that mode each user must have spreadsheet access and grant the script permissions.

## Data

The app uses BCX CRM Partners, BCX CRM Targets and BCX Outreach Log. Preserve their headers and record IDs. The original target and funnel sheets are reference tabs. Each contact event has its own timestamp, responsible VP, outcome, output, next date and proof field. Pending email events require checking sent mail before any retry. An administrator can reconcile the Delivery column as Sent or Failed.

Local workspaces store contacts in browser storage. Only open the private register on trusted devices. Edits in this mode do not sync. Email is a preview until team mode is activated. The public demo uses fictional names.

## Build

Run `npm run build` for the static dashboard. Deploy the project root with the api directory for shared mode. The private register, list code and local HTML are distributed separately.
