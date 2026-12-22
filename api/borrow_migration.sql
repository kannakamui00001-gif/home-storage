-- Home Storage: borrow_records table
-- Only needed on a NEW database. The table already exists in the current database.

CREATE TABLE IF NOT EXISTS borrow_records (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    item_id VARCHAR(100) NOT NULL,
    borrower_member_id INT NOT NULL,
    borrowed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    returned_by_member_id INT NULL,
    returned_at DATETIME NULL,
    INDEX idx_borrow_active (item_id, returned_at),
    INDEX idx_borrow_due (returned_at, borrowed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
