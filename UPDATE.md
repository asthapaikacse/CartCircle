# GateBasket • Chat and dispute update

Use the patch with the previously supplied GateBasket source. Copy all extracted files into the folder containing package.json, preserving subfolders. Review changes before committing, especially any local customisations. Keep .git, local secrets and Vercel settings. Use the full ZIP instead if you need a clean project.

## Setup

1. In Vercel project settings confirm REVIEWER_EMAIL is a trusted moderator's sign-in address. For a second independent moderator set BACKUP_REVIEWER_EMAIL to another trusted address. A backup sees the independent dispute queue, without general access to unrelated support reports. Neither role can clear a dispute in an order they participate in. If both participate, configure another trusted reviewer.
2. Run npm ci, npm run build, npm test and npm run load using Node 24. Commit the changed files to a branch and test on staging. Keep production data separate. Merge to main and verify the deployment. No schema migration is needed. New policy revision v9 requires renewed sign-in and acceptance.
3. On mobile and desktop, test a fresh on-site code, an expired check-in, two accounts chatting and a third nonparticipant reviewer. The automated scroll test uses a simulated DOM. Verify on real devices before wider rollout.

## Order holds

Open Account → Independent dispute review. Choose Review dispute and enter a reason. A normal support reply does not clear a hold. The reviewer decision is recorded, the filer can see the reason under Support & appeals, and the organiser and filer receive notifications. Stale decisions require refresh. Appeals use Contact reviewer. The same participant cannot immediately block the same quote again after a reviewer clears it.

For a locked cart the cutoff applies until there is a quote. Once quoted, use its payment deadline. After the deadline, open Orders → View order and refresh. The organiser can exclude a buyer who owes money or has neither paid nor approved. The cart returns to Locked. Prepare a new quote for the remaining buyers. If no items remain, cancel instead. Payment attempts and unconfirmed transfers must first be reconciled. Exclusion preserves money already received as a refund liability. No reviewer action moves funds or waives a refund.

## Chat

Members see earlier messages even when their authors leave or move away. Deleted posts stay deleted, and blocked authors are filtered. Order chat requires current participation and circle membership. Circles with a saved location use a five-minute GPS check-in or the owner's current on-site code for chat. The selected GPS radius is capped at 900 m. Manual circles need no check-in. A code can be shared and does not prove physical presence. Circle membership and checkout do not expire with a chat check-in.

Earlier messages loads another 30 posts. New messages are fetched in batches of up to 100 every ten seconds while chat is visible, including while typing. The app keeps the scroll anchor and stays at the bottom when already there. New messages appear on the next refresh. Membership results come before discovery, with a separate 150-candidate limit for discovery.
