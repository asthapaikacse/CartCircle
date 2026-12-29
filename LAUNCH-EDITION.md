# GateBasket | Launch edition

Small orders. Shared deliveries.

For someone who needs ₹20 of milk and sees a ₹200 delivery target, the first useful action is to find a neighbour’s open basket. GateBasket keeps the target visible, lets everyone approve their share, and keeps pickup instructions next to the order.

## Upgrade

The patch applies to GateBasket-Chat-Upgrade-Full.zip. If you skipped earlier builds, use the full source. The previous Chat Upgrade and this release both include the secure payments flow. Neither archive contains credentials.

1. Save your work and make a database backup. Test against a separate Neon branch with a Vercel preview. Configure that preview's allowed sign-in origin and callback if testing Google authentication.
2. Extract the ZIP. Merge the contents into the folder containing package.json. Replace matching files, preserving .git and private environment files. Do not upload the ZIP itself. Include the font, its license, the new tests, and all changed API and library files.
3. With Node 24 run npm ci, npm run build, npm test, then npm run load. Generated HTML, revision.js and icons.js are built by Vercel. Keep the existing build command and public output directory.
4. Review git status and git diff, then stage the update and push your branch to GitHub. Merge the tested changes into the production branch after verifying the preview.
5. The first API call creates solo_quotes and the new indexes if missing. The database role needs creation privileges. Existing large tables can take time to index, so rehearse on the database copy and schedule a quiet release. The privacy revision changes to v13 and users sign in again. No additional environment variables are required.
6. Keep the previous release available. If issues arise, pause new orders, verify the latest database state and reconcile unsettled transfers before reverting. Do not restore an old backup over active transactions.

## Demonstration

- Create a circle with a public pickup point. Pin it under Circles. The shortcut appears on Home.
- Start a basket or request Milk, Snacks, Groceries or Essentials. The shortcuts fill editable text. Enter your actual prices.
- Set the cutoff within 24 hours and pickup within 48 hours. The date calendar and hour, minute and AM/PM controls use the viewer’s device time. New arrival timestamps must be in the future within seven days. Older free-text estimates still display without a countdown.
- Share a public basket summary by copying the message or opening WhatsApp. The summary links to the app. The recipient still needs membership. Only circle owners can generate a membership invitation in Manage. Send invitations to people you trust. Review the message before sending.
- Lock the basket, supply the final bill and ask members to approve. The optional Compare solo price records the amount for that member. Account shows estimates grouped by currency after completion. A negative saving appears as extra cost. Past orders without a comparison do not contribute to savings.
- Once ready, claim checkout. Place the actual order separately. Record its reference, choose the estimated arrival and optionally enter a note without personal information. Use Change ETA if plans change. The countdown is based on the organiser's estimate. There is no live rider tracking.
- Buyers can choose I’m coming or request 10 more minutes. The organiser can allow or decline a request for that individual. Other buyers’ schedules remain unchanged. Allow 30 seconds between pickup updates.
- Mark arrived, verify collection codes and settle obligations. Account → Order history → Completed → expand an order → Repeat order. Only the current member’s saved items are copied to a new editable basket. Check current prices and substitutions before locking.
- The completed-as-organiser indicator counts completed orders recorded by the app across circles. It is not identity verification or a guarantee of reliability.

## Operations

- The application uses shorter state responses away from Account. Full history and support cases load separately from ordinary browsing. Member lists remain available where needed for managing a circle and requesting payments.
- Updated indexes support active membership, duplicate-store lookup and completed organiser totals. Selected cart operations take shared circle locks so unrelated carts can proceed independently. Writes still lock the relevant cart and validate the current revision.
- The per-user limiter allows six pickup signal requests per minute and 30 per minute per action for responses, favourite changes and comparisons. Private API responses remain uncached. Public font, icon and QR assets are cacheable. The build selects a subset of Lucide icons using the existing dependency.
- In-app notifications are categorised by text. Payment and pickup reminders are created during state refreshes, within five and ten minutes respectively. Web push depends on permissions, VAPID configuration and delivery. There is no always-on scheduling service.
- QR codes initiate external payments. The receiver checks their own bank. A reported reference cannot prove payment. No merchant, bank, WhatsApp or authentication provider credentials are bundled.
- Confirm privacy and contact details, payment disputes, backup recovery and limits with a small pilot. Check production p95, errors, failed sign-ins, database wait times, and provider costs. Local smoke tests cannot predict hosted throughput.
