HOME STORAGE - FAMILY MEMBER MANAGEMENT UPDATE

Files in this update:
- index.html
- style.css
- app.js
- api/items.php (updated)
- api/members.php (new)
- api/current_member.php (new)
- api/history.php (new Activity History API)
- api/members_migration.sql (only if not run previously)

INSTALL
1. Make a backup copy of your current C:\xampp\htdocs\home-storage folder.
2. If you have NOT already run the member migration from the previous update,
   select database `home_storage` in phpMyAdmin and run api/members_migration.sql once.
   If the members.is_active column already exists, do NOT run it again.
3. Copy the files from this update into your existing project folder, keeping the same paths.
   Overwrite index.html, style.css, app.js and api/items.php.
   Add api/members.php, api/current_member.php and api/history.php.
4. Keep your existing api/db.php and api/locations.php files. They are not included in this update.
5. Start Apache and MySQL in XAMPP, then open:
   http://localhost/home-storage/

HOW IT WORKS
- Click "ຈັດການສະມາຊິກ" beside the member selector to add or rename family members.
- Select a member from the dropdown to store the selection in the PHP session.
- Creating an item stores that member's ID in items.created_by.
- Creating, editing and deleting an item writes that member's ID to activity_logs.member_id.
- Deactivating a member is a soft-disable. The member row and old item/activity references remain in the database.

IMPORTANT
This is the simple family dropdown approach (not password login). It records which selected family profile is active, but it does not verify who is physically using the computer. Anyone with access to the app can choose another active member.

The Dashboard recent-activity list and History screen now read real records from activity_logs.
The History screen supports keyword search and filters by action and member. It displays up to the latest 200 matching records.


Activity History update:
- The new api/history.php endpoint reads activity_logs and joins members/items.
- The History page and Dashboard recent-activity list now load real activity rows.
- Search and filters support action type and member.
- No additional SQL migration is needed for this history-page update.
- Existing rows where member_id is NULL will display as "ບໍ່ລະບຸສະມາຊິກ".

UPDATE: INVENTORY SEARCH
- Search item name, item code, category, status, and full storage-location path.
- Filter by category, status, and storage location.
- Use the clear button to reset all search conditions.
- No database migration is required for this update.


FEATURE UPDATE: REPORTS + LIVE DASHBOARD
========================================
- Added api/reports.php. It reads item totals, available/unknown quantities, category totals, status totals, and stored quantities by location from the existing database.
- Dashboard summary cards now load from the database instead of fixed sample numbers.
- Reports page includes summaries by category, status, and storage location.
- Dashboard and reports reload after item/location changes and when the app starts.
- No database migration is required.

