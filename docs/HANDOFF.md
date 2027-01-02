# D.A. Logistics app: handoff notes

For a new Claude chat picking up this project. Owner: Konnor Cleveland (CEO, sole owner since Dec 28, 2026). Client: SwiftX. Phoenix, AZ.

## Where things live
- Live app: https://dioamoree.github.io/da-logistics/ (GitHub Pages, deploys ~90s after a push to `main`)
- Repo: `dioamoree/da-logistics` (PUBLIC: never commit driver phones, backups, W-9 data or the records JSON)
- Firebase project `da-logistics`, free Spark plan: no Cloud Functions, no paid SMS (texts are `sms:` links)
- Tests: NOT in this repo (they contain private driver data). Konnor has a private `da-logistics-tests.zip`; ask him to attach it. Unzip next to the repo, then run one suite at a time:
  `cd tests && timeout 580 python3 X_fb_test.py ../da-logistics ../DA_Logistics_records_2026-12-19.json`
  (Playwright + `tests/mockfb.js`, a fake Firestore that mirrors the rules.)

## Pages
| Page | Who |
|---|---|
| index.html | Konnor (CEO dashboard) |
| driver.html?k=KEY | each driver (secret portal key) |
| apply.html | public job application |
| client.html?c=TOKEN | client portal |
| hrdash.html | Hailey Gibbs (HR role) |
| recruiter.html | recruiters |
| partner.html | Alonzo (partner role): safe published copy only, suggestions in `partnerlog`; Konnor's side is partnerlink.js. Needs the partner rules published |
| manager.html | Jessica (manager role, $18/hr clock in/out) |
| mentor.html?k=KEY | Sensen (mentor, view-only, no money) |
| leaderboard.html, stats.html | public |

