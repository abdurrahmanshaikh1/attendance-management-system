const qrTokenPattern = /^[a-f0-9]{64}$/;

export function readAttendanceToken(value: string, origin = window.location.origin) {
  if (qrTokenPattern.test(value)) return value;
  let url: URL | undefined;
  try {
    url = new URL(value, origin);
  } catch {
    // Invalid URLs use the same error as unrecognized QR codes.
  }
  if (url?.origin === origin && url.pathname === "/attendance") {
    const token = new URLSearchParams(url.hash.slice(1)).get("token");
    if (token && qrTokenPattern.test(token)) return token;
  }
  throw new Error("Scan a valid attendance QR code from this campus.");
}
