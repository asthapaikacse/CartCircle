# GateBasket payment update

## Upgrade

The patch targets GateBasket-Chatbot-Themes-Full.zip. If you have local customisations, compare changed files before replacing them. Use the full source if your version is older. Keep your .git directory and Vercel settings. No new environment variables or paid services are needed.

1. Back up your database. First test with a separate Neon branch or local test database. Keep credentials out of Git.
2. Extract the patch into the folder containing package.json. Merge folders and replace matching files. Include new files, especially lib/payments.mjs.
3. With Node 24, run npm ci, npm run build and npm test. Review git status and git diff. Commit and push to your connected production branch.
4. On first API startup, PostgreSQL creates payment_audit, used_payment_refs and payment_migrations, plus a function and two guard triggers. The deployment role needs privileges for these objects. The migration reserves existing 12-digit references from stored payment events, cart balances and peer_refs. It cannot recover missing data or distinguish old duplicates. Check startup logs before inviting users. Avoid running older deployments against the same database as they bypass new checks.
5. Users sign in again under the updated terms. Organisers and members receiving UPI payments open Account → Receive money → Set up UPI, enter their bank display name and ID, then confirm the first save in Account. Replacing existing details signs out all devices. Sign back in with the same account and confirm the change within 15 minutes. Discard unexpected changes. Resolve open incoming requests and active UPI collections before changing IDs. Existing requests keep the original details.

## Checkout

Save correct item totals before locking. Enter only the final store bill, including any fees and discounts. A ₹200 basket with ₹180 and ₹20 of items becomes ₹183 and ₹23 with a ₹206 bill, or ₹162 and ₹18 with a ₹180 bill. The app allocates a net saving by item value and a net extra equally to people with items. A single total cannot distinguish simultaneous discounts, fees or substitutions. Shares use integer minor units with deterministic rounding. A revised quote resets approvals and opens a 10-minute window. Confirmed payments count toward the balance. A lower revised share may require a refund.

INR orders with a saved receiving ID support individual QR codes. Orders without one and other currencies use manual settlement. The payment reporting field accepts only a 12-digit bank reference, even for manual settlement. If your bank does not provide one, do not make up a number or pay again. Contact the organiser and support. A copied ID or QR can be reused outside the app, so check bank activity first.

## Request controls

The creator can edit the amount or reason before acceptance, or cancel before a transfer starts. Cancellation removes it from active requests and preserves history. A payer can correct a disputed reference. Previous references remain reserved. No participant can silently erase a settled transfer or audit event. Only the assigned payer reports sending and the recipient confirms receipt. Refunds require separate acknowledgement. The app never asks for payment credentials. Keep secrets out of chat and support messages too.

## Limits and testing

The server checks identities, revisions, transitions, stored payees, totals and duplicate references. The organiser still supplies the final bill and independent reimbursement requests rely on the creator's stated amount. Verify the receipt and the name and amount in the bank app. GateBasket has no bank integration to authenticate names, references or actual transfers. A previous transfer outside GateBasket cannot be detected automatically. Database owners can override application safeguards. Backups, database access restrictions and monitoring remain necessary.

Use npm run dev locally with two separate browsers and fictional data. Run checks/peer-flow.mjs against a disposable local database only. Check sign-in, changed IDs, quote approval, reused references, history, refunds and disputes. Never send money during a simulation.
