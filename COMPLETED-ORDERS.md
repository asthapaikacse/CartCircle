# GateBasket order history

Apply the patch over the AutoQR web release. Copy the folders into the repository root, including lib/lifecycle.mjs. Commit and deploy to Vercel. There are no new settings, scheduled tasks or migrations. The Android launcher uses the same site.

Orders lists active carts and unresolved obligations. Account → Order history has All, Completed, Cancelled, Expired and Excluded filters with pages of 20. History shows personal amounts and items only. Archived carts retain audit records. Participants can still export their data.

On refresh, GateBasket archives Open and Locked carts at or after cutoff if no funds, pending amounts, transfers, credits, refunds or disputes require attention. This includes empty carts. Submit your quote before cutoff. Cancelled carts move to history once obligations clear. No background scheduler runs while the site is idle. Existing eligible carts are processed when a participant next loads the app.

Collecting, Placing, Placed and Pickup remain until the participants resolve the order. For an overdue checkout, check the store before recording a purchase or confirming that no order was placed. Orders and the notification bell show reminders. A same-store warning applies to a new active cart in the same circle. Confirming allows a separate order.

Test with npm run build, npm test and npm run load. The local load check is not a production capacity measurement.
