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

if (!in_array($_SERVER["REQUEST_METHOD"], ["GET", "DELETE"], true)) {
    header("Allow: GET, DELETE");
    historyJson(["error" => "ไม่รองรับ Method นี้"], 405);
}

try {
    // Clear history: admin only. Only activity_logs is touched, never items or borrow records.
    //   {"mode":"latest","count":N}  deletes the N most recent entries
    //   {"mode":"all"}               deletes every entry
    //   {"mode":"selected","ids":[..]} deletes just those entries
    if ($_SERVER["REQUEST_METHOD"] === "DELETE") {
        requireAdmin();
        $data = json_decode(file_get_contents("php://input"), true);
        if (!is_array($data)) historyJson(["error" => "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ"], 400);

        // Never delete history that belongs to another member's private item (the admin cannot see it either).
        $deletable = "(item_id IS NULL OR item_id NOT IN (" . hiddenItemIdsSql() . "))";

        $mode = $data["mode"] ?? "";
        if ($mode === "all") {
            $deleted = $pdo->exec("DELETE FROM activity_logs WHERE {$deletable}");
        } elseif ($mode === "latest") {
            $count = filter_var($data["count"] ?? null, FILTER_VALIDATE_INT);
            if ($count === false || $count < 1 || $count > 1000) {
                historyJson(["error" => "ຈຳນວນທີ່ຈະລົບຕ້ອງຢູ່ລະຫວ່າງ 1-1000 ລາຍການ"], 400);
            }
            $deleted = $pdo->exec("DELETE FROM activity_logs WHERE {$deletable} ORDER BY created_at DESC, id DESC LIMIT " . (int) $count);
        } elseif ($mode === "selected") {
            $ids = $data["ids"] ?? null;
            if (!is_array($ids) || count($ids) < 1 || count($ids) > 200) {
                historyJson(["error" => "ກະລຸນາເລືອກລາຍການ 1-200 ລາຍການ"], 400);
            }
            $clean = [];
            foreach ($ids as $id) {
                $valid = filter_var($id, FILTER_VALIDATE_INT);
                if ($valid === false || $valid < 1) historyJson(["error" => "ລະຫັດລາຍການບໍ່ຖືກຕ້ອງ"], 400);
                $clean[] = (int) $valid;
            }
            $clean = array_values(array_unique($clean));
            $statement = $pdo->prepare("DELETE FROM activity_logs WHERE {$deletable} AND id IN (" . implode(",", array_fill(0, count($clean), "?")) . ")");
            $statement->execute($clean);
            $deleted = $statement->rowCount();
        } else {
            historyJson(["error" => "ຮູບແບບການລົບບໍ່ຖືກຕ້ອງ"], 400);
        }
        historyJson(["message" => "ລົບປະຫວັດສຳເລັດ", "deleted" => (int) $deleted]);
    }

    $limit = filter_var($_GET["limit"] ?? 100, FILTER_VALIDATE_INT);
    if ($limit === false || $limit < 1) $limit = 100;
    $limit = min($limit, 200);

    $action = trim($_GET["action"] ?? "");
    $memberId = trim($_GET["memberId"] ?? "");
    $search = trim($_GET["q"] ?? "");

    // Logs of other members' private items are never shown (logs whose item no longer exists stay visible).
    $where = ["(i.id IS NULL OR " . itemVisibleSql("i") . ")"];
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
    if ($hint = privacySchemaHint($e)) {
        historyJson(["error" => $hint], 500);
    }
    historyJson(["error" => "ດຳເນີນການກັບປະຫວັດກິດຈະກຳບໍ່ສຳເລັດ"], 500);
}
