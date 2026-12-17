# LC Thyna Partner Desk

Open https://bcx-partner-desk.vercel.app and sign in using your AIESEC email and team password. The production site shares one Google workbook. The separate offline HTML stores changes in the current browser only.

## Daily use

1. Add a partner under Target list. Choose a responsible VP and department. Enter the partner email, phone, region, sector and pain points.
2. The assigned VP opens Cold call to record the outcome and next follow-up date, or Email to review and send the prepared message from the deploying committee account. A successful first contact moves the target into Sales funnel.
3. Open a partner in Sales funnel to log a virtual or physical meeting, add document links, update the sales stage or schedule follow-ups.
4. Supervisors open Performance to track the three VPs, overdue work and conversion. Department allocations sum to the overall target. The active dashboard checks for changes every minute while visible and outside an edit form.

## Google Sheets

Partner Target receives the number, responsible VP, partner name, email, phone, region, sector, pain points, contact checkbox and first contact date in A–J. Partner Sales Funnel receives the VP and name, email status and evidence, calls, dates, outcomes and pipeline status, two subsequent touchpoints, supporting documents, last status and timestamp in A–T. A note on the partner name identifies the website record. Keep these notes when sorting or editing the sheet. Calls accumulate in the output cell. The outreach log retains additional touchpoints.

BCX CRM Partners, BCX CRM Targets and BCX Outreach Log store shared data, IDs and full history. Keep these tabs in place. Treat the two original tabs as reports. Make edits on the website. Pre-existing manual entries stay independent of website records.

## Production configuration

Deploy the repository root on Vercel. The server requires BCX_SCRIPT_URL and the sensitive BCX_TEAM_AUTH environment variable, which holds a salted password verifier, a signing secret and the account-to-Apps-Script key mapping. Keep credentials out of source control. Sessions expire after 12 hours. Apps Script runs as the deploying account. BCX Team access must be provisioned separately from source, with the matching key hashes on Google. The script in scripts/google-workbook.gs is the reusable workbook source. The active deployment uses a standalone project with server-side key hashes.
