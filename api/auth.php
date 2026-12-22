<?php
// Login API.
//   GET  auth.php?action=roster       (public)  active members for the login screen
//   GET  auth.php?action=me           (public)  current logged-in user or null
//   POST auth.php  {action:"login",      memberId, pin}
//   POST auth.php  {action:"setup_pin",  memberId, pin, confirmPin}   first-time PIN
//   POST auth.php  {action:"change_pin", currentPin, newPin, confirmPin}
//   POST auth.php  {action:"logout"}

require_once __DIR__ . "/auth_guard.php";

const LOGIN_MAX_FAILS_MEMBER = 5;   // wrong PINs per member ...
const LOGIN_MAX_FAILS_IP     = 20;  // ... or per IP address ...
const LOGIN_WINDOW_MINUTES   = 15;  // ... inside this window locks further attempts

function authIp(): string
{
    return substr((string) ($_SERVER["REMOTE_ADDR"] ?? "unknown"), 0, 45);
}

function authBody(): array
{
    $data = json_decode(file_get_contents("php://input"), true);
    if (!is_array($data)) authJson(["error" => "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ"], 400);
    return $data;
}

function validPinFormat($pin): bool
{
    return is_string($pin) && preg_match('/^[0-9]{4,6}$/', $pin) === 1;
}

/** Rejects PINs that are trivial to guess: 0000, 1111, 1234, 4321, 123456 ... */
function isWeakPin(string $pin): bool
{
    if (count(array_unique(str_split($pin))) === 1) return true;
    return strpos("0123456789", $pin) !== false || strpos("9876543210", $pin) !== false;
}

function checkNewPin($pin, $confirm): string
{
    if (!validPinFormat($pin)) authJson(["error" => "PIN ຕ້ອງເປັນຕົວເລກ 4-6 ຫຼັກ"], 400);
    if (!hash_equals($pin, (string) $confirm)) authJson(["error" => "PIN ທີ່ຢືນຢັນບໍ່ຕົງກັນ"], 400);
    if (isWeakPin($pin)) authJson(["error" => "PIN ເດົາງ່າຍເກີນໄປ (ເຊັ່ນ 1234 ຫຼື 0000) ກະລຸນາເລືອກ PIN ອື່ນ"], 400);
    return $pin;
}

/** Stops guessing: too many recent failures for this member or this IP. */
function assertNotLocked(PDO $pdo, ?int $memberId): void
{
    $window = LOGIN_WINDOW_MINUTES;
    $sql = "SELECT COUNT(*) AS fails, TIMESTAMPDIFF(SECOND, NOW(), MIN(attempted_at) + INTERVAL {$window} MINUTE) AS wait_seconds
            FROM login_attempts WHERE attempted_at > (NOW() - INTERVAL {$window} MINUTE) AND %s";
    $checks = [
        [sprintf($sql, "ip_address = ?"), [authIp()], LOGIN_MAX_FAILS_IP],
    ];
    if ($memberId !== null) {
        $checks[] = [sprintf($sql, "member_id = ?"), [$memberId], LOGIN_MAX_FAILS_MEMBER];
    }
    foreach ($checks as [$query, $params, $limit]) {
        $stmt = $pdo->prepare($query);
        $stmt->execute($params);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ((int) $row["fails"] >= $limit) {
            $minutes = max(1, (int) ceil(max(0, (int) $row["wait_seconds"]) / 60));
            authJson(["error" => "ລອງ PIN ຜິດຫຼາຍເກີນໄປ ກະລຸນາລໍຖ້າປະມານ {$minutes} ນາທີ ແລ້ວລອງໃໝ່", "code" => "locked", "retryMinutes" => $minutes], 429);
        }
    }
}

function recordFailure(PDO $pdo, ?int $memberId): void
{
    $pdo->prepare("INSERT INTO login_attempts (member_id, ip_address) VALUES (?, ?)")->execute([$memberId, authIp()]);
}

function startSession(array $member): array
{
    session_regenerate_id(true);
    $_SESSION["current_member_id"] = (int) $member["id"];
    $_SESSION["last_active"] = time();
    return ["id" => (int) $member["id"], "name" => $member["name"], "role" => $member["role"]];
}

function findMember(PDO $pdo, $memberId): ?array
{
    $id = filter_var($memberId, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) return null;
    $stmt = $pdo->prepare("SELECT id, name, role, pin_hash FROM members WHERE id = ? AND is_active = 1");
    $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    return $row ?: null;
}