INSTALLATION
1. Back up your current home-storage folder.
2. Extract this ZIP and copy the included files into your existing project folder, replacing files when prompted.
3. Keep your existing api/db.php and api/locations.php files; they are not included in this update.
4. Make sure the new api/reports.php is copied into your existing api folder.
5. Open the app through XAMPP (for example http://localhost/home-storage/), not by opening index.html directly.
6. Refresh the page. Open Reports from the left menu.

NOTES
- Reports use quantity as the number of physical pieces and also show the number of item records.
- The borrowed-items card was replaced with item-record count because the borrow/return feature has not been implemented yet.
- This update was syntax-checked, but it has not been integration-tested against your local MySQL database.

BACKUP & RESTORE UPDATE
- New page: Backup & Restore.
- Download a full database backup as a JSON file from api/backup.php?download=1.
- Restore accepts only this application's supported JSON backup format, validates the table/column structure, and uses a database transaction.
- Restore replaces current table data. Always download a fresh backup before restoring.
- No database migration is required. Keep your existing api/db.php and api/locations.php.
- PHP upload_max_filesize and post_max_size should allow at least 25M if your backup is large.
- Use only on a trusted local environment; do not expose this backup/restore endpoint publicly without authentication and access controls.


Borrow & Return feature (added):
- A new api/borrow.php endpoint creates the borrow_records table automatically on first use.
- The currently selected active member is recorded as the borrower or returner; a member must be selected before either action.
- An item with an active borrow cannot be borrowed again, edited, or deleted until returned.
- The Borrowed section lists active items. The Notifications section flags records at or beyond 24 hours while the web page is open.
- The page refreshes the overdue calculation every minute while open; no background/email/push notification is configured.
- Borrow and return events are written to activity_logs and appear in History.
- The backup system includes borrow_records automatically after the table has been created.

BORROW & RETURN POLISH (DEC 2026)
- The inventory status filter now includes "ກຳລັງໃຊ້ງານ".
- Available-item totals exclude items that have an active borrow record.
- While the web app remains open, borrow records are refreshed from the database every 60 seconds; the 24-hour overdue list and navigation count update automatically.
- The 24-hour reminder is shown inside this web app only. It does not send browser push, email, or alerts while the web app is closed.
- Keep your existing api/db.php so your local database connection settings are preserved.


LOGIN SYSTEM UPDATE (DEC 2026)
==============================
Members now log in with their name + a 4-6 digit PIN. The old "select active member" dropdown is gone.

FILES IN THIS UPDATE
- index.html, style.css, app.js                         (replace)
- api/auth.php, api/auth_guard.php                      (new)
- api/auth_migration.sql                                (new, run once)
- api/borrow_migration.sql                              (new, only for a brand-new database)
- api/items.php, locations.php, members.php, history.php, reports.php,
  backup.php, borrow.php, current_member.php            (replace)
- Keep your existing api/db.php. It is not part of this update.

INSTALL
1. Back up the database first: Backup & Restore page, "Download Backup".
2. Copy the files above into C:\xampp\htdocs\home-storage, keeping the same paths.
3. In phpMyAdmin, select database `home_storage` and run api/auth_migration.sql ONCE.
   It adds members.pin_hash and members.role, makes the oldest active member the first admin,
   and creates the login_attempts table. Running it twice fails on "duplicate column": that is harmless.
   To make someone else the admin: UPDATE members SET role = 'admin' WHERE id = <id>;
4. Open http://localhost/home-storage/ , choose the ADMIN name first and set its PIN
   (an account with no PIN can be claimed by whoever opens the page first).
5. Everyone else picks their name and sets their own PIN on first visit.

HOW IT WORKS
- Roles: admin = everything, plus manage members (add, rename, enable/disable, set role, reset PIN)
  and Backup & Restore. member = items, locations, borrow/return, history, reports.
- First visit: an account without a PIN asks the person to create one.
- Admin "reset PIN" clears the PIN, so that person sets a new one at their next login.
- Anyone can change their own PIN with the "ປ່ຽນ PIN" button.
- Obvious PINs (0000, 1234, 4321, 123456 ...) are refused.
- 5 wrong PINs for one member, or 20 from one device, lock logging in for 15 minutes.
- Session ends after 8 hours without use, or when the member is disabled.
- Every API now needs a login (401 otherwise). Item and borrow history use the logged-in member,
  so the recorded person can no longer be changed from the browser.
- An admin cannot disable, demote or reset the PIN of their own account, so one admin always remains.

NOTES AND LIMITS
- A 4-6 digit PIN is easy to guess if someone has unlimited tries; the lock-out above is what protects it.
  This is meant for a home network, not for the open internet.
- Backup files contain the PIN hashes (members table). Treat backup files as private.
- Backups made BEFORE this update cannot be restored into the new structure (column mismatch message).
  Download a new backup after installing. login_attempts is never part of a backup.
- Resetting someone's PIN does not log out a session they already have open; disabling the member does.
- borrow.php no longer creates the borrow_records table itself. A new database needs api/borrow_migration.sql.

LOCKED OUT OF EVERY ADMIN ACCOUNT (run in phpMyAdmin):
  UPDATE members SET role = 'admin', pin_hash = NULL WHERE id = <id>;
  Then open the site, choose that name and set a new PIN.
  To clear a login lock-out:  DELETE FROM login_attempts;


CLEAR ACTIVITY HISTORY (DEC 2026)
=================================
Admins get a "ລົບປະຫວັດ" button on the History page: delete the latest 10 / 50 / 100 entries, or everything.
- Only the activity_logs table is affected. Items, locations, members and borrow records are untouched.
- Cannot be undone: download a Backup first. Members who are not admin do not see the button and the
  server refuses the request (403).
- Delete only some entries: admins also see a checkbox on every row of the History table.
  Tick the rows (or the top checkbox for all shown rows), then press "ລົບທີ່ເລືອກ".
  Works together with the search/filter boxes, so you can filter first and then tick.
- No database change is needed. Files: index.html, style.css, app.js, api/history.php.


PRIVATE ITEMS (DEC 2026)
========================
When adding or editing an item, tick "ສິ່ງຂອງສ່ວນຕົວ". A private item is visible ONLY to the member who added it.
Other members and admins do not see it on any page, in search, dashboard totals, reports, borrow lists or history.

INSTALL
1. Copy the files in this update over the existing ones (keep your api/db.php).
2. Run api/private_items_migration.sql ONCE in phpMyAdmin (database home_storage).
3. Download a NEW backup afterwards (see "Backups" below). Press Ctrl+F5 in the browser.

RULES
- Only the member who added an item (items.created_by) can make it private or public again.
  Items that were added before accounts existed (no owner) cannot be made private.
- Private items leave no trace in the activity history: nothing is logged for them, and the history
  they had before being made private is deleted. Deleting a private item removes its history too.
- The owner can still borrow/return and edit their own private items. An item that is currently in use
  cannot be edited, so it cannot be switched to private until it is returned (existing rule).
- Admin "clear history" never deletes history that belongs to somebody else's private item.
- If a member is disabled, their private items stay hidden until the member is enabled again.

BACKUPS (important)
- Backup files do NOT contain private items (the admin can read the file, so they must stay out).
  Restore does not delete private items either. The result: private items are not protected by the backup.
  If the whole database is lost, private items are lost with it. Keep your own copy of the database
  (phpMyAdmin > Export) if they matter.
- Backups made before this update cannot be restored (the items table has a new column).

LIMITS
- This hides items inside the application. It is not encryption: anyone who can open the database
  directly (phpMyAdmin, MySQL Workbench) can still read everything.
- A location that only holds somebody's private item still cannot be deleted. The message says the
  location still has items, without saying whose or which.
