HOME STORAGE - FAMILY MEMBER MANAGEMENT UPDATE

Files in this update:
- index.html
- style.css
- app.js
- api/items.php (updated)
- api/members.php (new)
- api/current_member.php (new)
- api/members_migration.sql (run once)

INSTALL
1. Make a backup copy of your current C:\xampp\htdocs\home-storage folder.
2. In phpMyAdmin, select database `home_storage` and run the SQL in:
   api/members_migration.sql
   This adds `members.is_active` for safely disabling members without deleting history.
   Run it only once.
3. Copy the files from this update into your existing project folder, keeping the same paths.
   Overwrite index.html, style.css, app.js and api/items.php.
   Add api/members.php and api/current_member.php.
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

The existing dashboard activity cards and History section remain demo/placeholder content; this update connects the database records but does not build the history screen.
