<?php
/********************************************************
 * ENVIAR.PHP – Formulario de contacto ANTOL DEV
 * - Responde siempre JSON
 * - Anti-spam: campo trampa (honeypot) + límite de envíos por IP
 ********************************************************/

header("Content-Type: application/json; charset=UTF-8");
header("X-Content-Type-Options: nosniff");

// Los avisos de PHP no deben romper la respuesta JSON
ini_set("display_errors", "0");

// ================= CONFIG =================
// Los correos reales van en config.local.php (no se sube al repositorio público).
// Copia config.example.php como config.local.php y complétalo en tu servidor.
$config = is_file(__DIR__ . "/config.local.php") ? require __DIR__ . "/config.local.php" : [];

$destinatario = $config["destinatario"] ?? "";
$asunto       = $config["asunto"]       ?? "Nuevo mensaje desde ANTOL DEV";
$remitente    = $config["remitente"]    ?? "";
$copiaOculta  = $config["copiaOculta"]  ?? "";

$maxEnvios    = 3;    // envíos permitidos...
$ventanaSeg   = 600;  // ...cada 10 minutos por IP

function responder(int $codigo, array $datos): void {
  http_response_code($codigo);
  echo json_encode($datos, JSON_UNESCAPED_UNICODE);
  exit;
}

if ($destinatario === "") {
  responder(500, ["ok" => false, "error" => "Formulario no configurado."]);
}

// ================= METODO =================
if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  responder(405, ["ok" => false, "error" => "Método no permitido."]);
}

// ================= HONEYPOT =================
// Si la casilla oculta viene marcada es un bot: respondemos "ok" sin enviar nada
if (!empty($_POST["botcheck"])) {
  responder(200, ["ok" => true]);
}

// ================= LIMITE POR IP =================
$ip      = $_SERVER["REMOTE_ADDR"] ?? "desconocida";
$archivo = sys_get_temp_dir() . "/antol_contacto_" . hash("sha256", $ip) . ".json";
$ahora   = time();

$envios = [];
if (is_file($archivo)) {
  $envios = json_decode((string) @file_get_contents($archivo), true) ?: [];
}
$envios = array_values(array_filter($envios, fn($t) => is_int($t) && $t > $ahora - $ventanaSeg));

if (count($envios) >= $maxEnvios) {
  responder(429, ["ok" => false, "error" => "Has enviado varios mensajes seguidos. Intenta nuevamente en unos minutos."]);
}

// ================= VALIDACION =================
$nombre  = trim((string) ($_POST["nombre"] ?? ""));
$email   = trim((string) ($_POST["email"] ?? ""));
$mensaje = trim((string) ($_POST["mensaje"] ?? ""));
$servicio = mb_substr(trim((string) ($_POST["servicio"] ?? "")), 0, 120);

if ($nombre === "" || $email === "" || $mensaje === "") {
  responder(400, ["ok" => false, "error" => "Por favor completa todos los campos."]);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  responder(400, ["ok" => false, "error" => "El correo electrónico no es válido."]);
}

if (mb_strlen($nombre) > 100 || mb_strlen($email) > 150 || mb_strlen($mensaje) > 3000) {
  responder(400, ["ok" => false, "error" => "El mensaje es demasiado largo."]);
}

// El nombre va en el cuerpo, pero por seguridad quitamos saltos de línea
$nombre = preg_replace("/[\r\n]+/", " ", $nombre);

// ================= EMAIL =================
$contenido = "Nuevo mensaje desde el sitio ANTOL DEV\n\n"
           . "Nombre: {$nombre}\n"
           . "Correo: {$email}\n"
           . ($servicio !== "" ? "Servicio: {$servicio}\n" : "")
           . "\n"
           . "Mensaje:\n{$mensaje}\n";

$headers  = $remitente !== "" ? "From: {$remitente}\r\n" : "";
$headers .= "Reply-To: {$email}\r\n";
if ($copiaOculta !== "") $headers .= "Bcc: {$copiaOculta}\r\n";
$headers .= "MIME-Version: 1.0\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";

$asuntoCodificado = "=?UTF-8?B?" . base64_encode($asunto) . "?=";

// ================= ENVIO =================
if (@mail($destinatario, $asuntoCodificado, $contenido, $headers)) {
  $envios[] = $ahora;
  @file_put_contents($archivo, json_encode($envios), LOCK_EX);
  responder(200, ["ok" => true]);
}

error_log("enviar.php: mail() falló al enviar a {$destinatario}");
responder(500, ["ok" => false, "error" => "No se pudo enviar el mensaje. Intenta nuevamente o escríbeme por WhatsApp."]);
