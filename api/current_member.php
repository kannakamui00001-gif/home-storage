<?php
// Kept for compatibility. Choosing "who is using the app" is now done by logging in (api/auth.php),
// so this endpoint only reports the logged-in member and can no longer switch members.
require_once __DIR__ . "/auth_guard.php";

if ($_SERVER["REQUEST_METHOD"] === "GET") {
    $user = requireLogin();
    authJson(["member" => ["id" => $user["id"], "name" => $user["name"], "role" => $user["role"]]]);
}

header("Allow: GET");
authJson(["error" => "ບໍ່ຮອງຮັບການເລືອກສະມາຊິກແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບຜ່ານ api/auth.php"], 405);
