# CartCircle

A mobile-first web app for neighbours to combine shopping lists, approve a shared bill and arrange collection. One organiser buys from the store manually. CartCircle records direct transfers. No store login, stored funds, payment processor or automatic bank verification is involved.

## Try it on Windows

Install Node.js 24 with npm. Extract this entire folder, open PowerShell in the directory containing package.json and run:

    npm ci
    npm run dev

Wait for the server to print its URL and open http://127.0.0.1:3000. If PowerShell blocks npm.ps1, use npm.cmd instead. The first database start can take a minute. The development server listens on loopback only. It uses an embedded PostgreSQL-compatible database in .demo-data, shows login codes in the browser, and offers a simulated campus location. Never expose the demo server to the internet. Stop with Ctrl+C. To reset, stop the process and move .demo-data to a backup folder.

### Reproduce the ₹20 example

1. In a normal browser window, use a test name and email such as host@example.test. Read the terms and privacy notice and confirm both boxes before requesting a code. Enter the six digits displayed above the input. Go to Circles. No GPS is needed. Create an open circle with a public gate, area and access instructions. Type any public pickup name. Optionally check in at the landmark and select the GPS discovery checkbox to save a rounded centre. Community chat shows the current circle point and order chat shows the point saved when that order was created. The bot reminder appears once per view without adding posts to history.
2. Start a Blinkit order with target 200, at least two seats, and a cutoff earlier than the pickup window. Add groceries worth 180, quantity 1, maximum 190. Prices are totals for the entire line.
3. Open a private window with a second email. Search by name, join the circle and review the order. Confirm overlapping availability. Add milk for 20 with a maximum of 25. A new group may take 10 seconds to appear.
4. Refresh the organiser’s order. Lock the cart. Enter actual line prices, 0 discount, 6 fees and 206 total. Enter a fictional recipient in the demo. Check that shares are 183 and 23. Both users approve. The buyer records a simulated transfer reference. The organiser confirms it. Do not send real money during testing.
5. Claim checkout. Only after actually ordering in a live scenario should the organiser record the merchant reference, ETA and redacted receipt text. Mark arrival. Each buyer supplies their collection code. The organiser confirms their own code too if they bought items. Resolve refunds and disputes before closing.
6. For the request-first flow, post a request before anyone opens an order. An alert matches the same store spelling, overlapping pickup window and a cutoff no later than the request deadline. The requester still joins and adds their own item. No purchase is authorised by a post.
7. GPS expiry only affects GPS discovery. Members can still use Orders, chat and checkout. An expired cutoff stops edits. The organiser can lock, cancel, or extend after everyone votes. Check Orders for earlier activity.

## Deploy on Vercel

1. Push the extracted project to a private Git repository, including dotfiles and package-lock.json. Exclude node_modules, .demo-data, generated public/icons.js and all real secrets. In Vercel import the repository. Set the root to the directory containing vercel.json. Use Other as the framework, Node 24.x, npm ci, npm run build, and public as output. Keep api/cart.js at the project root under api, outside public. This is a JavaScript project.
2. For new installations only, provision an empty PostgreSQL database close to your deployment. Supply its pooled connection string as DATABASE_URL with TLS and trusted certificates. Use a dedicated schema/database and role with create table, create index and read/write rights. First API access creates tables under an advisory lock. See lib/db.mjs. Keep preview and production databases separate. For future schema changes use versioned migrations.
3. Configure Google as described in LAUNCH.md. Only enable public email codes after verifying a sending domain in Resend. Add OPERATOR_NAME and PRIVACY_EMAIL (see the final section) and the environment variables below in Vercel project settings, with separate values per environment. Re-deploy after changes. Never expose credentials to frontend JavaScript. Do not set LOCAL or TEST_DB.
4. Open the HTTPS deployment and sign in with a real email. Check spam and sender verification if codes fail. If testing GPS discovery, allow location access while at the designated public landmark. Test the example above with two independent accounts. In production there is no displayed code or synthetic check-in button. Do not use real payments for the smoke test.
5. For an invite-only circle, create it as Hidden. Use Circles → Manage → New invite, copy the link and share privately. It expires after a day. A valid invitation works without GPS. A zone code is optional for an anchored circle. Read access to historical settlement remains available after leaving a group.

