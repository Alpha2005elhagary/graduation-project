/**
 * Profile photo helpers.
 *
 * The photo is kept per account in the user's profile, so the file is turned
 * into a small JPEG data URL that fits in one saved record. A large original
 * would break the local copy and the save request.
 */

export const AVATAR_MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 240;
const JPEG_QUALITY = 0.85;

export function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("not_image"));
      return;
    }
    if (file.size > AVATAR_MAX_INPUT_BYTES) {
      reject(new Error("too_large"));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("empty_result"));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(MAX_SIDE / img.width, MAX_SIDE / img.height, 1);
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => reject(new Error("decode_failed"));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
