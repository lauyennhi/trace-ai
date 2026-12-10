import React, { useState } from "react";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import type { User } from "../types";
import { useToast } from "./ui";

/** Shown once to a student before anything of theirs is stored or sent to the AI. The server also refuses chat, Lab and Are-you-sure calls until consent is recorded. */
export const ConsentModal: React.FC<{ onAccepted: (u: User) => void; onDecline: () => void }> = ({ onAccepted, onDecline }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try { onAccepted(await api<User>("/api/me/consent", { method: "POST", body: { accept: true } })); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" data-testid="consent-modal" className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-3xl bg-surface p-6 shadow-2xl sm:p-8 border border-line">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h2 id="consent-title" className="text-xl font-semibold text-ink">Dữ liệu học tập của bạn</h2>
            <p className="text-xs text-mute">Tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ Dữ liệu Cá nhân</p>
          </div>
        </div>
        <div className="mt-5 space-y-4 text-sm text-ink-2">
          <p>TraceEdu ghi lại <b>quá trình bạn làm bài</b> để giảng viên thấy bạn đã nghĩ như thế nào, không chỉ bài nộp cuối.</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b>Lưu gì:</b> các tin nhắn qua 3 chặng (Think First, Co-Think, Are you sure?), câu hỏi mở khóa, tín hiệu nhịp độ làm bài (rời tab, dán văn bản, thời gian phản xạ 120s), bài nộp và điểm Rubric 0–10.</li>
            <li><b>Ai xem được:</b> giảng viên phụ trách môn học (cô lập theo từng trường bằng PostgreSQL RLS). Thống kê cả lớp hiển thị ẩn danh (từ 5 sinh viên trở lên). Hồ sơ tư duy công khai chỉ mở khi bạn tự tạo liên kết chia sẻ.</li>
            <li><b>Cam kết API trả phí &amp; không huấn luyện AI:</b> Dữ liệu được lược bỏ tên, email, số điện thoại trước khi gọi mô hình Google Gemini và <b>không dùng để huấn luyện mô hình công khai</b>.</li>
            <li><b>Điểm AI chỉ là đề xuất.</b> Giảng viên là người quyết định điểm cuối.</li>
            <li><b>Quyền của bạn:</b> tải toàn bộ dữ liệu (.json) hoặc xóa dữ liệu học tập bất cứ lúc nào ở mục <i>Hồ sơ tư duy → Dữ liệu của tôi</i>.</li>
          </ul>
          <div className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
            <span className="text-ink-2">Tài liệu pháp chế &amp; kỹ thuật đầy đủ:</span>
            <a
              href="/privacy-academic"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
            >
              Cam kết Bảo mật &amp; DPA <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button className="btn btn-ghost" onClick={onDecline} data-testid="consent-decline">Không đồng ý, đăng xuất</button>
          <button className="btn btn-primary" disabled={busy} onClick={accept} data-testid="consent-accept">Tôi đồng ý</button>
        </div>
      </div>
    </div>
  );
};
