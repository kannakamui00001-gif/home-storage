<?php
require_once __DIR__ . "/auth_guard.php";
requireLogin();

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

header("Content-Type: application/json; charset=utf-8");
require_once "db.php";

function historyJson(array $data, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER["REQUEST_METHOD"] !== "GET") {
    header("Allow: GET");
    historyJson(["error" => "ไม่รองรับ Method นี้"], 405);
}

try {
    $limit = filter_var($_GET["limit"] ?? 100, FILTER_VALIDATE_INT);
    if ($limit === false || $limit < 1) $limit = 100;
    $limit = min($limit, 200);

    $action = trim($_GET["action"] ?? "");
    $memberId = trim($_GET["memberId"] ?? "");
    $search = trim($_GET["q"] ?? "");

    $where = [];
    $params = [];

    if ($action !== "" && in_array($action, ["create", "update", "delete", "borrow", "return"], true)) {
        $where[] = "al.action = :action";
        $params["action"] = $action;
    }

    if ($memberId !== "" && ctype_digit($memberId)) {
        $where[] = "al.member_id = :member_id";
        $params["member_id"] = (int) $memberId;
    }

    if ($search !== "") {
        $where[] = "(al.description LIKE :search_description OR m.name LIKE :search_member OR i.name LIKE :search_item OR al.item_id LIKE :search_id)";
        $term = "%" . $search . "%";
        $params["search_description"] = $term;
        $params["search_member"] = $term;
        $params["search_item"] = $term;
        $params["search_id"] = $term;
    }

    $sql = "SELECT
                al.id,
                al.item_id AS itemId,
                al.member_id AS memberId,
                COALESCE(m.name, 'ບໍ່ລະບຸສະມາຊິກ') AS memberName,
                COALESCE(i.name, '') AS itemName,
                al.action,
                al.description,
                al.created_at AS createdAt
            FROM activity_logs al
            LEFT JOIN members m ON m.id = al.member_id
            LEFT JOIN items i ON i.id = al.item_id";

    if (count($where) > 0) {
        $sql .= " WHERE " . implode(" AND ", $where);
    }

    $sql .= " ORDER BY al.created_at DESC, al.id DESC LIMIT " . (int) $limit;

    $statement = $pdo->prepare($sql);
    $statement->execute($params);
    $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

    historyJson(["activities" => $rows]);
} catch (Throwable $e) {
    error_log($e->getMessage());
    historyJson(["error" => "ບໍ່ສາມາດໂຫຼດປະຫວັດກິດຈະກຳໄດ້"], 500);
}