| Variable | Purpose |
| --- | --- |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Google web client, server only. |
| DATABASE_URL | Required. PostgreSQL pooled URL. |
| APP_SECRET | Required. Generate a unique server-only secret with the command below. Rotating it signs everyone out. |
| RESEND_API_KEY | Required for live email codes. |
| MAIL_FROM | For email OTP only. Verified sender such as CartCircle <login@yourdomain.com>. |
| REVIEWER_EMAIL | Set this to your trusted moderator’s lowercase email before the pilot. That account can review all submitted cases in Account and reply. |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Optional Web Push. Set all three together. Use a mailto: contact as subject, then enable push under Account in a supported browser. |

Generate APP_SECRET locally:

    node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"

Generate VAPID keys after npm ci:

    node -e "import('web-push').then(m=>console.log(m.generateVAPIDKeys()))"

## Files and testing

- public/ holds the responsive UI, original basket illustration and push service worker. build.mjs copies the locked Lucide icon dependency. The application is plain browser JavaScript without a framework runtime.
- api/cart.js is the same-origin JSON endpoint for auth, discovery, messages, moderation, notifications and order commands. The development adapter is dev.mjs.
- lib/core.mjs contains distance checks, currency splitting and privacy projections. lib/order.mjs handles cart transitions. lib/db.mjs contains SQL storage and connection management.
- npm test runs geographical boundary, rounding, and multi-user workflow checks using a fresh local database.
- npm run load simulates 100 simultaneous state requests and 100 join attempts for 10 remaining seats in an isolated embedded database. This uses the handler directly. It does not benchmark Vercel or an external network.
- See PILOT.md for operating limits, differences from the draft and release checks. Screenshots in examples show local test accounts only.

Reference links: [Vercel Node functions](https://vercel.com/docs/functions/runtimes/node-js), [Resend](https://resend.com/docs), [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Privacy and terms update · 28 December 2026

Set two additional public values in Vercel before building. OPERATOR_NAME is the actual individual or company operating CartCircle. PRIVACY_EMAIL is a monitored public mailbox for privacy requests, complaints and appeals. Do not enter a secret or an address you do not control. The Vercel build checks these fields. Local development defaults to a demo notice. Inspect /privacy.html and /terms.html in a production preview. The templates are in legal/. The build writes both pages plus public/revision.js.

This version uses an adults-only pilot by self-declaration. Users must check two initially empty boxes before requesting a login code. The server checks the revision at both authentication steps. The latest accepted version, declaration and server time are stored in the user profile after successful verification. This is not an identity check. Revision changes invalidate previous session signatures. Update lib/legal.mjs, the visible date in build.mjs and the templates together when changing policies. Archive the previous text and date securely for your records.

Before a public launch, have qualified local counsel review the actual operator, launch countries, age policy, consumer obligations, location use, vendor contracts, any grievance officer requirements and cross-border transfers. This draft assumes an India-first adult pilot and makes no certification of compliance. Review the phased commencement of Indian data protection rules before release. Publish actual operator details and applicable grievance and escalation routes. For each category of records, set lawful retention periods, implement purge and backup expiry jobs, test rights requests including withdrawal without login, and amend the notice to match. Monitor the mailbox, document decisions and investigate and escalate breaches. A notice alone cannot replace these measures.

Official references for review:
- https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf
- https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf
- https://consumeraffairs.gov.in/public/upload/admin/cmsfiles/whatsnews/New_Consumer_Protection_Act%2C_2019_-_FAQ_whatsnews.pdf

## Optional location update (revision v2)

Manual search is the default. Use Circles → Manual search to find a public group by name or area, or My circles only to skip discovery. Private invitations still work without location permission. Choose Location (optional) → Use current location to enable GPS discovery for five minutes. Only circles with saved approximate centres within the selected radius appear in GPS discovery. Existing memberships and valid invitations remain visible separately and may have an unverified distance. A manual circle can be created without an area or check-in. Enter a public pickup point. If you explicitly choose to attach a current check-in during creation and it is too inaccurate, creation still succeeds as a manual circle.

Distance between participants is no longer a condition for membership, messaging, ordering or checkout. The app cannot guarantee the distance in manual mode. Members should confirm travel distance and pickup arrangements before paying. The privacy/terms revision changes to v2 and previous sessions are invalidated so members accept the revised notice at their next login. Existing database records and environment variables are reused. No database migration is needed.
