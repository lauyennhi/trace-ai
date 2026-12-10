import React, { useEffect, useRef, useState } from "react";
import {
  Brain,
  Building2,
  Camera,
  Check,
  Copy,
  Download,
  GraduationCap,
  Link2,
  Link2Off,
  Loader2,
  Mail,
  Phone,
  Trash2,
  UserCog,
  UserRound,
  X,
} from "lucide-react";
import type { User } from "../types";
import { Avatar, EmptyState, Skeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { ProfileView, type ProfileData } from "../components/ProfileView";

type Share = { token: string; include_quotes: boolean; created_at: string } | null;

interface ProfilePageProps {
  user?: User;
  onUserUpdated?: (u: User) => void;
}

/** Center-crops and resizes an uploaded image file to a 256x256 JPEG (0.85 quality) data URL. */
function cropImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Tệp ảnh không hợp lệ."));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Trình duyệt không hỗ trợ xử lý ảnh."));
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ user: userProp, onUserUpdated }) => {
  const toast = useToast();
  const [accountUser, setAccountUser] = useState<User | null>(userProp || null);
  const isTeacher = accountUser?.role === "teacher";

  const [activeTab, setActiveTab] = useState<"thinking" | "account">(
    userProp?.role === "teacher" ? "account" : "thinking"
  );

  // Account form state
  const [name, setName] = useState(userProp?.name || "");
  const [email, setEmail] = useState(userProp?.email || "");
  const [phone, setPhone] = useState(userProp?.phone || "");
  const [className, setClassName] = useState(userProp?.class_name || "");
  const [school, setSchool] = useState(userProp?.school || userProp?.organization_name || "");
  const [avatar, setAvatar] = useState(userProp?.avatar || "");
  const [savingAccount, setSavingAccount] = useState(false);
  const [processingAvatar, setProcessingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Student thinking profile state
  const [data, setData] = useState<(ProfileData & { share: Share }) | null>(null);
  const [busy, setBusy] = useState(false);

  // Sync user prop or fetch /api/auth/me if not provided
  useEffect(() => {
    if (userProp) {
      setAccountUser(userProp);
      setName(userProp.name || "");
      setEmail(userProp.email || "");
      setPhone(userProp.phone || "");
      setClassName(userProp.class_name || "");
      setSchool(userProp.school || userProp.organization_name || "");
      setAvatar(userProp.avatar || "");
      if (userProp.role === "teacher") setActiveTab("account");
    } else {
      api<User>("/api/auth/me")
        .then((u) => {
          setAccountUser(u);
          setName(u.name || "");
          setEmail(u.email || "");
          setPhone(u.phone || "");
          setClassName(u.class_name || "");
          setSchool(u.school || u.organization_name || "");
          setAvatar(u.avatar || "");
          if (u.role === "teacher") setActiveTab("account");
        })
        .catch((e: any) => toast.error(e.message));
    }
  }, [userProp]);

  const loadThinkingProfile = () =>
    api("/api/me/profile")
      .then(setData)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    if (accountUser && accountUser.role === "student") {
      loadThinkingProfile();
    }
  }, [accountUser?.id, accountUser?.role]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...).");
      return;
    }
    setProcessingAvatar(true);
    try {
      const dataUrl = await cropImageToDataUrl(file);
      setAvatar(dataUrl);
    } catch (err: any) {
      toast.error(err.message || "Không xử lý được ảnh đại diện.");
    } finally {
      setProcessingAvatar(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      toast.error("Họ và tên cần ít nhất 2 ký tự.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      toast.error("Email không hợp lệ.");
      return;
    }
    setSavingAccount(true);
    try {
      const res = await api<{ user: User }>("/api/auth/profile", {
        method: "PUT",
        body: {
          name: trimmedName,
          email: trimmedEmail,
          phone: phone.trim(),
          class_name: className.trim(),
          school: school.trim(),
          avatar,
        },
      });
      const updated = (res as any)?.user || (res as unknown as User);
      if (updated) {
        setAccountUser(updated);
        onUserUpdated?.(updated);
      }
      toast.success("Đã lưu thay đổi tài khoản.");
    } catch (err: any) {
      toast.error(err.message || "Không lưu được thông tin tài khoản.");
    } finally {
      setSavingAccount(false);
    }
  };

  const link = data?.share ? `${window.location.origin}/#/p/${data.share.token}` : "";
  const share = async (include: boolean) => {
    setBusy(true);
    try {
      await api("/api/me/profile/share", { method: "POST", body: { include_quotes: include } });
      await loadThinkingProfile();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    setBusy(true);
    try {
      await api("/api/me/profile/share", { method: "DELETE" });
      await loadThinkingProfile();
      toast.success("Đã thu hồi liên kết.");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const exportData = async () => {
    try {
      const d = await api("/api/me/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "traceedu-du-lieu-cua-toi.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const deleteData = async () => {
    const word = window.prompt(
      "Thao tác này xóa toàn bộ cuộc chat, bài nộp và hồ sơ tư duy của bạn trong TraceEdu, và không hoàn tác được. Điểm giảng viên đã chấm cũng sẽ mất. Tài khoản vẫn còn.\n\nGõ XOA để xác nhận:"
    );
    if (word !== "XOA") return;
    setBusy(true);
    try {
      const r: any = await api("/api/me/delete-data", { method: "POST", body: { confirm: "XOA" } });
      toast.success(`Đã xóa ${r.deleted_chats} cuộc chat và ${r.deleted_submissions} bài nộp.`);
      await loadThinkingProfile();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const roleBadge = isTeacher ? "Giảng viên" : "Sinh viên";

  const accountSection = (
    <form onSubmit={handleSaveAccount} className="space-y-6">
      <div className="card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-line">
          <div className="relative shrink-0 self-start sm:self-center">
            <Avatar
              key={avatar || "empty"}
              name={name || accountUser?.name || "?"}
              src={avatar}
              size={72}
              className="ring-2 ring-brand/15 dark:ring-brand/30"
            />
            {processingAvatar && (
              <div className="absolute inset-0 rounded-full bg-black/45 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-ink truncate">
                {name || accountUser?.name || "Tài khoản của bạn"}
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-soft text-brand">
                {roleBadge}
              </span>
            </div>
            <p className="text-xs text-ink-2">
              Ảnh đại diện được tự động cắt vuông (256×256) và hiển thị trên thanh điều hướng, lớp học &amp; hồ sơ.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <button
                type="button"
                disabled={processingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-ghost btn-sm"
              >
                <Camera className="w-3.5 h-3.5" />
                Đổi ảnh đại diện
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar("")}
                  className="btn btn-ghost btn-sm text-red-600 dark:text-red-400"
                >
                  <X className="w-3.5 h-3.5" />
                  Xóa ảnh
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
              <UserRound className="w-3.5 h-3.5 text-brand" />
              Họ và tên
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isTeacher ? "VD: TS. Nguyễn Văn Hùng" : "VD: Lã Uyển Nhi"}
              className="input w-full"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
              <Mail className="w-3.5 h-3.5 text-brand" />
              Gmail / Email
            </span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="VD: tenban@neu.edu.vn"
              className="input w-full"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
              <Phone className="w-3.5 h-3.5 text-brand" />
              Số điện thoại
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="VD: 0912 345 678"
              className="input w-full"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
              <GraduationCap className="w-3.5 h-3.5 text-brand" />
              Lớp / Bộ môn
            </span>
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder={isTeacher ? "VD: Khoa CNTT · Bộ môn HTTT" : "VD: K65-CNTT2"}
              className="input w-full"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
              <Building2 className="w-3.5 h-3.5 text-brand" />
              Trường / Đơn vị
            </span>
            <input
              type="text"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="VD: Đại học Kinh tế Quốc dân"
              className="input w-full"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
          <p className="text-xs text-mute">
            Thông tin được lưu đồng bộ ngay lập tức trên toàn hệ thống TraceEdu.
          </p>
          <button type="submit" disabled={savingAccount || processingAvatar} className="btn btn-primary">
            {savingAccount ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            Lưu thay đổi
          </button>
        </div>
      </div>
    </form>
  );

  const empty =
    data && data.profile.evaluated === 0 && !(data.lab_summary && data.lab_summary.events > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-ink">
            {isTeacher
              ? "Quản lý tài khoản"
              : activeTab === "account"
                ? "Quản lý tài khoản"
                : "Hồ sơ tư duy của bạn"}
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            {isTeacher || activeTab === "account"
              ? "Cập nhật ảnh đại diện, email, số điện thoại, lớp / bộ môn và đơn vị công tác của bạn."
              : "Tổng hợp Rubric 6 tiêu chí (thang 0–10) từ bài tập 3 chặng và dấu vết đối chất trong Perspective Lab. Trợ lý AI cũng dựa vào đây để nhắc đúng điểm bạn cần rèn thêm."}
          </p>
        </div>

        {!isTeacher && (
          <div className="inline-flex items-center p-1 rounded-xl bg-surface-2 border border-line self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("thinking")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "thinking"
                  ? "bg-surface text-brand shadow-xs border border-line"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              Hồ sơ tư duy
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("account")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "account"
                  ? "bg-surface text-brand shadow-xs border border-line"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              Quản lý tài khoản
            </button>
          </div>
        )}
      </div>

      {isTeacher || activeTab === "account" ? (
        accountSection
      ) : !data ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : (
        <div className="space-y-6">
          {empty ? (
            <EmptyState
              icon={<UserRound className="h-8 w-8" />}
              title="Chưa có dấu vết tư duy nào"
              text="Hoàn thành một bài tập 3 chặng hoặc luyện đối chất trong Perspective Lab, hồ sơ sẽ xuất hiện tại đây."
            />
          ) : (
            <>
              <div className="card p-6">
                <ProfileView data={data} />
              </div>
              <div className="card p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-ink">Chia sẻ hồ sơ</h2>
                  <p className="text-sm text-ink-2">
                    Tạo một liên kết chỉ-xem để gửi nhà tuyển dụng hoặc hội đồng học bổng. Liên kết không chứa email,
                    điểm học phần hay nhật ký chat, và bạn thu hồi được bất cứ lúc nào.
                  </p>
                </div>
                <label className="flex items-start gap-3 text-sm text-ink">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={data.share?.include_quotes ?? false}
                    disabled={busy}
                    onChange={(e) => share(e.target.checked)}
                  />
                  <span>Kèm tối đa 3 trích đoạn tư duy tốt của tôi (lấy từ câu tôi đã viết)</span>
                </label>
                {!data.share ? (
                  <button className="btn btn-primary" disabled={busy} onClick={() => share(false)}>
                    <Link2 className="h-4 w-4" />
                    Tạo liên kết chia sẻ
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      readOnly
                      className="input flex-1 min-w-[220px] font-mono text-xs"
                      value={link}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Liên kết chia sẻ"
                    />
                    <button
                      className="btn btn-ghost"
                      onClick={() => {
                        navigator.clipboard?.writeText(link);
                        toast.success("Đã sao chép liên kết.");
                      }}
                    >
                      <Copy className="h-4 w-4" />
                      Sao chép
                    </button>
                    <button className="btn btn-ghost text-red-600 dark:text-red-400" disabled={busy} onClick={revoke}>
                      <Link2Off className="h-4 w-4" />
                      Thu hồi
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          <div className="card p-6 space-y-3" data-testid="my-data">
            <div>
              <h2 className="text-lg font-semibold text-ink">Dữ liệu của tôi</h2>
              <p className="text-sm text-ink-2">
                Bạn quyết định dữ liệu học tập của mình. Tải về để giữ một bản, hoặc xóa khi bạn không muốn TraceEdu
                lưu nữa.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={exportData} data-testid="export-data">
                <Download className="h-4 w-4" />
                Tải dữ liệu của tôi (.json)
              </button>
              <button
                className="btn btn-ghost text-red-600 dark:text-red-400"
                disabled={busy}
                onClick={deleteData}
                data-testid="delete-data"
              >
                <Trash2 className="h-4 w-4" />
                Xóa dữ liệu học tập của tôi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
