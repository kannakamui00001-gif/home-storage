<?php
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
header("Content-Type: application/json; charset=utf-8");
require_once "db.php";

function borrowJson(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function writeBorrowActivity(PDO $pdo, string $itemId, int $memberId, string $action, string $description): void
{
    // Activity history is supplementary: a schema/enum mismatch must not cancel
    // the authoritative borrow_records transaction.
    try {
        $log = $pdo->prepare("INSERT INTO activity_logs (item_id, member_id, action, description) VALUES (?, ?, ?, ?)");
        $log->execute([$itemId, $memberId, $action, $description]);
    } catch (Throwable $logError) {
        error_log("Borrow activity log write failed: " . $logError->getMessage());
    }
}

function currentBorrowMember(PDO $pdo): int
{
    $id = filter_var($_SESSION["current_member_id"] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) borrowJson(["error" => "ກະລຸນາເລືອກສະມາຊິກກ່ອນ"], 401);
    $check = $pdo->prepare("SELECT id FROM members WHERE id = ? AND is_active = 1");
    $check->execute([$id]);
    if (!$check->fetchColumn()) {
        unset($_SESSION["current_member_id"]);
        borrowJson(["error" => "ສະມາຊິກບໍ່ພ້ອມໃຊ້ງານ ກະລຸນາເລືອກໃໝ່"], 401);
    }
    return (int)$id;
}

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS borrow_records (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    item_id VARCHAR(100) NOT NULL,
    borrower_member_id INT NOT NULL,
    borrowed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    returned_by_member_id INT NULL,
    returned_at DATETIME NULL,
    INDEX idx_borrow_active (item_id, returned_at),
    INDEX idx_borrow_due (returned_at, borrowed_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    $method = $_SERVER["REQUEST_METHOD"];
    if ($method === "GET") {
        $stmt = $pdo->query("SELECT br.id, br.item_id AS itemId, i.name AS itemName, i.category,
            br.borrower_member_id AS borrowerId, bm.name AS borrowerName, br.borrowed_at AS borrowedAt,
            br.returned_by_member_id AS returnedById, rm.name AS returnedByName, br.returned_at AS returnedAt
            FROM borrow_records br JOIN items i ON i.id = br.item_id
            LEFT JOIN members bm ON bm.id = br.borrower_member_id
            LEFT JOIN members rm ON rm.id = br.returned_by_member_id
            ORDER BY br.borrowed_at DESC, br.id DESC LIMIT 500");
        borrowJson(["records" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($method !== "POST") {
        header("Allow: GET, POST");
        borrowJson(["error" => "Method ນີ້ບໍ່ຮອງຮັບ"], 405);
    }
    $memberId = currentBorrowMember($pdo);
    $data = json_decode(file_get_contents("php://input"), true);
    if (!is_array($data)) borrowJson(["error" => "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ"], 400);
    $itemId = trim((string)($data["itemId"] ?? ""));
    $action = $data["action"] ?? "";
    if ($itemId === "" || !in_array($action, ["borrow", "return"], true)) borrowJson(["error" => "ຂໍ້ມູນລາຍການບໍ່ຄົບ"], 400);

    $pdo->beginTransaction();
    $itemStmt = $pdo->prepare("SELECT id, name, status FROM items WHERE id = ? FOR UPDATE");
    $itemStmt->execute([$itemId]);
    $item = $itemStmt->fetch(PDO::FETCH_ASSOC);
    if (!$item) {
        $pdo->rollBack();
        borrowJson(["error" => "ບໍ່ພົບສິ່ງຂອງນີ້"], 404);
    }

    $activeStmt = $pdo->prepare("SELECT id FROM borrow_records WHERE item_id = ? AND returned_at IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE");
    $activeStmt->execute([$itemId]);
    $active = $activeStmt->fetchColumn();

    if ($action === "borrow") {
        if ($active) {
            $pdo->rollBack();
            borrowJson(["error" => "ສິ່ງຂອງນີ້ມີຄົນນຳໄປໃຊ້ແລ້ວ"], 409);
        }
        if ($item["status"] !== "available") {
            $pdo->rollBack();
            borrowJson(["error" => "ສິ່ງຂອງນີ້ບໍ່ຢູ່ໃນສະຖານະພ້ອມໃຊ້ງານ"], 409);
        }
        $insert = $pdo->prepare("INSERT INTO borrow_records (item_id, borrower_member_id) VALUES (?, ?)");
        $insert->execute([$itemId, $memberId]);
        writeBorrowActivity($pdo, $itemId, $memberId, "borrow", "ເອົາ {$item['name']} ໄປໃຊ້ງານ");
        $message = "ບັນທຶກການນຳໄປໃຊ້ງານແລ້ວ";
    } else {
        if (!$active) {
            $pdo->rollBack();
            borrowJson(["error" => "ສິ່ງຂອງນີ້ບໍ່ມີລາຍການຄ້າງຄືນ"], 409);
        }
        $update = $pdo->prepare("UPDATE borrow_records SET returned_by_member_id = ?, returned_at = NOW() WHERE id = ? AND returned_at IS NULL");
        $update->execute([$memberId, $active]);
        if ($update->rowCount() !== 1) {
            $pdo->rollBack();
            borrowJson(["error" => "ລາຍການນີ້ຖືກຄືນແລ້ວ ກະລຸນາໂຫຼດໃໝ່"], 409);
        }
        writeBorrowActivity($pdo, $itemId, $memberId, "return", "ເອົາ {$item['name']} ມາຄືນ");
        $message = "ບັນທຶກການຄືນສຳເລັດ";
    }
    $pdo->commit();
    borrowJson(["message" => $message]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log($e->getMessage());
    borrowJson(["error" => "ເກີດຂໍ້ຜິດພາດໃນລະບົບຢືມ-ຄືນ"], 500);
}
