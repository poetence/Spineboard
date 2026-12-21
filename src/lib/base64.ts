// Base64 → bytes, for uploading what the image manipulator returns. atob exists on web and in
// Hermes (React Native 0.74+).
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
