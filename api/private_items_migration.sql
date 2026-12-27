-- Home Storage: private items
-- Run ONCE in phpMyAdmin (database: home_storage). Do not run it twice.
--
-- An item marked private is visible only to the member who created it
-- (items.created_by). Nobody else sees it, including admins.

ALTER TABLE items
  ADD COLUMN is_private TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
  ADD INDEX idx_items_private (is_private, created_by);
