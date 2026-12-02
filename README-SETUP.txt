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
