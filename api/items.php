<?php
require_once __DIR__ . "/auth_guard.php";
requireLogin();

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

header("Content-Type: application/json; charset=utf-8");

require_once "db.php";

function sendJson(array $data, int $statusCode = 200)
{
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function readJsonBody()
{
    $raw = file_get_contents("php://input");
    $data = json_decode($raw, true);

    if (!is_array($data)) {
        sendJson(["error" => "ข้อมูล JSON ไม่ถูกต้อง"], 400);
    }

    return $data;
}

function validateItemData( array $data)
{
    $name = trim($data["name"] ?? "");
    $category = trim($data["category"] ?? "");
    $type = $data["type"] ?? "";
    $quantity = filter_var(
        $data["quantity"] ?? null,
        FILTER_VALIDATE_INT
    );
    $status = $data["status"] ?? "";
    $storageLocations = $data["storageLocations"] ?? [];

    // null = not sent (keep the current value when editing)
    $isPrivate = null;
    if (array_key_exists("isPrivate", $data)) {
        $isPrivate = filter_var($data["isPrivate"], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
        if ($isPrivate === null) {
            sendJson(["error" => "ຄ່າສິ່ງຂອງສ່ວນຕົວບໍ່ຖືກຕ້ອງ"], 400);
        }
    }

    if ($name === "" || $category === "") {
        sendJson(["error" => "กรุณากรอกชื่อและหมวดหมู่สิ่งของ"], 400);
    }

    if (!in_array($type, ["individual", "quantity"], true)) {
        sendJson(["error" => "ประเภทสิ่งของไม่ถูกต้อง"], 400);
    }

    if ($quantity === false || $quantity < 1 || $quantity > 999999) {
        sendJson(["error" => "จำนวนสิ่งของไม่ถูกต้อง"], 400);
    }

    if ($type === "individual" && $quantity !== 1) {
        sendJson(["error" => "สิ่งของแบบแยกชิ้นต้องมีจำนวนเท่ากับ 1"], 400);
    }

    if (!in_array($status, ["available", "unknown"], true)) {
        sendJson(["error" => "สถานะสิ่งของไม่ถูกต้อง"], 400);
    }

    if (!is_array($storageLocations)) {
        sendJson(["error" => "ข้อมูลตำแหน่งจัดเก็บไม่ถูกต้อง"], 400);
    }

    $cleanLocations = [];
    $usedLocationIds = [];
    $storedQuantity = 0;

    foreach ($storageLocations as $entry) {
        if (!is_array($entry)) {
            sendJson(["error" => "ข้อมูลตำแหน่งจัดเก็บไม่ถูกต้อง"], 400);
        }

        $locationId = trim($entry["locationId"] ?? "");
        $locationQuantity = filter_var(
            $entry["quantity"] ?? null,
            FILTER_VALIDATE_INT
        );

        if ($locationId === "") {
            sendJson(["error" => "กรุณาเลือกตำแหน่งจัดเก็บให้ครบ"], 400);
        }

        if (
            $locationQuantity === false ||
            $locationQuantity < 1 ||
            $locationQuantity > 999999
        ) {
            sendJson(["error" => "จำนวนในตำแหน่งจัดเก็บไม่ถูกต้อง"], 400);
        }

        if (in_array($locationId, $usedLocationIds, true)) {
            sendJson(["error" => "ห้ามเลือกตำแหน่งจัดเก็บเดิมซ้ำ"], 400);
        }

        $usedLocationIds[] = $locationId;
        $storedQuantity += $locationQuantity;

        $cleanLocations[] = [
            "locationId" => $locationId,
            "quantity" => $locationQuantity
        ];
    }

    if (
        count($cleanLocations) > 0 &&
        $storedQuantity !== $quantity
    ) {
        sendJson([
            "error" => "จำนวนในตำแหน่งต่าง ๆ ต้องรวมกันเท่ากับจำนวนสิ่งของทั้งหมด"
        ], 400);
    }

    if ($status === "available" && count($cleanLocations) === 0) {
        sendJson([
            "error" => "สิ่งของที่พร้อมใช้งานต้องระบุตำแหน่งจัดเก็บ"
        ], 400);
    }

    return [
        "name" => $name,
        "category" => $category,
        "type" => $type,
        "quantity" => $quantity,
        "status" => $status,
        "isPrivate" => $isPrivate,
        "storageLocations" => $cleanLocations
    ];
}

function checkLocations(PDO $pdo, array $storageLocations)
{
    if (count($storageLocations) === 0) {
        return;
    }

    $statement = $pdo->prepare(
        "SELECT id
         FROM locations
         WHERE id = :id AND type <> 'house'"
    );

    foreach ($storageLocations as $entry) {
        $statement->execute(["id" => $entry["locationId"]]);

        if (!$statement->fetch(PDO::FETCH_ASSOC)) {
            sendJson([
                "error" => "ไม่พบตำแหน่งจัดเก็บที่เลือก หรือเลือกบ้านเป็นตำแหน่งโดยตรง"
            ], 400);
        }
    }
}

function insertItemLocations(PDO $pdo, string $itemId, array $storageLocations)
{
    $statement = $pdo->prepare(
        "INSERT INTO item_locations (item_id, location_id, quantity)
         VALUES (:item_id, :location_id, :quantity)"
    );

    foreach ($storageLocations as $entry) {
        $statement->execute([
            "item_id" => $itemId,
            "location_id" => $entry["locationId"],
            "quantity" => $entry["quantity"]
        ]);
    }
}

function requireCurrentMember(PDO $pdo): int
{
    $memberId = filter_var(
        $_SESSION["current_member_id"] ?? null,
        FILTER_VALIDATE_INT
    );

    if (!$memberId || $memberId < 1) {
        sendJson(["error" => "ກະລຸນາເລືອກສະມາຊິກກ່ອນບັນທຶກ"], 401);
    }

    $check = $pdo->prepare(
        "SELECT id FROM members WHERE id = :id AND is_active = 1"
    );
    $check->execute(["id" => $memberId]);

    if (!$check->fetch(PDO::FETCH_ASSOC)) {
        unset($_SESSION["current_member_id"]);
        sendJson(["error" => "ສະມາຊິກທີ່ເລືອກບໍ່ໄດ້ໃຊ້ງານແລ້ວ ກະລຸນາເລືອກໃໝ່"], 401);
    }

    return (int) $memberId;
}

function addActivityLog(
    PDO $pdo,
    ?string $itemId,
    int $memberId,
    string $action,
    string $description
) {
    $statement = $pdo->prepare(
        "INSERT INTO activity_logs (item_id, member_id, action, description)
         VALUES (:item_id, :member_id, :action, :description)"
    );

    $statement->execute([
        "item_id" => $itemId,
        "member_id" => $memberId,
        "action" => $action,
        "description" => $description
    ]);
}

function getItemById(PDO $pdo, string $itemId)
{
    $statement = $pdo->prepare(
        "SELECT
            i.id,
            i.name,
            COALESCE(i.category, '') AS category,
            i.type,
            i.quantity,
            i.status,
            i.is_private AS isPrivate,
            i.created_by AS createdBy,
            i.created_at AS createdAt,
            il.location_id AS locationId,
            il.quantity AS locationQuantity
         FROM items i
         LEFT JOIN item_locations il ON il.item_id = i.id
         WHERE i.id = :id AND " . itemVisibleSql("i") . "
         ORDER BY i.created_at DESC"
    );

    $statement->execute(["id" => $itemId]);
    $rows = $statement->fetchAll(PDO::FETCH_ASSOC);

    if (count($rows) === 0) {
        return null;
    }

    $item = [
        "id" => $rows[0]["id"],
        "name" => $rows[0]["name"],
        "category" => $rows[0]["category"],
        "type" => $rows[0]["type"],
        "quantity" => (int) $rows[0]["quantity"],
        "status" => $rows[0]["status"],
        "isPrivate" => (int) $rows[0]["isPrivate"] === 1,
        "isOwner" => $rows[0]["createdBy"] !== null && (int) $rows[0]["createdBy"] === (int) authCurrentUser()["id"],
        "createdAt" => $rows[0]["createdAt"],
        "storageLocations" => []
    ];

    foreach ($rows as $row) {
        if ($row["locationId"] !== null) {
            $item["storageLocations"][] = [
                "locationId" => $row["locationId"],
                "quantity" => (int) $row["locationQuantity"]
            ];
        }
    }

    return $item;
}

$method = $_SERVER["REQUEST_METHOD"];

try {
    if ($method === "GET") {
        $statement = $pdo->query(
            "SELECT
                i.id,
                i.name,
                COALESCE(i.category, '') AS category,
                i.type,
                i.quantity,
                i.status,
                i.is_private AS isPrivate,
                i.created_by AS createdBy,
                i.created_at AS createdAt,
                il.location_id AS locationId,
                il.quantity AS locationQuantity
             FROM items i
             LEFT JOIN item_locations il ON il.item_id = i.id
             WHERE " . itemVisibleSql("i") . "
             ORDER BY i.created_at DESC"
        );
        $currentMemberId = (int) authCurrentUser()["id"];

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);
        $items = [];

        foreach ($rows as $row) {
            $itemId = $row["id"];

            if (!isset($items[$itemId])) {
                $items[$itemId] = [
                    "id" => $row["id"],
                    "name" => $row["name"],
                    "category" => $row["category"],
                    "type" => $row["type"],
                    "quantity" => (int) $row["quantity"],
                    "status" => $row["status"],
                    "isPrivate" => (int) $row["isPrivate"] === 1,
                    "isOwner" => $row["createdBy"] !== null && (int) $row["createdBy"] === $currentMemberId,
                    "createdAt" => $row["createdAt"],
                    "storageLocations" => []
                ];
            }

            if ($row["locationId"] !== null) {
                $items[$itemId]["storageLocations"][] = [
                    "locationId" => $row["locationId"],
                    "quantity" => (int) $row["locationQuantity"]
                ];
            }
        }

        sendJson(array_values($items));
    }

    if ($method === "POST") {
        $memberId = requireCurrentMember($pdo);
        $data = validateItemData(readJsonBody());

        $pdo->beginTransaction();

        checkLocations($pdo, $data["storageLocations"]);

        $itemId = "IT-" . bin2hex(random_bytes(16));

        $statement = $pdo->prepare(
            "INSERT INTO items
                (id, name, category, type, quantity, status, is_private, created_by)
             VALUES
                (:id, :name, :category, :type, :quantity, :status, :is_private, :created_by)"
        );

        $statement->execute([
            "id" => $itemId,
            "name" => $data["name"],
            "category" => $data["category"],
            "type" => $data["type"],
            "quantity" => $data["quantity"],
            "status" => $data["status"],
            "is_private" => $data["isPrivate"] ? 1 : 0,
            "created_by" => $memberId
        ]);

        insertItemLocations($pdo, $itemId, $data["storageLocations"]);

        // Private items leave no trace in the shared activity history.
        if (!$data["isPrivate"]) {
            addActivityLog(
                $pdo,
                $itemId,
                $memberId,
                "create",
                "เพิ่มสิ่งของ: " . $data["name"]
            );
        }

        $pdo->commit();

        sendJson([
            "message" => "เพิ่มสิ่งของสำเร็จ",
            "item" => getItemById($pdo, $itemId)
        ], 201);
    }

    if ($method === "PUT") {
        $memberId = requireCurrentMember($pdo);
        $input = readJsonBody();
        $itemId = trim($input["id"] ?? "");

        if ($itemId === "") {
            sendJson(["error" => "ไม่พบรหัสสิ่งของ"], 400);
        }

        $data = validateItemData($input);

        $pdo->beginTransaction();

        // An item the member may not see is reported as "not found".
        $checkItem = $pdo->prepare(
            "SELECT i.id, i.is_private, i.created_by FROM items i
             WHERE i.id = :id AND " . itemVisibleSql("i") . " FOR UPDATE"
        );
        $checkItem->execute(["id" => $itemId]);
        $existing = $checkItem->fetch(PDO::FETCH_ASSOC);

        if (!$existing) {
            $pdo->rollBack();
            sendJson(["error" => "ไม่พบสิ่งของที่ต้องการแก้ไข"], 404);
        }

        $wasPrivate = (int) $existing["is_private"] === 1;
        $isOwner = $existing["created_by"] !== null && (int) $existing["created_by"] === $memberId;
        $willBePrivate = $data["isPrivate"] === null ? $wasPrivate : (bool) $data["isPrivate"];

        if ($willBePrivate !== $wasPrivate && !$isOwner) {
            $pdo->rollBack();
            sendJson(["error" => "ສະເພາະເຈົ້າຂອງສິ່ງຂອງເທົ່ານັ້ນທີ່ປ່ຽນເປັນສິ່ງຂອງສ່ວນຕົວໄດ້"], 403);
        }

        $activeLoanCheck = $pdo->prepare("SELECT id FROM borrow_records WHERE item_id = :id AND returned_at IS NULL LIMIT 1");
        try {
            $activeLoanCheck->execute(["id" => $itemId]);
            if ($activeLoanCheck->fetch(PDO::FETCH_ASSOC)) {
                $pdo->rollBack();
                sendJson(["error" => "ສິ່ງຂອງກຳລັງຖືກນຳໃຊ້ ບໍ່ສາມາດແກ້ໄຂໄດ້ຈົນກວ່າຈະຄືນ"], 409);
            }
        } catch (PDOException $e) {
            if ($e->getCode() !== "42S02") throw $e;
        }

        checkLocations($pdo, $data["storageLocations"]);

        $statement = $pdo->prepare(
            "UPDATE items
             SET name = :name,
                 category = :category,
                 type = :type,
                 quantity = :quantity,
                 status = :status,
                 is_private = :is_private
             WHERE id = :id"
        );

        $statement->execute([
            "name" => $data["name"],
            "category" => $data["category"],
            "type" => $data["type"],
            "quantity" => $data["quantity"],
            "status" => $data["status"],
            "is_private" => $willBePrivate ? 1 : 0,
            "id" => $itemId
        ]);

        $deleteLocations = $pdo->prepare(
            "DELETE FROM item_locations WHERE item_id = :item_id"
        );
        $deleteLocations->execute(["item_id" => $itemId]);

        insertItemLocations($pdo, $itemId, $data["storageLocations"]);

        if ($willBePrivate) {
            // Becoming (or staying) private: remove earlier history of this item and log nothing new.
            $purge = $pdo->prepare("DELETE FROM activity_logs WHERE item_id = :id");
            $purge->execute(["id" => $itemId]);
        } else {
            addActivityLog(
                $pdo,
                $itemId,
                $memberId,
                "update",
                "แก้ไขข้อมูลสิ่งของ: " . $data["name"]
            );
        }

        $pdo->commit();

        sendJson([
            "message" => "แก้ไขสิ่งของสำเร็จ",
            "item" => getItemById($pdo, $itemId)
        ]);
    }

    if ($method === "DELETE") {
        $memberId = requireCurrentMember($pdo);
        $itemId = trim($_GET["id"] ?? "");

        if ($itemId === "") {
            sendJson(["error" => "กรุณาระบุรหัสสิ่งของ"], 400);
        }

        $pdo->beginTransaction();

        $statement = $pdo->prepare(
            "SELECT i.name, i.is_private FROM items i
             WHERE i.id = :id AND " . itemVisibleSql("i") . " FOR UPDATE"
        );
        $statement->execute(["id" => $itemId]);
        $item = $statement->fetch(PDO::FETCH_ASSOC);

        if (!$item) {
            $pdo->rollBack();
            sendJson(["error" => "ไม่พบสิ่งของที่ต้องการลบ"], 404);
        }

        $activeLoanCheck = $pdo->prepare("SELECT id FROM borrow_records WHERE item_id = :id AND returned_at IS NULL LIMIT 1");
        try {
            $activeLoanCheck->execute(["id" => $itemId]);
            if ($activeLoanCheck->fetch(PDO::FETCH_ASSOC)) {
                $pdo->rollBack();
                sendJson(["error" => "ສິ່ງຂອງກຳລັງຖືກນຳໃຊ້ ບໍ່ສາມາດລຶບໄດ້ຈົນກວ່າຈະຄືນ"], 409);
            }
        } catch (PDOException $e) {
            if ($e->getCode() !== "42S02") throw $e;
        }

        if ((int) $item["is_private"] === 1) {
            // No log entry, and remove old ones: they would otherwise become public once the item is gone.
            $purge = $pdo->prepare("DELETE FROM activity_logs WHERE item_id = :id");
            $purge->execute(["id" => $itemId]);
        } else {
            addActivityLog(
                $pdo,
                $itemId,
                $memberId,
                "delete",
                "ลบสิ่งของ: " . $item["name"]
            );
        }

        $delete = $pdo->prepare(
            "DELETE FROM items WHERE id = :id"
        );
        $delete->execute(["id" => $itemId]);

        $pdo->commit();

        sendJson([
            "message" => "ลบสิ่งของสำเร็จ",
            "deletedId" => $itemId
        ]);
    }

    header("Allow: GET, POST, PUT, DELETE");
    sendJson(["error" => "ไม่รองรับ Method นี้"], 405);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    error_log($e->getMessage());
    if ($hint = privacySchemaHint($e)) {
        sendJson(["error" => $hint], 500);
    }
    sendJson(["error" => "เกิดข้อผิดพลาดในการบันทึกข้อมูล"], 500);

} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    error_log($e->getMessage());
    sendJson(["error" => "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์"], 500);
}
