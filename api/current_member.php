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

if ($_SERVER["REQUEST_METHOD"] === "GET") {
    $id = (int)($_SESSION["current_member_id"] ?? 0);
    if ($id > 0) {
        $check = $pdo->prepare("SELECT id, name FROM members WHERE id = :id AND is_active = 1");
        $check->execute(["id" => $id]);
        $member = $check->fetch(PDO::FETCH_ASSOC);
        if ($member) {
            sendJson(["member" => $member]);
        }
    }
    unset($_SESSION["current_member_id"]);
    sendJson(["member" => null]);
}

if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $data = json_decode(file_get_contents("php://input"), true);
    $id = filter_var($data["memberId"] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        unset($_SESSION["current_member_id"]);
        sendJson(["message" => "ລ້າງການເລືອກສະມາຊິກແລ້ວ", "member" => null]);
    }

    $check = $pdo->prepare("SELECT id, name FROM members WHERE id = :id AND is_active = 1");
    $check->execute(["id" => $id]);
    $member = $check->fetch(PDO::FETCH_ASSOC);
    if (!$member) {
        unset($_SESSION["current_member_id"]);
        sendJson(["error" => "ບໍ່ພົບສະມາຊິກ ຫຼືສະມາຊິກນີ້ປິດໃຊ້ງານແລ້ວ"], 404);
    }

    session_regenerate_id(true);
    $_SESSION["current_member_id"] = (int)$member["id"];
    sendJson(["message" => "ເລືອກສະມາຊິກແລ້ວ", "member" => $member]);
}

header("Allow: GET, POST");
sendJson(["error" => "ບໍ່ຮອງຮັບ Method ນີ້"], 405);
