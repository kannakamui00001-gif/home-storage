<?php
require_once __DIR__ . "/auth_guard.php";
requireAdmin(); // backup and restore can read or replace every table: admin only

header("Content-Type: application/json; charset=utf-8");

function backupRespond(array $data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
// login_attempts is temporary lock-out bookkeeping, so it is never backed up or restored.
function backupTableList(PDO $pdo): array {
    $rows = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
    return array_values(array_filter($rows, static fn($row) => (string)$row[0] !== "login_attempts"));
}
// Private items belong to their owner only, so a backup (which the admin can read) must not contain them,
// and a restore must not delete them. These conditions select the rows that are NOT private.
function backupWhere(string $table): string {
    $privateIds = "(SELECT id FROM items WHERE is_private = 1)";
    $filters = [
        "items"          => "is_private = 0",
        "item_locations" => "item_id NOT IN {$privateIds}",
        "activity_logs"  => "(item_id IS NULL OR item_id NOT IN {$privateIds})",
        "borrow_records" => "item_id NOT IN {$privateIds}",
    ];
    return isset($filters[$table]) ? " WHERE " . $filters[$table] : "";
}
function quoteIdentifier(string $name): string {
    if (!preg_match('/^[A-Za-z0-9_]+$/', $name)) throw new RuntimeException("Invalid database identifier");
    return '`' . $name . '`';
}

try {
    if (isset($_GET["download"]) && $_GET["download"] === "1") {
        if ($_SERVER["REQUEST_METHOD"] !== "GET") backupRespond(["error" => "Method not allowed"], 405);
        $tables = backupTableList($pdo);
        $payload = ["format" => "home-storage-backup", "version" => 1, "created_at" => date(DATE_ATOM), "tables" => []];
        foreach ($tables as $tableRow) {
            $table = (string)$tableRow[0];
            $quoted = quoteIdentifier($table);
            $columns = $pdo->query("SHOW COLUMNS FROM {$quoted}")->fetchAll(PDO::FETCH_ASSOC);
            $rows = $pdo->query("SELECT * FROM {$quoted}" . backupWhere($table))->fetchAll(PDO::FETCH_ASSOC);
            $payload["tables"][$table] = ["columns" => array_map(static fn($column) => $column["Field"], $columns), "rows" => $rows];
        }
        // Encode and validate the complete document before sending it.
        $json = json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR
        );
        json_decode($json, true, 512, JSON_THROW_ON_ERROR);

        $filename = "home-storage-backup-" . date("Y-m-d-His") . ".json";

        // Clear any accidental output (BOM, whitespace, notices) and avoid a
        // manually calculated Content-Length, which can cause truncated files
        // when PHP/output compression or a proxy changes the response body.
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        header_remove();
        header("Content-Type: application/json; charset=utf-8");
        header("Content-Disposition: attachment; filename=\"{$filename}\"");
        header("X-Content-Type-Options: nosniff");
        header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");
        echo $json;
        exit;
    }
    if ($_SERVER["REQUEST_METHOD"] !== "POST") { header("Allow: GET, POST"); backupRespond(["error" => "Method not allowed"], 405); }
    if (!isset($_FILES["backup_file"]) || $_FILES["backup_file"]["error"] !== UPLOAD_ERR_OK) backupRespond(["error" => "ກະລຸນາເລືອກໄຟລ໌ Backup ທີ່ຖືກຕ້ອງ"], 400);
    $upload = $_FILES["backup_file"];
    if (($upload["size"] ?? 0) < 2 || $upload["size"] > 25 * 1024 * 1024) backupRespond(["error" => "ຂະໜາດໄຟລ໌ຕ້ອງບໍ່ເກີນ 25 MB"], 400);
    $rawBackup = file_get_contents($upload["tmp_name"]);
    if ($rawBackup === false) backupRespond(["error" => "ອ່ານໄຟລ໌ Backup ບໍ່ສຳເລັດ"], 400);
    try {
        $backup = json_decode($rawBackup, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $jsonError) {
        backupRespond(["error" => "ໄຟລ໌ JSON ບໍ່ສົມບູນ ຫຼື ເສຍຫາຍ: " . $jsonError->getMessage()], 400);
    }
    if (!is_array($backup) || ($backup["format"] ?? null) !== "home-storage-backup" || ($backup["version"] ?? null) !== 1 || !isset($backup["tables"]) || !is_array($backup["tables"])) backupRespond(["error" => "ໄຟລ໌ນີ້ບໍ່ແມ່ນ Home Storage Backup ທີ່ຮອງຮັບ"], 400);

    $dbTables = backupTableList($pdo);
    $currentTableNames = array_map(static fn($r) => (string)$r[0], $dbTables);
    $backupTableNames = array_keys($backup["tables"]);
    sort($currentTableNames); sort($backupTableNames);
    if ($currentTableNames !== $backupTableNames) backupRespond(["error" => "ຕາຕະລາງໃນ Backup ບໍ່ກົງກັບ Database ປັດຈຸບັນ. ກະລຸນາໃຊ້ Backup ຈາກໂຄງສ້າງລະບົບດຽວກັນ."], 400);

    $validated = [];
    foreach ($currentTableNames as $table) {
        $quoted = quoteIdentifier($table);
        $currentColumns = $pdo->query("SHOW COLUMNS FROM {$quoted}")->fetchAll(PDO::FETCH_COLUMN);
        $entry = $backup["tables"][$table] ?? null;
        if (!is_array($entry) || !isset($entry["columns"], $entry["rows"]) || !is_array($entry["columns"]) || !is_array($entry["rows"])) backupRespond(["error" => "ໂຄງສ້າງ Backup ຂອງຕາຕະລາງ {$table} ບໍ່ຖືກຕ້ອງ"], 400);
        if ($currentColumns !== $entry["columns"]) backupRespond(["error" => "ຄໍລຳຂອງຕາຕະລາງ {$table} ບໍ່ກົງກັນ. ບໍ່ໄດ້ປ່ຽນຂໍ້ມູນ."], 400);
        foreach ($entry["rows"] as $row) {
            if (!is_array($row) || array_diff($currentColumns, array_keys($row)) || array_diff(array_keys($row), $currentColumns)) backupRespond(["error" => "ຂໍ້ມູນໃນ Backup ຂອງ {$table} ບໍ່ຖືກຕ້ອງ"], 400);
        }
        $rowsToRestore = $entry["rows"];
        if ($table === "items") {
            // A backup never contains private items; ignore any that a hand-edited file might add.
            $rowsToRestore = array_values(array_filter($rowsToRestore, static fn($row) => (int)($row["is_private"] ?? 0) !== 1));
        }
        $validated[$table] = ["columns" => $currentColumns, "rows" => $rowsToRestore];
    }

    $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
    try {
        $pdo->beginTransaction();
        foreach ($currentTableNames as $table) $pdo->exec("DELETE FROM " . quoteIdentifier($table) . backupWhere($table));
        foreach ($validated as $table => $entry) {
            if (!$entry["rows"]) continue;
            $columnSql = implode(", ", array_map("quoteIdentifier", $entry["columns"]));
            $placeholders = implode(", ", array_fill(0, count($entry["columns"]), "?"));
            $insert = $pdo->prepare("INSERT INTO " . quoteIdentifier($table) . " ({$columnSql}) VALUES ({$placeholders})");
            foreach ($entry["rows"] as $row) {
                $values = [];
                foreach ($entry["columns"] as $column) $values[] = $row[$column];
                $insert->execute($values);
            }
        }
        $pdo->commit();
    } catch (Throwable $restoreError) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $restoreError;
    } finally {
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
    }
    backupRespond(["message" => "ກູ້ຄືນຂໍ້ມູນສຳເລັດແລ້ວ"]);
} catch (Throwable $error) {
    error_log("Backup API error: " . $error->getMessage());
    backupRespond(["error" => "ດຳເນີນການບໍ່ສຳເລັດ. ກະລຸນາກວດສອບ Database ແລະ PHP error log."], 500);
}
