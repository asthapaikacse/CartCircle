# GateBasket • Direct UPI payments

See [PAYMENT-UPDATE.md](PAYMENT-UPDATE.md) for the current upgrade and settlement rules.

## Install

Use the patch on the GateBasket RC1 project with the PWA and private-email updates. Keep a copy of your current project, database and deployment. Extract the ZIP beside your project and copy its contents into the directory containing package.json, merging matching folders. Check your own changes before replacing files. Use the complete source ZIP instead for a clean install. Never include real .env files, OAuth downloads, .demo-data or node_modules in Git.

In PowerShell in the project root, with Node 24 installed, run

    git switch -c direct-upi
    npm.cmd ci
    npm.cmd run build
    npm.cmd test
    npm.cmd run load
    git add -- api lib legal public tests PAYMENTS.md
    git diff --cached --stat
    git commit -m "Add direct UPI payments and private transaction history"
    git push -u origin direct-upi

Review the branch before merging into main. Confirm your Vercel deployment uses the merged commit. Existing Vercel settings are sufficient for this upgrade. No new database migration, payment gateway or API key is required. The web app uses existing cart JSON records. Policy revision v8 requires a fresh sign-in. Old quotes remain manual until the organiser prepares a new quote. Previous confirmations remain in balances. Detailed transaction entries begin with this version. Avoid rolling back to an older build while attempts are open because it cannot enforce the new locks.

## Organiser

1. Create an INR circle, open a group order and collect item requests. Lock the cart and select Prepare quote.
2. Enter only the final bill. Configure UPI in Account before quoting for automatic QR codes. Without a saved ID, use manual settlement. Other currencies use manual transfers. GateBasket only checks the ID format.
3. The payment window is 10 minutes. Approve your own share. Orders shows totals per currency across the listed orders, including your work as organiser. Each order shows its own balances and a private transaction history. The organiser's own share does not count as a transfer. Paid is gross confirmed receipts, Refunded is acknowledged returns, and Refund owed includes refunds awaiting acknowledgement. Disputed covers the full affected share or amount paid, whichever is greater. These figures can overlap.
4. Remind unpaid buyers sends in-app alerts at most once per minute. It skips paid, excluded, disputed and in-progress accounts. A buyer refreshing the app in the last five minutes can receive one additional deadline alert per quote. Push is best effort. There is no scheduled background sender.
5. Check actual bank credits and reference numbers independently before Confirm received. Choose Not found if the transfer cannot be matched. The buyer can report a dispute for reviewer attention. Resolve in-flight transfers before changing a quote or cancelling. After the deadline you may exclude an unpaid buyer and requote. Excluding someone with a partial payment leaves a refund due.
6. For cancellations or credits, return funds outside GateBasket. Mark refund sent only after you have sent it. The buyer checks their bank and confirms receipt. Open balances and disputes block closure.

## Buyer

Approve your share and choose Pay via UPI. Check the amount and payee in your own banking app. Use one method only. Open a supported UPI app, scan from a second device or copy the ID and manually enter your share. Payment apps can restrict links or personal transfers. QR codes are generated locally with no external QR service. Never use a screenshot of a previous QR. A saved code can still be scanned outside GateBasket after its window ends.

After you return, close the QR dialog. Use Report successful transfer and enter the bank transaction reference. Never provide a PIN or OTP. Processing remains locked across refreshes. If pending, wait and check with the bank. Only use No debit · reset when you have confirmed no successful or pending debit. A reset cannot reverse a bank payment. The app cannot prevent a duplicate outside its own flow. If a buyer abandons a locked attempt, contact that buyer and the reviewer to reconcile it. There is no automatic timeout for uncertain transfers.

Only the buyer and organiser see that buyer's detailed transaction history within the order. Account reports are separately available to the reviewer. Use Dispute in the order to submit a complaint. The person who filed it can mark it resolved. An independent reviewer can also clear a hold from Account and record a reason. Use Contact reviewer for appeals. Use Account → New report for a closed order.

## Before taking payments

Use a separate staging database and two or more accounts. Verify Android and iOS browser and installed PWA behaviour. Inspect the recipient, amount, QR, unsupported-app fallback, cancellation and pending states. No payment app or bank was used by the automated tests. GateBasket cannot verify bank settlement or automatically issue refunds. For bank-verified status use an approved payment provider with server-side verification.
