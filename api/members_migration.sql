-- Run this once in phpMyAdmin, database: home_storage
-- Adds a soft-disable flag so member history is never deleted.
ALTER TABLE members
    ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER name;
