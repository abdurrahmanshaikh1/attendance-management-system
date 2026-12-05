export function isValidFaceDescriptor(value) {
  if (!Array.isArray(value) || value.length !== 128) return false;
  let nonzero = false;
  for (const entry of value) {
    if (!Number.isFinite(entry) || !Number.isFinite(Math.fround(entry))) return false;
    nonzero ||= Math.fround(entry) !== 0;
  }
  return nonzero;
}
