# GateBasket member payments

See [PAYMENT-UPDATE.md](PAYMENT-UPDATE.md) for the current upgrade and settlement rules.

## Install

The patch targets GateBasket-Completed-Orders-Full. Extract it in the project root next to package.json, preserving folders. Include lib/requests.mjs in the commit. Use the full archive instead if you skipped earlier releases. Keep private environment values in Vercel. Run npm ci, npm run build and npm test with Node 24. Push the reviewed changes to the branch connected to Vercel production. Check the latest deployment status and use your production URL.

No new keys are required. Test against a separate database first. On first API startup the existing schema initializer creates peer_requests, peer_refs and their indexes in PostgreSQL. The app database role needs table and index creation privileges. Existing cart records are unchanged. The updated privacy and terms revision invalidates existing sessions. Expect to sign in again. Back up the database before rollout. If a rollback is needed, preserve both tables and reconcile any open requests before changing versions.

## Two-member walkthrough

1. Join the same INR circle using two accounts. Go to Orders → Payments → Request money. First save a receiving ID under Account → Receive money. Then select a member, amount and reason. Do not request a cart balance a second time.
2. The member receives an in-app alert and can accept or decline. Only accepted requests contribute to ready balances. The receiver can cancel up to the start of payment.
3. Choose Payment options. Use one method in an external UPI app. Verify the payee and amount before authorising. The ID alone does not fill the amount. Never paste a PIN or OTP into GateBasket.
4. After a successful payment enter its bank reference. The recipient checks their bank statement before choosing Received or Not found. A reference alone is not proof of payment.
5. Not found leaves the request open. Correct a typo without paying again. If the bank confirms failure or reversal, the payer reports it and the receiver confirms no credit before another attempt. For uncertainty contact the bank. GateBasket cannot reverse a transfer or prevent an external payment app from being used twice.
6. History records received, declined and cancelled requests, ten per page. Expand Activity to see both parties’ actions. In-app reminders are manual with a 24-hour cooldown. The sender can create ten requests per hour with up to ten open per recipient. Open requests must be resolved before account deletion.

This feature records private INR reimbursements. It does not send UPI collect mandates, access bank accounts, hold funds, automatically settle debts or reconcile with the cart ledger. Shared cart refunds, reviews and payment records remain separate. Both participants retain access after leaving the circle. No member request is automatically emailed to support.

## Checks

Run npm test for automated regression coverage. For the frontend simulation, start TEST_DB=1 node dev.mjs after building and run node checks/peer-flow.mjs from another terminal. The script uses simulated browser controls and two local accounts. Only use a disposable local database. Before release, test real device layout and QR recognition on staging. Do not authorise a transfer during a UI test.

Design references
- https://help.tricount.com/en-in/articles/how-can-i-manage-my-tricounts-and-expenses
- https://feedback.splitwise.com/forums/162446-general/suggestions/11020530-1-after-you-settle-up-show-history-somewhere
- https://support.google.com/pay/india/answer/9739577?hl=en
- https://support.google.com/pay/india/answer/16920039?hl=en
