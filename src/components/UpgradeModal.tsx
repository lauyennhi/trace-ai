import React, { useEffect, useState } from "react";
import { Building2, Check, CheckCircle2, Copy, CreditCard, Loader2, QrCode, ShieldCheck } from "lucide-react";
import { User } from "../types";
import { api } from "../lib/api";
import { Modal, Skeleton, useToast } from "./ui";

interface CheckoutQrData {
  org_id?: string;
  plan: string;
  amount_vnd: number;
  transfer_code: string;
  qr_image_url: string;
  bank_name: string;
  account_no: string;
  account_name: string;
}

export interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  currentPlan?: string;
  initialTab?: "pro" | "school";
  onUpgraded?: (result: {
    plan: string;
    quota?: { courses_used: number; courses_max: number; students_used: number; students_max: number };
  }) => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  open,
  onClose,
  user,
  currentPlan,
  initialTab = "pro",
  onUpgraded,
}) => {
  const toast = useToast();
  const [tab, setTab] = useState<"pro" | "school">(initialTab);
  const [qrData, setQrData] = useState<CheckoutQrData | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrBroken, setQrBroken] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [orgName, setOrgName] = useState(user.organization_name || "");
  const [contactName, setContactName] = useState(user.name || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState("");
  const [roleTitle, setRoleTitle] = useState("Giảng viên / Trưởng bộ môn");
  const [estimatedStudents, setEstimatedStudents] = useState("500");
  const [note, setNote] = useState("");
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadSent, setLeadSent] = useState(false);

  const plan = currentPlan || (user.plan as string) || "plg_free";
  const isProOrHigher = plan === "lecturer_pro" || plan === "school_license";

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setLeadSent(false);
    setQrBroken(false);
    setOrgName(user.organization_name || "");
    setContactName(user.name || "");
    setEmail(user.email || "");
  }, [open, initialTab, user.organization_name, user.name, user.email]);

  useEffect(() => {
    if (!open || tab !== "pro") return;
    let cancelled = false;
    setQrLoading(true);
    api<CheckoutQrData>("/api/billing/checkout-qr", {
      method: "POST",
      body: { plan: "lecturer_pro" },
    })
      .then((res) => {
        if (!cancelled) setQrData(res);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setQrData({
            plan: "lecturer_pro",
            amount_vnd: 199000,
            transfer_code: `TRACEPRO ${(user.organization_id || user.id).slice(0, 8).toUpperCase()}`,
            qr_image_url: "",
            bank_name: "MB Bank",
            account_no: "0000123456789",
            account_name: "CONG TY CP TRACEEDU VIET NAM",
          });
          if (err?.message) toast.info(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, user.organization_id, user.id]);

  const copyValue = (key: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1800);
  };

  const confirmTransfer = async () => {
    setConfirmBusy(true);
    try {
      const res = await api<{ organization?: { plan?: string }; quota?: any }>("/api/billing/confirm-demo", {
        method: "POST",
        body: { plan: "lecturer_pro", transfer_code: qrData?.transfer_code },
      });
      toast.success("Đã kích hoạt Gói Giảng viên Pro (6 lớp / 300 sinh viên).");
      onUpgraded?.({
        plan: res?.organization?.plan || "lecturer_pro",
        quota: res?.quota || {
          courses_used: user.quota?.courses_used ?? 0,
          courses_max: 6,
          students_used: user.quota?.students_used ?? 0,
          students_max: 300,
        },
      });
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Không thể xác nhận nâng cấp.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const submitSchoolLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !email.trim()) {
      toast.error("Vui lòng nhập tên Khoa/Trường và email liên hệ.");
      return;
    }
    setLeadBusy(true);
    try {
      await api("/api/leads", {
        method: "POST",
        body: {
          organization_name: orgName.trim(),
          contact_name: contactName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          role: roleTitle.trim() || "Giảng viên",
          estimated_students: Number(estimatedStudents) || 500,
          note: note.trim() || undefined,
          source: "teacher_upgrade_modal",
        },
      });
      setLeadSent(true);
      toast.success("Đã gửi đề xuất triển khai cấp Khoa / Trường.");
    } catch (err: any) {
      toast.error(err.message || "Không thể gửi yêu cầu. Vui lòng thử lại.");
    } finally {
      setLeadBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-2xl"
      title="Nâng cấp định mức giảng dạy"
      subtitle="Mở rộng quy mô lớp học cá nhân hoặc đề xuất cấp phép toàn Khoa / Trường"
      icon={<CreditCard className="w-4 h-4" />}
    >
      <div className="space-y-5" data-testid="upgrade-modal">
        {/* Clean Notion Hairline Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-surface-2 border border-line" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pro"}
            onClick={() => setTab("pro")}
            data-testid="upgrade-tab-pro"
            className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              tab === "pro" ? "bg-surface text-ink shadow-xs border border-line" : "text-ink-2 hover:text-ink"
            }`}
          >
            <QrCode className="w-3.5 h-3.5 text-brand" />
            Gói Giảng viên Pro · 199.000đ/tháng
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "school"}
            onClick={() => setTab("school")}
            data-testid="upgrade-tab-school"
            className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              tab === "school" ? "bg-surface text-ink shadow-xs border border-line" : "text-ink-2 hover:text-ink"
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-brand" />
            Đề xuất Khoa / Trường (School License)
          </button>
        </div>

        {tab === "pro" ? (
          <div className="space-y-4">
            {/* Value Summary */}
            <div className="rounded-xl border border-line bg-surface-2/40 p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-[220px]">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-ink">Lecturer Pro</span>
                  {isProOrHigher && <span className="chip chip-green">Đang kích hoạt</span>}
                </div>
                <ul className="space-y-1.5 text-xs text-ink-2">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                    <span>Mở rộng lên <strong className="text-ink">6 lớp học / 300 sinh viên</strong> mỗi học kỳ</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                    <span>Nhập danh sách Excel (.xlsx) &amp; xuất hồ sơ kiểm toán Word (.docx) không giới hạn</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                    <span>Báo cáo độ tin cậy AI (Pearson r 0–10) &amp; SpeedGrader chấm liên hoàn</span>
                  </li>
                </ul>
              </div>
              <div className="text-right shrink-0">
                <div className="font-display text-2xl font-bold text-ink tabular-nums">199.000đ</div>
                <div className="text-[11px] text-mute">/ tháng · hủy bất kỳ lúc nào</div>
              </div>
            </div>

            {/* VietQR + Bank Transfer Details */}
            {qrLoading || !qrData ? (
              <div className="grid sm:grid-cols-[180px_1fr] gap-4 items-center">
                <Skeleton className="h-44 w-full" />
                <div className="space-y-2.5">
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-[184px_1fr] gap-4 items-center rounded-xl border border-line p-4 bg-surface">
                <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface-2/50 p-3">
                  {qrData.qr_image_url && !qrBroken ? (
                    <img
                      src={qrData.qr_image_url}
                      alt="Mã thanh toán VietQR"
                      onError={() => setQrBroken(true)}
                      className="w-36 h-36 object-contain rounded bg-white p-1"
                      data-testid="vietqr-image"
                    />
                  ) : (
                    <div className="w-36 h-36 rounded bg-surface border border-dashed border-line flex flex-col items-center justify-center text-center p-3">
                      <QrCode className="w-10 h-10 text-brand mb-1.5" />
                      <span className="text-[11px] font-medium text-mute">VietQR 24/7</span>
                    </div>
                  )}
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-mute mt-2">Quét bằng App Ngân hàng</span>
                </div>

                <div className="divide-y divide-line text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-mute">Ngân hàng</span>
                    <strong className="text-ink font-semibold">{qrData.bank_name}</strong>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-mute">Số tài khoản</span>
                    <div className="flex items-center gap-1.5">
                      <strong className="font-mono text-ink">{qrData.account_no}</strong>
                      <button
                        type="button"
                        onClick={() => copyValue("acc", qrData.account_no)}
                        className="p-1 rounded hover:bg-surface-2 text-mute hover:text-ink"
                        aria-label="Sao chép số tài khoản"
                      >
                        {copiedField === "acc" ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-mute">Chủ tài khoản</span>
                    <strong className="text-ink text-right">{qrData.account_name}</strong>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-mute">Số tiền</span>
                    <strong className="text-brand font-bold tabular-nums">{qrData.amount_vnd.toLocaleString("vi-VN")}đ</strong>
                  </div>
                  <div className="pt-2 flex items-center justify-between gap-2">
                    <span className="text-mute">Nội dung CK</span>
                    <div className="flex items-center gap-1.5">
                      <span className="chip chip-brand font-mono">{qrData.transfer_code}</span>
                      <button
                        type="button"
                        onClick={() => copyValue("code", qrData.transfer_code)}
                        className="p-1 rounded hover:bg-surface-2 text-mute hover:text-ink"
                        aria-label="Sao chép nội dung chuyển khoản"
                      >
                        {copiedField === "code" ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-mute flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" />
                Tự động đối soát qua Webhook VietQR hoặc xác nhận tức thì trong chế độ thử nghiệm.
              </p>
              <button
                type="button"
                onClick={confirmTransfer}
                disabled={confirmBusy || plan === "school_license"}
                data-testid="confirm-upgrade-btn"
                className="btn btn-primary btn-sm"
              >
                {confirmBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                {plan === "school_license"
                  ? "Đã thuộc gói School License"
                  : "Xác nhận đã chuyển khoản (Kích hoạt ngay)"}
              </button>
            </div>
          </div>
        ) : leadSent ? (
          <div className="rounded-xl border border-line bg-surface-2/40 p-6 text-center space-y-2.5" data-testid="upgrade-lead-success">
            <div className="w-10 h-10 rounded-full bg-[#f0fdf4] border border-[#bbf7d0] text-[#16a34a] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-ink">Đã tiếp nhận đề xuất triển khai cấp Khoa / Trường</h4>
            <p className="text-xs text-ink-2 max-w-md mx-auto leading-relaxed">
              Bộ phận Đại học của TraceEdu sẽ gửi hồ sơ kỹ thuật, cam kết bảo mật Nghị định 13/2023/NĐ-CP (DPA) và tài khoản Pilot cho đơn vị trong vòng 24 giờ làm việc.
            </p>
            <div className="pt-2">
              <button type="button" onClick={onClose} className="btn btn-dark btn-sm">
                Đóng cửa sổ
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitSchoolLead} className="space-y-3.5" data-testid="upgrade-school-form">
            <div className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-xs text-ink-2 leading-relaxed">
              <strong className="text-ink">Gói School License (30.000–60.000đ / SV / học kỳ):</strong> Không giới hạn môn học, phân tách dữ liệu độc lập theo trường (PostgreSQL RLS), đăng nhập SSO <code className="font-mono">@edu.vn</code> và báo cáo năng lực tư duy cấp Ban Chủ nhiệm Khoa.
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Tên Trường / Khoa *</label>
                <input
                  className="input !py-2 !text-xs"
                  required
                  placeholder="VD: Khoa Kinh tế - ĐH Kinh tế TP.HCM"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Người đề xuất *</label>
                <input
                  className="input !py-2 !text-xs"
                  required
                  placeholder="Họ và tên giảng viên / quản lý"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Email công vụ (@edu.vn) *</label>
                <input
                  className="input !py-2 !text-xs"
                  type="email"
                  required
                  placeholder="ten@truong.edu.vn"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Số điện thoại liên hệ</label>
                <input
                  className="input !py-2 !text-xs"
                  placeholder="09xx xxx xxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Vai trò công tác</label>
                <input
                  className="input !py-2 !text-xs"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Quy mô sinh viên dự kiến</label>
                <input
                  className="input !py-2 !text-xs"
                  type="number"
                  min={50}
                  step={50}
                  value={estimatedStudents}
                  onChange={(e) => setEstimatedStudents(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="label">Ghi chú nhu cầu triển khai (tùy chọn)</label>
              <textarea
                className="input !py-2 !text-xs resize-none"
                rows={2}
                placeholder="VD: Thí điểm cho 4 lớp học phần Kinh tế vĩ mô trong học kỳ tới..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">
                Hủy
              </button>
              <button type="submit" disabled={leadBusy} className="btn btn-dark btn-sm" data-testid="upgrade-lead-submit">
                {leadBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
                {leadBusy ? "Đang gửi…" : "Gửi đề xuất Pilot Khoa / Trường"}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
