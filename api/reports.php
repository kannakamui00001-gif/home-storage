<?php
require_once __DIR__ . "/auth_guard.php";
requireLogin();

header("Content-Type: application/json; charset=utf-8");
require_once "db.php";

function reportsJson(array $data, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER["REQUEST_METHOD"] !== "GET") {
    header("Allow: GET");
    reportsJson(["error" => "Method not allowed"], 405);
}

try {
    $visible = itemVisibleSql("i"); // private items of other members are left out of every total
    $summaryQuery = $pdo->query(
        "SELECT
            COUNT(*) AS totalRecords,
            COALESCE(SUM(quantity), 0) AS totalQuantity,
            COALESCE(SUM(CASE WHEN status = 'available' THEN quantity ELSE 0 END), 0) AS availableQuantity,
            COALESCE(SUM(CASE WHEN status = 'unknown' THEN quantity ELSE 0 END), 0) AS unknownQuantity
         FROM items i
         WHERE {$visible}"
    );
    $summary = $summaryQuery->fetch(PDO::FETCH_ASSOC) ?: [];

    $categoryQuery = $pdo->query(
        "SELECT
            COALESCE(NULLIF(TRIM(category), ''), 'ບໍ່ລະບຸໝວດໝູ່') AS category,
            COUNT(*) AS records,
            COALESCE(SUM(quantity), 0) AS quantity
         FROM items i
         WHERE {$visible}
         GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'ບໍ່ລະບຸໝວດໝູ່')
         ORDER BY quantity DESC, category ASC"
    );
    $byCategory = $categoryQuery->fetchAll(PDO::FETCH_ASSOC);

    $statusQuery = $pdo->query(
        "SELECT
            status,
            CASE
                WHEN status = 'available' THEN 'ພ້ອມໃຊ້ງານ'
                WHEN status = 'unknown' THEN 'ບໍ່ຮູ້ຕຳແໜ່ງ'
                ELSE 'ອື່ນໆ'
            END AS statusLabel,
            COUNT(*) AS records,
            COALESCE(SUM(quantity), 0) AS quantity
         FROM items i
         WHERE {$visible}
         GROUP BY status
         ORDER BY quantity DESC"
    );
    $byStatus = $statusQuery->fetchAll(PDO::FETCH_ASSOC);

    $locationQuery = $pdo->query(
        "SELECT
            l.id AS locationId,
            l.name AS location,
            COUNT(DISTINCT i.id) AS records,
            COALESCE(SUM(il.quantity), 0) AS quantity
         FROM item_locations il
         INNER JOIN locations l ON l.id = il.location_id
         INNER JOIN items i ON i.id = il.item_id
         WHERE {$visible}
         GROUP BY l.id, l.name
         ORDER BY quantity DESC, l.name ASC"
    );
    $byLocation = $locationQuery->fetchAll(PDO::FETCH_ASSOC);

    foreach ($summary as $key => $value) {
        $summary[$key] = (int) $value;
    }
    foreach ($byCategory as &$row) {
        $row["records"] = (int) ($row["records"] ?? 0);
        $row["quantity"] = (int) ($row["quantity"] ?? 0);
    }
    unset($row);
    foreach ($byStatus as &$row) {
        $row["records"] = (int) ($row["records"] ?? 0);
        $row["quantity"] = (int) ($row["quantity"] ?? 0);
    }
    unset($row);
    foreach ($byLocation as &$row) {
        $row["records"] = (int) ($row["records"] ?? 0);
        $row["quantity"] = (int) ($row["quantity"] ?? 0);
        $row["locationId"] = (int) ($row["locationId"] ?? 0);
    }
    unset($row);

    reportsJson([
        "summary" => $summary,
        "byCategory" => $byCategory,
        "byStatus" => $byStatus,
        "byLocation" => $byLocation
    ]);
} catch (Throwable $error) {
    error_log("Reports API error: " . $error->getMessage());
    if ($hint = privacySchemaHint($error)) {
        reportsJson(["error" => $hint], 500);
    }
    reportsJson(["error" => "ບໍ່ສາມາດສ້າງລາຍງານໄດ້ ກະລຸນາກວດສອບຕາຕະລາງ items, item_locations ແລະ locations"], 500);
}
