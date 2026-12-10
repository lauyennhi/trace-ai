import { getToken } from "./api";

/** Downloads a protected binary file (.xlsx, .docx, .json) using the Bearer auth token. */
export async function downloadAuthedFile(url: string, fallbackFilename: string): Promise<void> {
  const token = getToken();
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let msg = `Lỗi tải tệp (${res.status})`;
    try {
      const j = await res.json();
      if (j?.message) msg = j.message;
    } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disp = res.headers.get("Content-Disposition") || "";
  const m = disp.match(/filename="?([^"]+)"?/i);
  const filename = m?.[1] || fallbackFilename;
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objUrl);
}

/** Reads a browser File into a raw base64 string (without data URI prefix). */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      resolve(res.replace(/^data:[^;]+;base64,/, ""));
    };
    reader.onerror = () => reject(new Error("Không đọc được file."));
    reader.readAsDataURL(file);
  });
}

/** Sends a .docx, .txt, or .md file to the server to extract clean plain/markdown text. */
export async function parseDocumentText(file: File): Promise<string> {
  const token = getToken();
  const b64 = await fileToBase64(file);
  const res = await fetch("/api/integrations/parse-doc", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ filename: file.name, content_base64: b64 }),
  });
  const j = await res.json();
  if (!res.ok || !j?.success) throw new Error(j?.message || "Không đọc được nội dung tài liệu.");
  return j.data?.text || "";
}
