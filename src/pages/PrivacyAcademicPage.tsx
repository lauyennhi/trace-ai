import React from "react";
import {
  ArrowLeft,
  Check,
  Database,
  FileCheck2,
  Lock,
  Printer,
  Scale,
  Server,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { TraceLogo } from "../components/TraceLogo";
import { navigateTo } from "../lib/router";

interface Props {
  onBack?: () => void;
}

const PILLARS = [
  {
    icon: Scale,
    badge: "Nghị định 13/2023/NĐ-CP",
    title: "Tuân thủ Bảo vệ Dữ liệu Cá nhân Việt Nam",
    points: [
      "Nhà trường / Khoa giữ vai trò Bên Kiểm soát Dữ liệu (Data Controller); TraceEdu là Bên Xử lý Dữ liệu (Data Processor) theo ủy quyền.",
      "Thu thập đồng thuận tường minh của sinh viên (lưu dấu thời gian consent_at) trước khi mở luồng tương tác AI.",
      "Bộ lọc PII tự động lược bỏ họ tên, email, số điện thoại và mã số sinh viên trước khi gửi ngữ cảnh tới API mô hình ngôn ngữ.",
    ],
  },
  {
    icon: Database,
    badge: "PostgreSQL RLS · Multi-Tenant",
    title: "Cô lập Dữ liệu Cấp Cơ sở Dữ liệu (organization_id)",
    points: [
      "Mỗi trường đại học được định danh bằng khóa organization_id riêng biệt, áp dụng chính sách Row-Level Security (RLS) trên Supabase PostgreSQL.",
      "Mã hóa truyền tải TLS 1.3 và mã hóa lưu trữ AES-256 cho toàn bộ bài nộp, hội thoại 3 chặng và bảng điểm 0–10.",
      "Nhật ký kiểm toán bất biến (audit_logs) ghi nhận mọi thao tác chỉnh sửa điểm số, phân quyền và xuất báo cáo học thuật.",
    ],
  },
  {
    icon: Lock,
    badge: "Zero-Training Paid API",
    title: "Cam kết Không Huấn luyện Mô hình AI Công khai",
    points: [
      "TraceEdu sử dụng kênh Google Gemini Paid API thương mại; dữ liệu đề bài, bản nháp và hội thoại tuyệt đối không dùng để huấn luyện mô hình công khai.",
      "Quyền sở hữu trí tuệ đối với đề bài và học liệu thuộc về Giảng viên và Nhà trường; quyền tác giả bài làm thuộc về Sinh viên.",
      "Thống kê lớp học áp dụng ngưỡng ẩn danh tối thiểu 5 sinh viên (k-anonymity >= 5) để bảo vệ quyền riêng tư cá nhân.",
    ],
  },
  {
    icon: Trash2,
    badge: "Data Retention & Erasure",
    title: "Lưu trữ Minh bạch, Tự Xuất (.json) & Quyền Được Xóa",
    points: [
      "Sinh viên chủ động tải trọn bộ dữ liệu cá nhân định dạng chuẩn JSON hoặc kích hoạt lệnh xóa vĩnh viễn lịch sử học tập ngay trong Hồ sơ tư duy.",
      "Thời hạn lưu trữ linh hoạt theo quy chế đào tạo của từng trường (mặc định 12–24 tháng phục vụ hậu kiểm và kiểm định chất lượng).",
      "Sao lưu định kỳ tự động hằng ngày lúc 02:00 ICT phục vụ khôi phục thảm họa và đối soát toàn vẹn dữ liệu.",
    ],
  },
];

const DPA_ROWS = [
  {
    item: "Chủ thể & Vai trò Pháp lý",
    spec: "Trường Đại học (Bên Kiểm soát Dữ liệu) — Công ty vận hành TraceEdu (Bên Xử lý Dữ liệu).",
    verify: "Hợp đồng Thí điểm / Phụ lục DPA ký kết song phương.",
  },
  {
    item: "Phạm vi Dữ liệu Xử lý",
    spec: "Họ tên, email @edu.vn, tiến trình Think First · Co-Think · Are you sure?, Perspective Lab, bài nộp & điểm Rubric 0–10.",
    verify: "Không thu thập dữ liệu sinh trắc học, vị trí GPS hay thiết bị ngoài trình duyệt.",
  },
  {
    item: "Tách biệt Đa thuê bao",
    spec: "Cô lập theo organization_id trên PostgreSQL RLS; phân tách quyền Student / Teacher / School Admin.",
    verify: "Kiểm thử truy cập chéo tổ chức & nhật ký audit_logs.",
  },
  {
    item: " Xử lý qua Mô hình AI",
    spec: "Lược PII trước khi gửi prompt; gọi qua Google Gemini Paid API cam kết Zero Data Retention for Training.",
    verify: "Cấu hình Paid API & kiểm tra payload đầu ra tại tầng máy chủ.",
  },
  {
    item: "Quyền Chủ thể Dữ liệu",
    spec: "Quyền được biết, đồng ý/rút lại đồng ý, xuất bản sao JSON và yêu cầu xóa dữ liệu trong vòng <= 72 giờ (hoặc tức thì trên ứng dụng).",
    verify: "Cổng tự phục vụ /profile (Xuất JSON & Xóa dữ liệu).",
  },
  {
    item: "Ứng phó Sự cố & Hoàn trả",
    spec: "Thông báo cho Đầu mối CNTT của Trường trong vòng <= 24 giờ nếu phát sinh sự cố; bàn giao .xlsx/.json và xóa sạch sau khi chấm dứt hợp đồng.",
    verify: "Quy trình SLA 99.9% & biên bản hủy dữ liệu.",
  },
];

export const PrivacyAcademicPage: React.FC<Props> = ({ onBack }) => {
  const handleBack = () => {
    if (onBack) onBack();
    else navigateTo("/");
  };

  return (
    <div
      data-testid="privacy-academic-page"
      className="min-h-screen bg-white text-[#111318] antialiased print:bg-white"
    >
      <style>{`
        @media print {
          @page { size: A4; margin: 14mm; }
          .no-print { display: none !important; }
          .print-break-avoid { break-inside: avoid; }
        }
      `}</style>

      {/* Top Sticky Bar */}
      <header className="no-print sticky top-0 z-40 h-16 border-b border-[#EAEAEA] bg-white/95 backdrop-blur-md">
        <div className="max-w-[1040px] mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F6368] hover:text-[#111318] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Trang chủ
            </button>
            <span className="h-4 w-px bg-[#EAEAEA]" />
            <TraceLogo tone="light" className="h-4.5 w-auto" />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-dark btn-sm rounded-full px-4"
            >
              <Printer className="w-3.5 h-3.5" />
              In Phụ lục DPA (PDF)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1040px] mx-auto px-5 md:px-8 py-12 md:py-16 space-y-12">
        {/* Document Header */}
        <section className="space-y-4 border-b border-[#EAEAEA] pb-9">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] font-semibold text-[#004E9A]">
            <ShieldCheck className="w-3.5 h-3.5" />
            TRUST CENTER · BẢO MẬT DỮ LIỆU HỌC THUẬT &amp; PHỤ LỤC DPA
          </div>

          <h1 className="font-display text-3xl md:text-[2.4rem] font-extrabold tracking-[-0.035em] leading-[1.12] text-[#111318] max-w-3xl">
            Cam kết Bảo vệ Dữ liệu Cá nhân, Cô lập Đa thuê bao &amp; Liêm chính Học thuật
          </h1>

          <p className="text-[15px] text-[#5F6368] leading-relaxed max-w-2xl">
            Tài liệu kỹ thuật và pháp chế dành cho Ban Giám hiệu, Phòng Công nghệ Thông tin, Phòng Pháp chế và Hội đồng Đảm bảo Chất lượng tại các Trường Đại học Việt Nam.
          </p>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#5F6368]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111318]">
              <FileCheck2 className="w-3.5 h-3.5 text-[#004E9A]" />
              Mã tài liệu: TRACE-DPA-VN-2026.2
            </span>
            <span>Căn cứ pháp lý: Nghị định 13/2023/NĐ-CP</span>
            <span>Hạ tầng: Vercel Serverless &amp; Supabase PostgreSQL (RLS)</span>
          </div>
        </section>

        {/* 4 Technical & Legal Pillars */}
        <section className="space-y-5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#004E9A]">
              4 Trụ cột Bảo vệ Dữ liệu
            </div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#111318] mt-1">
              Kiến trúc an toàn mặc định từ trình duyệt tới cơ sở dữ liệu
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {PILLARS.map((p) => (
              <div
                key={p.title}
                className="print-break-avoid rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="w-9 h-9 rounded-xl bg-white border border-[#EAEAEA] text-[#004E9A] flex items-center justify-center">
                    <p.icon className="w-4 h-4" />
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#EAEAEA] text-[11px] font-semibold text-[#5F6368]">
                    {p.badge}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-[#111318]">{p.title}</h3>
                <ul className="space-y-2 text-xs text-[#5F6368] leading-relaxed">
                  {p.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#004E9A] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture Flow Banner */}
        <section className="print-break-avoid rounded-2xl border border-[#EAEAEA] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111318]">
              <Server className="w-4 h-4 text-[#004E9A]" />
              <span>Luồng Xử lý &amp; Bảo vệ Dữ liệu Học thuật</span>
            </div>
            <span className="font-mono text-[11px] text-[#004E9A] font-semibold">
              TLS 1.3 · PII Scrubber · PostgreSQL RLS
            </span>
          </div>

          <div className="grid sm:grid-cols-4 gap-3 text-xs">
            {[
              [
                "01 · Đồng thuận & Xác thực",
                "Sinh viên xác nhận ConsentModal; hỗ trợ đăng nhập SSO @edu.vn (Google / Microsoft 365).",
              ],
              [
                "02 · Khử định danh (PII)",
                "Máy chủ loại bỏ tên, email, SĐT, MSSV khỏi nội dung trước khi chuyển tới cổng AI.",
              ],
              [
                "03 · Xử lý AI Không lưu trữ",
                "Google Gemini Paid API phản hồi 3 chặng (Think First · Co-Think · Are you sure?), không huấn luyện mô hình.",
              ],
              [
                "04 · Lưu trữ RLS theo Trường",
                "Ghi vào PostgreSQL phân vùng theo organization_id cùng nhật ký kiểm toán điểm bất biến.",
              ],
            ].map(([step, body]) => (
              <div key={step} className="rounded-xl bg-[#F7F7F5] border border-[#EAEAEA] p-3.5 space-y-1">
                <div className="font-bold text-[#111318]">{step}</div>
                <p className="text-[11.5px] text-[#5F6368] leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Printable DPA Summary Table */}
        <section className="print-break-avoid space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#004E9A]">
                Phụ lục Thỏa thuận Xử lý Dữ liệu (DPA Summary)
              </div>
              <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#111318] mt-1">
                Bảng Đặc tả Đính kèm Biên bản Ghi nhớ (MOU) &amp; Hợp đồng Nhà trường
              </h2>
            </div>
            <span className="text-xs text-[#5F6368]">Áp dụng cho Gói Khoa &amp; School License</span>
          </div>

          <div className="rounded-2xl border border-[#EAEAEA] overflow-hidden bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F7F5] border-b border-[#EAEAEA] text-[#5F6368] uppercase tracking-wider text-[10.5px]">
                  <th className="py-3 px-4 font-semibold w-[22%]">Hạng mục</th>
                  <th className="py-3 px-4 font-semibold w-[48%]">Cam kết Kỹ thuật &amp; Pháp lý</th>
                  <th className="py-3 px-4 font-semibold w-[30%]">Cơ chế Kiểm chứng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {DPA_ROWS.map((r) => (
                  <tr key={r.item} className="align-top">
                    <td className="py-3.5 px-4 font-bold text-[#111318]">{r.item.trim()}</td>
                    <td className="py-3.5 px-4 text-[#5F6368] leading-relaxed">{r.spec.trim()}</td>
                    <td className="py-3.5 px-4 text-[#111318] font-medium leading-relaxed">
                      {r.verify}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Print Signature & Contact Block */}
        <section className="print-break-avoid rounded-2xl border border-[#EAEAEA] bg-[#F8FAFC] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-bold text-[#111318]">
              Liên hệ Bộ phận Bảo mật &amp; Pháp chế Đại học (DPO)
            </div>
            <p className="text-xs text-[#5F6368]">
              Cần bản đầy đủ Hợp đồng MOU &amp; Phụ lục DPA có chữ ký số cho Hội đồng Trường? Liên hệ{" "}
              <strong className="text-[#111318]">dpo@traceedu.vn</strong> hoặc đăng ký thí điểm trực tiếp trên trang chủ.
            </p>
          </div>
          <button
            type="button"
            onClick={handleBack}
            className="no-print btn btn-ghost btn-sm rounded-full shrink-0"
          >
            Về Trang chủ TraceEdu
          </button>
        </section>
      </main>
    </div>
  );
};