## Code conventions
- index.html is one classic script. Add-ons are separate .js files using the `window.DA` bridge (S, save, merge, del, watch, section, toast, ledger, payPack, ...).
- CRITICAL: the `db.doc().set()` wrapper ignores `{merge:true}`. Use `DA.merge` for partial writes.
- On every deploy: bump `?v=` on changed scripts and `VERSION` in `sw.js` (live: `da-v31`).
- Design bar for every page: black/gold theme, damask background (`da-theme.css`, `body.dx`), gold SVG icons, no emoji, large-text mode (`html.uxT2`), overlays on documentElement, no `100vw`, works at 390px.
- Owner deliveries label: `'Konnor (CEO)'` (old rows `'Konnor & Bryan'` are read as Konnor's).
- Money rules: only `owner()` writes money records and settings. Driver-writable docs are checked by `drvOK()` (portal key).

## Publishing database rules (no Firebase CLI here)
1. Generate stripped rules: `git show origin/main:firebase/firestore.rules | grep -v '^\s*//' | sed 's/^\s*//' | grep -v '^$'`
2. Cloud browser (signed in as Konnor) → console.firebase.google.com/project/da-logistics/firestore/databases/-default-/security/rules, window 1040x900.
3. Click editor, Ctrl+A, type the full text, click Publish. Confirm a new "Today" entry appears.
Rules must be published whenever code that writes a new collection/field goes live, or saves fail ("stuck save" pop-up).
Last published: matches commit d9ee878 (730 lines), Dec 29, 2026 04:38 UTC.

## Recently shipped (Dec 2026)
- Dec 30: Home redesign (index.html `homeTop` / `homeTodo`): profit hero, Today / To pay / Clients owe, one to-do list (taps.js items + alerts, 4 max). The old "Needs action now" strip and "Client owes" card are gone.
- Dec 31: AFTER-TRIAL PAY. `drivers.gradAt` (first day at the new rate) is set automatically by trials.js when every goal is met. `drvRateOf(row)`/`drvRateFor(name,date)` in index.html pay `settings.rates.gradRate` ($1.00, dated like every rate) from that day; `gradBonus` 0/1 (dated) = whether show-up and clean-week bonuses still apply after trial. Always use these, never `ratesOn().driverRate`, for a driver's pay. Deleting a driver stamps `dRate`+`gr:1` on their rows. The contract and handbook text still say $0.80 (not changed; needs Konnor's review).
- Dec 31: `gradfx.js` = trial-complete celebration on driver.html (portal JSON `grad`), plays once, Replay card for 30 days. Same file: `mountRecap` = day recap pop-up from portal JSON `rec` (`dayRecap()` in index.html), once per delivery date, opt-out `gfx:off`.
- Dec 31: `trials.js` = Trial drivers card (top of Drivers) + alerts: stay / help / active / more / new, thresholds in RULE (Active = 10 days, 500 packages, 1% failed or less, no missed day in 14 days, paperwork done). `DA_TRIALS.page(d)` puts the same progress in the driver's portal JSON (`trial`), shown as "Your trial progress" on driver.html. Hiring cards' "Review due" now follows this too. Suggests only. Writes `drivers.trialCap` (read by onbx `capInfo`, 0 = no limit), `trialCapAt`, `trialTalk`, `status`. Replaces the old 7-day "Review trial" alert for Konnor.
- Dec 31: Recruiter page has "My recruits" (Pipeline, first tab): their own recruits' missing steps, first day, phone, one-tap text, notes, reminders. Data: `recstats` hires[].fu written by `recFollow()` in index.html (no pay, address, documents or private page links). A recruiter's text is a "Texted m/d/yy h:mm" line in their `leads/{appId}` notes; Konnor's and Hailey's lists read it (`leadToday`) and theirs shows `fu.tx`, so nobody is texted twice.
- Dec 31: `drivers.raiseAt` = after-trial rate started early by Konnor (profile > How they're paid). Counts in `gradOn()` like gradAt; the trial goals keep running.
- Dec 31: `photos.js` = photos waiting for approval: pop-up once per photo, Home card until answered; `upWait()` in index.html = sent but not approved (shown as "sent, approve it", never asked for again). Senders get a "Text Konnor" pop-up. Driver Home rebuilt: money card (#week), #today card, #trial, #recent, #tmr; pop-ups live in #sheet (openSheet/popNow); checklists removed; route tools in Help (#tools), streaks/goals/badges in Pay (#payFun).
- Dec 31: `approve.js` = drivers log their own deliveries (driver.html #report → `reports/`), Konnor approves in #repCard (fixed id `cd_<date>_<driverId>`, Send back with `why`, already-logged guard, Undo). Close the day leaves those drivers out.
- Dec 31: `closeday.js` = "Close the day" on Deliveries (+ Home reminder from 4 PM): one row per driver from intake/undeliv/reports/schedule, logs `deliveries/cd_<date>_<driverId>` and approves used reports; Undo. `hrapps.js` = Hailey's Applicants list on hrdash (steps published by hiring.js to `hrstats/applicants`; contact log shared in `hiring/{appId}`). Konnor keeps all hiring tools too. Packages page: Hand out first, count-in optional; Scan button opens on handing out and forgets the last driver after 30 minutes.
- Dec 31: Drivers no longer scan packages. `drvcode.js` = pickup QR (`DADR-` + 12 letters from the driver id, not a secret). Konnor scans it on Assign or in the Scan window, then scans packages. Assigned = handed over everywhere (no "not scanned/loaded" checks). `scans/` is history only. Driver page polls for new packages while waiting; hired drivers get the Today page from their first day.
- Dec 31: `crew.js` on CEO Home: Ready but not started (Set first day writes `schedule`), 7 PM crew check, alert. `drivers.hiredAt/startTxt/noStart`. Drivers hired from the apply link (`a_` ids) are now counted in New hires, tiers, streaks, challenges, open spots.
- Dec 31: Applicants list (hiring.js): grouped in progress / not started, texts name the missing steps and include the page link, texting is logged to hiring/{appId} with Undo, Text next button, Hire anyway under More. Applicant page: plate and insurance photos can come from the gallery, plate number saves without the photo.
- Dec 30: Pickup times are 10:00 AM-3:00 PM everywhere (applicant.js, driver.html, onbx.js, pickslot.js, hrdash.html, spots.js).
- Dec 30: Clients list `settings/payers` {list:[{name,from,day,next}]} drives client balances, due dates and alerts (clientpay.js). No list = per account.
- Dec 30: Stuck-start card + "Fix this device" (localStorage.daSafe: memory cache, long polling). Driver saves use `DA.saveDrv(id, patch)`, never a whole-record rewrite.
- Bryan Corredor removed (left, paid out). Konnor must tap "Finish the ownership change" on Home once: it downloads a backup first, then cleans Bryan's records. Guard: `settings/migrations.bryanRemoved`.
- Same-address packages: client $0.40 / driver $0.05 each from 2026-12-23 (`sameClientRate`, `sameDriverRate`). Drivers don't see the discount (`sameShowDrivers` false).
- Client payments on Payroll (`clientpay.js`, collection `clientpay`): billed / paid / left per account week, applied oldest week first. Does NOT auto-mark invoices paid (that would change driver pay).
- Manager dashboard for Jessica (role `manager`).
- Earlier: hiring/onboarding, public stats, mentor dashboard, efficiency and innovation batches, bulk mark delivered, damask backgrounds.

## Open items
- Konnor to do in the app: add Jessica in Team → Manager access (dalogistics.manager@gmail.com) and link her driver record.
- Konnor must turn on 2-step verification on his Google account before Jan 3, 2027, or lose Firebase console access.
- Known failing tests (pre-existing): reply_inv "crew list shows it was answered", "payment terms 14 days". client "Clients tab open count" is flaky.
- Saved for later: live SwiftX tracking (SwiftX Driver has no public API).

## Working rules Konnor set
- Use parallel helpers for big batches, but keep usage low. Message him when things go live instead of frequent check-ins.
- Don't ask approval for routine work. Do confirm permanent deletions and real-records changes.
- Never ask for or type passwords. W-9s (full SSNs) are owner-only. No fake or inflated numbers.
