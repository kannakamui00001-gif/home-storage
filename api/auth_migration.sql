-- Home Storage: login system migration
-- Run ONCE in phpMyAdmin (database: home_storage). Do not run it twice.
--
-- 1) PIN + role columns on members
-- 2) The oldest active member becomes the first admin (change it below if needed)
-- 3) A small table used to lock an account after too many wrong PINs

ALTER TABLE members
  ADD COLUMN pin_hash VARCHAR(255) NULL AFTER name,
  ADD COLUMN role ENUM('admin','member') NOT NULL DEFAULT 'member' AFTER pin_hash;

-- First admin = the first active member. To choose someone else instead, run:
--   UPDATE members SET role = 'admin' WHERE id = <id>;
UPDATE members SET role = 'admin' ORDER BY is_active DESC, id ASC LIMIT 1;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  member_id INT NULL,
  ip_address VARCHAR(45) NOT NULL,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attempt_member (member_id, attempted_at),
  INDEX idx_attempt_ip (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Emergency recovery (locked out of every admin account):
--   UPDATE members SET role = 'admin', pin_hash = NULL WHERE id = <id>;
--   then open the site, choose that member and set a new PIN.
