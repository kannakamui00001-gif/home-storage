<?php
require_once __DIR__ . "/auth_guard.php";
$authUser = requireLogin();

header("Content-Type: application/json; charset=utf-8");

function sendJson(array $data, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function readJsonBody(): array
{
    $data = json_decode(file_get_contents("php://input"), true);
    if (!is_array($data)) {
        sendJson(["error" => "ຂໍ້ມູນ JSON ບໍ່ຖືກຕ້ອງ"], 400);
    }
    return $data;
}

function validMemberId($value): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        sendJson(["error" => "ລະບຸສະມາຊິກບໍ່ຖືກຕ້ອງ"], 400);
    }
    return (int) $id;
}

const MEMBER_SELECT = "SELECT id, name, is_active AS isActive, role, (pin_hash IS NOT NULL) AS hasPin, created_at AS createdAt FROM members";

function fetchMember(PDO $pdo, int $id)
{
    $get = $pdo->prepare(MEMBER_SELECT . " WHERE id = :id");
    $get->execute(["id" => $id]);
    return $get->fetch(PDO::FETCH_ASSOC);
}

// Admins cannot change their own role/status/PIN here. That also guarantees
// at least one active admin always remains (the one making the change).
function refuseSelf(array $authUser, int $id, string $message): void
{
    if ((int) $authUser["id"] === $id) {
        sendJson(["error" => $message], 409);
    }
}

$method = $_SERVER["REQUEST_METHOD"];

try {
    if ($method === "GET") {
        $statement = $pdo->query(MEMBER_SELECT . " ORDER BY is_active DESC, name ASC");
        sendJson($statement->fetchAll(PDO::FETCH_ASSOC));
    }

    // Everything below changes members: admin only.
    requireAdmin();

    if ($method === "POST") {
        $data = readJsonBody();
        $name = trim($data["name"] ?? "");
        if ($name === "" || mb_strlen($name) > 100) {
            sendJson(["error" => "ກະລຸນາປ້ອນຊື່ສະມາຊິກ 1-100 ຕົວອັກສອນ"], 400);
        }

        // New members have no PIN yet: they set their own on first login.
        $statement = $pdo->prepare(
            "INSERT INTO members (name, is_active, role) VALUES (:name, 1, 'member')"
        );
        $statement->execute(["name" => $name]);
        $id = (int) $pdo->lastInsertId();

        sendJson(["message" => "ເພີ່ມສະມາຊິກສຳເລັດ", "member" => fetchMember($pdo, $id)], 201);
    }

    if ($method === "PUT") {
        $data = readJsonBody();
        $id = validMemberId($data["id"] ?? null);

        if (array_key_exists("resetPin", $data)) {
            refuseSelf($authUser, $id, "ບໍ່ສາມາດຣີເຊັດ PIN ຂອງຕົວເອງ ກະລຸນາໃຊ້ປຸ່ມ ປ່ຽນ PIN");
            $update = $pdo->prepare("UPDATE members SET pin_hash = NULL WHERE id = :id");
            $update->execute(["id" => $id]);
        } elseif (array_key_exists("role", $data)) {
            if (!in_array($data["role"], ["admin", "member"], true)) {
                sendJson(["error" => "ສິດການໃຊ້ງານບໍ່ຖືກຕ້ອງ"], 400);
            }
            refuseSelf($authUser, $id, "ບໍ່ສາມາດປ່ຽນສິດຂອງຕົວເອງ");
            $update = $pdo->prepare("UPDATE members SET role = :role WHERE id = :id");
            $update->execute(["role" => $data["role"], "id" => $id]);
        } elseif (array_key_exists("isActive", $data)) {
            $active = filter_var($data["isActive"], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($active === null) {
                sendJson(["error" => "ສະຖານະສະມາຊິກບໍ່ຖືກຕ້ອງ"], 400);
            }
            if (!$active) {
                refuseSelf($authUser, $id, "ບໍ່ສາມາດປິດບັນຊີຂອງຕົວເອງ");
            }
            $update = $pdo->prepare("UPDATE members SET is_active = :active WHERE id = :id");
            $update->execute(["active" => $active ? 1 : 0, "id" => $id]);
        } else {
            $name = trim($data["name"] ?? "");
            if ($name === "" || mb_strlen($name) > 100) {
                sendJson(["error" => "ກະລຸນາປ້ອນຊື່ສະມາຊິກ 1-100 ຕົວອັກສອນ"], 400);
            }
            $update = $pdo->prepare("UPDATE members SET name = :name WHERE id = :id");
            $update->execute(["name" => $name, "id" => $id]);
        }

        $member = fetchMember($pdo, $id);
        if (!$member) {
            sendJson(["error" => "ບໍ່ພົບສະມາຊິກ"], 404);
        }
        sendJson(["message" => "ບັນທຶກຂໍ້ມູນສະມາຊິກສຳເລັດ", "member" => $member]);
    }

    if ($method === "DELETE") {
        $id = validMemberId($_GET["id"] ?? null);
        refuseSelf($authUser, $id, "ບໍ່ສາມາດປິດບັນຊີຂອງຕົວເອງ");
        $update = $pdo->prepare("UPDATE members SET is_active = 0 WHERE id = :id");
        $update->execute(["id" => $id]);
        sendJson(["message" => "ປິດການໃຊ້ງານສະມາຊິກແລ້ວ"]);
    }

    header("Allow: GET, POST, PUT, DELETE");
    sendJson(["error" => "ບໍ່ຮອງຮັບ Method ນີ້"], 405);
} catch (PDOException $e) {
    error_log($e->getMessage());
    if ($e->getCode() === "23000") {
        sendJson(["error" => "ຊື່ສະມາຊິກນີ້ມີແລ້ວ ກະລຸນາໃຊ້ຊື່ອື່ນ"], 409);
    }
    sendJson(["error" => "ເກີດຂໍ້ຜິດພາດໃນຖານຂໍ້ມູນ"], 500);
} catch (Throwable $e) {
    error_log($e->getMessage());
    sendJson(["error" => "ເກີດຂໍ້ຜິດພາດພາຍໃນເຊີບເວີ"], 500);
}
