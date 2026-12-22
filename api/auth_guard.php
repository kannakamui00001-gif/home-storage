<?php
// Shared session + authorization helpers.
// Every API file includes this FIRST, then calls requireLogin() or requireAdmin().

require_once __DIR__ . "/db.php";

const AUTH_IDLE_SECONDS = 28800; // 8 hours without any request ends the session

if (session_status() !== PHP_SESSION_ACTIVE) {
    $https = !empty($_SERVER["HTTPS"]) && $_SERVER["HTTPS"] !== "off";
    session_name("home_storage_sid");
    ini_set("session.gc_maxlifetime", (string) AUTH_IDLE_SECONDS);
    ini_set("session.use_strict_mode", "1");
    session_set_cookie_params([
        "lifetime" => 0,
        "path"     => "/",
        "secure"   => $https,
        "httponly" => true,
        "samesite" => "Lax",
    ]);
    session_start();
}

function authJson(array $data, int $status = 200): void
{
    http_response_code($status);
    header("Content-Type: application/json; charset=utf-8");
    header("Cache-Control: no-store");
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function authSchemaMissing(): void
{
    authJson(["error" => "ຖານຂໍ້ມູນຍັງບໍ່ໄດ້ອັບເດດ ກະລຸນາ run ໄຟລ໌ api/auth_migration.sql ໃນ phpMyAdmin ກ່ອນ", "code" => "schema_missing"], 500);
}

/** Returns ["id", "name", "role"] for the logged-in active member, or null. */
function authCurrentUser(): ?array
{
    global $pdo;
    static $resolved = false;
    static $user = null;
    if ($resolved) return $user;
    $resolved = true;

    $id = filter_var($_SESSION["current_member_id"] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) return null;

    $lastActive = (int) ($_SESSION["last_active"] ?? 0);
    if ($lastActive === 0 || time() - $lastActive > AUTH_IDLE_SECONDS) {
        unset($_SESSION["current_member_id"], $_SESSION["last_active"]);
        return null;
    }

    try {
        $stmt = $pdo->prepare("SELECT id, name, role FROM members WHERE id = ? AND is_active = 1");
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
    } catch (PDOException $e) {
        if (in_array($e->getCode(), ["42S22", "42S02"], true)) authSchemaMissing();
        throw $e;
    }
    if (!$row) {
        unset($_SESSION["current_member_id"], $_SESSION["last_active"]);
        return null;
    }
    $_SESSION["last_active"] = time();
    $user = ["id" => (int) $row["id"], "name" => $row["name"], "role" => $row["role"]];
    return $user;
}

function requireLogin(): array
{
    $user = authCurrentUser();
    if ($user === null) {
        authJson(["error" => "ກະລຸນາເຂົ້າສູ່ລະບົບ", "code" => "auth_required"], 401);
    }
    return $user;
}

function requireAdmin(): array
{
    $user = requireLogin();
    if ($user["role"] !== "admin") {
        authJson(["error" => "ສະເພາະ admin ເທົ່ານັ້ນທີ່ເຮັດລາຍການນີ້ໄດ້", "code" => "admin_required"], 403);
    }
    return $user;
}
