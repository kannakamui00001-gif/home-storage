<?php
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}

header("Content-Type: application/json; charset=utf-8");
require_once "db.php";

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

function validMemberId( mixed $value): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        sendJson(["error" => "ລະບຸສະມາຊິກບໍ່ຖືກຕ້ອງ"], 400);
    }
    return (int) $id;
}

$method = $_SERVER["REQUEST_METHOD"];

try {
    if ($method === "GET") {
        $statement = $pdo->query(
            "SELECT id, name, is_active AS isActive, created_at AS createdAt
             FROM members ORDER BY is_active DESC, name ASC"
        );
        sendJson($statement->fetchAll(PDO::FETCH_ASSOC));
    }

    if ($method === "POST") {
        $data = readJsonBody();
        $name = trim($data["name"] ?? "");
        if ($name === "" || mb_strlen($name) > 100) {
            sendJson(["error" => "ກະລຸນາປ້ອນຊື່ສະມາຊິກ 1-100 ຕົວອັກສອນ"], 400);
        }

        $statement = $pdo->prepare(
            "INSERT INTO members (name, is_active) VALUES (:name, 1)"
        );
        $statement->execute(["name" => $name]);
        $id = (int) $pdo->lastInsertId();

        $get = $pdo->prepare(
            "SELECT id, name, is_active AS isActive, created_at AS createdAt
             FROM members WHERE id = :id"
        );
        $get->execute(["id" => $id]);
        sendJson(["message" => "ເພີ່ມສະມາຊິກສຳເລັດ", "member" => $get->fetch(PDO::FETCH_ASSOC)], 201);
    }

    if ($method === "PUT") {
        $data = readJsonBody();
        $id = validMemberId($data["id"] ?? null);

        if (array_key_exists("isActive", $data)) {
            $active = filter_var($data["isActive"], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($active === null) {
                sendJson(["error" => "ສະຖານະສະມາຊິກບໍ່ຖືກຕ້ອງ"], 400);
            }
            $update = $pdo->prepare("UPDATE members SET is_active = :active WHERE id = :id");
            $update->execute(["active" => $active ? 1 : 0, "id" => $id]);
            if (!$active && (int)($_SESSION["current_member_id"] ?? 0) === $id) {
                unset($_SESSION["current_member_id"]);
            }
        } else {
            $name = trim($data["name"] ?? "");
            if ($name === "" || mb_strlen($name) > 100) {
                sendJson(["error" => "ກະລຸນາປ້ອນຊື່ສະມາຊິກ 1-100 ຕົວອັກສອນ"], 400);
            }
            $update = $pdo->prepare("UPDATE members SET name = :name WHERE id = :id");
            $update->execute(["name" => $name, "id" => $id]);
        }

        $get = $pdo->prepare(
            "SELECT id, name, is_active AS isActive, created_at AS createdAt
             FROM members WHERE id = :id"
        );
        $get->execute(["id" => $id]);
        $member = $get->fetch(PDO::FETCH_ASSOC);
        if (!$member) {
            sendJson(["error" => "ບໍ່ພົບສະມາຊິກ"], 404);
        }
        sendJson(["message" => "ບັນທຶກຂໍ້ມູນສະມາຊິກສຳເລັດ", "member" => $member]);
    }

    if ($method === "DELETE") {
        $id = validMemberId($_GET["id"] ?? null);
        $update = $pdo->prepare("UPDATE members SET is_active = 0 WHERE id = :id");
        $update->execute(["id" => $id]);
        if ((int)($_SESSION["current_member_id"] ?? 0) === $id) {
            unset($_SESSION["current_member_id"]);
        }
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