try {
    $method = $_SERVER["REQUEST_METHOD"];

    if ($method === "GET") {
        $action = $_GET["action"] ?? "me";
        if ($action === "roster") {
            $rows = $pdo->query("SELECT id, name, (pin_hash IS NOT NULL) AS hasPin FROM members WHERE is_active = 1 ORDER BY name ASC")
                        ->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$row) { $row["id"] = (int) $row["id"]; $row["hasPin"] = (bool) $row["hasPin"]; }
            unset($row);
            authJson(["members" => $rows]);
        }
        if ($action === "me") {
            authJson(["user" => authCurrentUser()]);
        }
        authJson(["error" => "ບໍ່ຮູ້ຈັກຄຳສັ່ງນີ້"], 400);
    }

    if ($method !== "POST") {
        header("Allow: GET, POST");
        authJson(["error" => "Method ນີ້ບໍ່ຮອງຮັບ"], 405);
    }

    $data = authBody();
    $action = $data["action"] ?? "";

    if ($action === "logout") {
        $_SESSION = [];
        if (ini_get("session.use_cookies")) {
            $p = session_get_cookie_params();
            setcookie(session_name(), "", ["expires" => time() - 3600, "path" => $p["path"], "secure" => $p["secure"], "httponly" => true, "samesite" => "Lax"]);
        }
        session_destroy();
        authJson(["message" => "ອອກຈາກລະບົບແລ້ວ"]);
    }

    if ($action === "login") {
        $memberId = filter_var($data["memberId"] ?? null, FILTER_VALIDATE_INT) ?: null;
        $pin = $data["pin"] ?? "";
        assertNotLocked($pdo, $memberId);
        $member = findMember($pdo, $memberId);
        if (!$member) authJson(["error" => "ບໍ່ພົບສະມາຊິກ ຫຼື ບັນຊີຖືກປິດໃຊ້ງານ"], 404);
        if ($member["pin_hash"] === null) authJson(["error" => "ບັນຊີນີ້ຍັງບໍ່ໄດ້ຕັ້ງ PIN", "code" => "pin_not_set"], 409);

        if (!validPinFormat($pin) || !password_verify($pin, $member["pin_hash"])) {
            recordFailure($pdo, (int) $member["id"]);
            authJson(["error" => "PIN ບໍ່ຖືກຕ້ອງ"], 401);
        }
        if (password_needs_rehash($member["pin_hash"], PASSWORD_DEFAULT)) {
            $pdo->prepare("UPDATE members SET pin_hash = ? WHERE id = ?")->execute([password_hash($pin, PASSWORD_DEFAULT), $member["id"]]);
        }
        $pdo->prepare("DELETE FROM login_attempts WHERE member_id = ? OR attempted_at < (NOW() - INTERVAL 1 DAY)")->execute([$member["id"]]);
        authJson(["message" => "ເຂົ້າສູ່ລະບົບສຳເລັດ", "user" => startSession($member)]);
    }

    if ($action === "setup_pin") {
        // First-time PIN for an account that has none. The UPDATE only succeeds while pin_hash IS NULL,
        // so an existing PIN can never be overwritten from here.
        $member = findMember($pdo, $data["memberId"] ?? null);
        if (!$member) authJson(["error" => "ບໍ່ພົບສະມາຊິກ ຫຼື ບັນຊີຖືກປິດໃຊ້ງານ"], 404);
        if ($member["pin_hash"] !== null) authJson(["error" => "ບັນຊີນີ້ມີ PIN ແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍ PIN", "code" => "pin_already_set"], 409);
        $pin = checkNewPin($data["pin"] ?? "", $data["confirmPin"] ?? "");
        $update = $pdo->prepare("UPDATE members SET pin_hash = ? WHERE id = ? AND is_active = 1 AND pin_hash IS NULL");
        $update->execute([password_hash($pin, PASSWORD_DEFAULT), $member["id"]]);
        if ($update->rowCount() !== 1) authJson(["error" => "ບັນຊີນີ້ຖືກຕັ້ງ PIN ແລ້ວ ກະລຸນາລອງໃໝ່"], 409);
        authJson(["message" => "ຕັ້ງ PIN ສຳເລັດ", "user" => startSession($member)]);
    }

    if ($action === "change_pin") {
        $user = requireLogin();
        $member = findMember($pdo, $user["id"]);
        if (!$member || $member["pin_hash"] === null) authJson(["error" => "ບໍ່ພົບບັນຊີ"], 404);
        assertNotLocked($pdo, (int) $member["id"]);
        $current = $data["currentPin"] ?? "";
        if (!validPinFormat($current) || !password_verify($current, $member["pin_hash"])) {
            recordFailure($pdo, (int) $member["id"]);
            authJson(["error" => "PIN ປັດຈຸບັນບໍ່ຖືກຕ້ອງ"], 400);
        }
        $new = checkNewPin($data["newPin"] ?? "", $data["confirmPin"] ?? "");
        $pdo->prepare("UPDATE members SET pin_hash = ? WHERE id = ?")->execute([password_hash($new, PASSWORD_DEFAULT), $member["id"]]);
        $pdo->prepare("DELETE FROM login_attempts WHERE member_id = ?")->execute([$member["id"]]);
        session_regenerate_id(true);
        authJson(["message" => "ປ່ຽນ PIN ສຳເລັດ"]);
    }

    authJson(["error" => "ບໍ່ຮູ້ຈັກຄຳສັ່ງນີ້"], 400);
} catch (PDOException $e) {
    error_log("Auth API error: " . $e->getMessage());
    if (in_array($e->getCode(), ["42S22", "42S02"], true)) authSchemaMissing();
    authJson(["error" => "ເກີດຂໍ້ຜິດພາດໃນຖານຂໍ້ມູນ"], 500);
} catch (Throwable $e) {
    error_log("Auth API error: " . $e->getMessage());
    authJson(["error" => "ເກີດຂໍ້ຜິດພາດພາຍໃນເຊີບເວີ"], 500);
}
