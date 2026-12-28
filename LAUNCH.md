# GateBasket release candidate • 28 December 2026

Use a small private pilot first. This package contains no live secrets. Existing sessions expire on the privacy revision change. Users must sign in and accept the updated notice again. Review policy wording with a qualified adviser for the regions you serve.

## Before changing main

1. Keep your working deployment and record its commit. Back up Neon, rehearse restore on an isolated branch, and save your current environment configuration privately. Do not change APP_SECRET for this update. Check for duplicate linked identities with the read-only query below. If it returns rows, stop and reconcile ownership before enabling this version. The new unique index will otherwise fail to build. First API use creates indexes with the database role in lib/db.mjs. Test the cold start on a copy of your database.
   
       SELECT count(*) FROM users WHERE profile->>'googleSub' IS NOT NULL GROUP BY profile->>'googleSub' HAVING count(*) > 1;

2. Keep DATABASE_URL (pooled Neon), APP_SECRET (random, at least 32 characters), OPERATOR_NAME, PRIVACY_EMAIL, and REVIEWER_EMAIL (trusted moderator's lowercase address). Check that the moderator can log in. Use separate credentials and database in staging. Never commit .env, OAuth credentials or local demo data.
3. In Google Cloud use the web client with origin https://cartcircle-n5cs.vercel.app and redirect https://cartcircle-n5cs.vercel.app/api/cart exactly. The default APP_ORIGIN is that origin. For a separate staging site set APP_ORIGIN to its stable HTTPS origin without trailing slash and register its callback separately. Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel before deploying. A random preview URL will fail the origin check.
4. For Gmail only, set ENABLE_EMAIL_OTP=false. This locks out existing email-only users without Gmail. Before migrating those users, keep a verified Resend MAIL_FROM and RESEND_API_KEY and set ENABLE_EMAIL_OTP=true. With a resend.dev sender only, set RESEND_TEST_EMAIL to the actual Resend account address for operator testing. This is unsuitable for general email access. Rebuild after changes. The build stops in Vercel production if no sign-in method is configured.
5. Check hosting terms and billing before launch. Vercel Hobby is restricted to personal or non-commercial use. Review https://vercel.com/legal/terms and https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance. Inspect actual free-tier usage and alerts. The app polls while active, and push alerts remain best effort.

## Apply the patch on Windows

Start with a clean copy of main. In File Explorer extract the patch into a separate folder. Open it and copy its contents directly beside your existing package.json. Merge the subfolders and replace matching files. Keep .git and any local secrets. Never delete an entire folder. If you have custom edits review the differences first. The full ZIP contains a GateBasket folder instead. Use just one ZIP. In PowerShell at the project root run

    git status
    git switch -c gatebasket-release
    npm.cmd ci
    npm.cmd run build
    npm.cmd test
    npm.cmd run load
    git add -- api lib public legal tests checks build.mjs README.md GOOGLE-SETUP.md LAUNCH.md .env.example .github/workflows/regression.yml
    git diff --cached --stat
    git diff --cached --check
    git commit -m "Harden sign-in, cart settlement and community access"
    git push -u origin gatebasket-release

Open a GitHub pull request into main. The included Actions workflow runs build, regression, local concurrency and a runtime dependency audit. Check account quotas before enabling Actions. Review changes, run staging checks and merge only after passing. If uploading through GitHub's web UI, use Add file → Upload files on a new branch. Drag the extracted files and subfolders together, preserving paths. Hidden files may need separate upload. Confirm api/cart.js and public/app.js appear at those paths. The workflow and .env.example are optional for runtime. Never upload the ZIP itself. Confirm Vercel's new deployment is Ready and its source commit matches the merge.

## Verification and rollback

- Local checks used Node 24 and the existing installed dependencies. Local and simulated production builds passed. Nine automated tests passed, including mocked Google callbacks, OTP, invitations, isolation, stale updates, approvals, refunds, chat, optional GPS, 900 m maximum and pickup. The final local in-memory PGlite run returned 100 successful state reads with p95 of 572 ms. Exactly 10 of 100 join attempts succeeded with 10 slots left. PGlite serialises database work. This does not measure production concurrency or real network latency.
- A separate HTTP smoke test passed with two local accounts. To repeat on Windows run the following commands in PowerShell. Use fictional data only.

      $env:TEST_DB='1'
      $env:PORT='3430'
      npm.cmd run dev

  From another terminal in the project run

      node checks/http.mjs
      python -m pip install playwright
      python -m playwright install chromium
      python checks/browser.py

  Browser automation was not run successfully here because Chromium was missing and its download was blocked. Run it and check actual mobile devices. Local demo codes are never a production feature.
- Before public access test two real Gmail accounts with separate browsers on staging. Check consent, cancellation, hidden invite through Google, concurrent edits, blocked chat, suspension, optional location, pickup reminder, exact split, invalid pickup code, refunds, logout everywhere and deletion. Verify live email separately if enabled. Check unauthenticated privacy and terms links and support email. Test real push only with consenting devices. Verify that Google permits the intended audience.
- Use an isolated staging database for realistic concurrent traffic. Monitor Vercel errors, latency and timeouts, Neon connections, lock waits, storage and quotas. A 100-person production load test, live OAuth, dependency audit and backup recovery remain outstanding. Start small. Pause expansion on unexpected errors, cost spikes or inconsistent balances. Roll back the Vercel deployment to the recorded build and restore matching settings if needed. Keep the added indexes. Reconcile orders before any data restore.
- Assign a human reviewer for disputes, abuse and account changes. Set response times, deletion schedules, incident contacts and a backup expiry policy. This pilot limits circles to 250 members and 250 pending requests, shows all memberships plus up to 150 discovery candidates and 100 orders per state response, and has no automatic long-term record purge. Check these limits before expansion. Payment records are member declarations. GateBasket does not verify bank settlement or guarantee refunds. Avoid high-value transactions. Do not use live funds for testing.
