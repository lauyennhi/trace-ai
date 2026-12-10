# Sổ tay Vận hành & Triển khai Production: TraceEdu trên Vercel & Supabase PostgreSQL

| Thuộc tính tài liệu | Chi tiết kỹ thuật |
| :--- | :--- |
| **Mã tài liệu** | `RUNBOOK-PROD-2.5` |
| **Phiên bản** | `3.0 (Kiến trúc Multi-Tenant Serverless)` |
| **Đối tượng áp dụng** | Kỹ sư DevOps, Kỹ sư Backend, Quản trị viên CNTT Trường Đại học |
| **Hạ tầng mục tiêu** | Vercel Pro (Edge CDN + Serverless Node.js ESM) + Supabase PostgreSQL (`ap-southeast-1`) |
| **Tên miền chính thức** | `https://traceedu.vn` |
| **Mục tiêu SLA** | `99.9%` Uptime, `< 200ms` phản hồi nộp bài bất đồng bộ, RPO `< 24h` |

---

## 1. Tổng quan Kiến trúc Production

TraceEdu vận hành theo mô hình **Stateless Serverless API kết hợp Multi-Tenant PostgreSQL có cô lập dữ liệu cấp dòng (Row Level Security - RLS)**, đảm bảo khả năng chịu tải tức thời khi hàng trăm sinh viên cùng nộp bài cuối kỳ mà không phát sinh chi phí máy chủ nhàn rỗi:

```mermaid
flowchart LR
    subgraph Client["Trình duyệt Sinh viên & Giảng viên"]
        SPA["React 19 SPA (Code-Split)\nClean URLs (/course/*, /privacy-academic)"]
    end

    subgraph Vercel["Hạ tầng Vercel (Region: sin1 - Singapore)"]
        CDN["Vercel Edge Network\n(dist/ Static Assets)"]
        API["Serverless Function: api/index.mjs\n(maxDuration: 60s, SSE Stream, evalQueue)"]
        CRON["Vercel Cron (0 19 * * * UTC / 02:00 ICT)\nGET /api/cron/backup"]
    end

    subgraph Supabase["Supabase Cloud (ap-southeast-1)"]
        AUTH["Supabase Auth\n(Google & Microsoft Azure OAuth @edu.vn)"]
        PG["PostgreSQL 15+ Multi-Tenant + RLS\n(organizations, documents, leads,\naudit_logs, ai_cost_logs)"]
    end

    subgraph External["Dịch vụ Tích hợp Bên ngoài"]
        GEMINI["Google Gemini Paid API\n(Tier 1 Flash-Lite + Tier 2 Pro\nZero-Training Enabled)"]
        RESEND["Resend SMTP/HTTP API\n(OTP Quên mật khẩu & Thư mời lớp)"]
        VIETQR["Cổng VietQR & Billing Webhook\n(Gói Lecturer Pro 199.000đ/tháng)"]
        WEBHOOK["Slack / Lark Webhook\n(Lead B2B & Cảnh báo vận hành)"]
    end

    SPA -->|"Tải tài nguyên tĩnh"| CDN
    SPA -->|"REST + SSE (/api/*)"| API
    SPA <-->|"OAuth 2.0 PKCE"| AUTH
    CRON -->|"Bearer CRON_SECRET"| API
    API <-->|"Service Role + TTL Sync (4s)"| PG
    API -->|"Paid API Key"| GEMINI
    API -->|"Transactional Email"| RESEND
    VIETQR -->|"BILLING_WEBHOOK_SECRET"| API
    API -->|"POST JSON"| WEBHOOK
```

> [!IMPORTANT]
> **Nguyên tắc đồng bộ đa phiên bản (Multi-Instance Sync):** Trên Vercel Serverless, nhiều container `api/index.mjs` có thể khởi chạy song song. Middleware `ensureDbSynced()` tự động đồng bộ trạng thái từ Supabase khi Cold Start và làm mới bộ đệm theo chu kỳ TTL `4.000ms`, đồng thời mọi thao tác ghi (`saveDocument`, `saveOrganization`, `saveLead`) đều thực thi **write-through trực tiếp** xuống PostgreSQL trước khi trả kết quả HTTP.

---

## 2. Giai đoạn 1: Khởi tạo & Cấu hình Supabase PostgreSQL

### Bước 1.1. Tạo Dự án Supabase ở Cụm Máy chủ Đông Nam Á

1. Đăng nhập vào bảng điều khiển [Supabase Dashboard](https://supabase.com/dashboard) bằng tài khoản quản trị hạ tầng của tổ chức.
2. Nhấn **New Project** và điền chính xác các thông số sau:
   - **Name:** `traceedu-production`
   - **Database Password:** Khởi tạo chuỗi ngẫu nhiên tối thiểu 32 ký tự và lưu vào trình quản lý mật khẩu nội bộ (`SUPABASE_DB_PASSWORD`).
   - **Region:** Chọn **`Southeast Asia (Singapore) - ap-southeast-1`** để đảm bảo độ trễ mạng từ các trường đại học tại Việt Nam đạt `20ms – 35ms`.
   - **Pricing Plan:** Khuyến nghị gói **Pro** khi vận hành chính thức từ 300 sinh viên trở lên để kích hoạt Daily Backups tự động, không tự tạm dừng (No Project Pausing) và giới hạn kết nối Supavisor cao.
3. Chờ khoảng 90 giây để cụm PostgreSQL khởi tạo hoàn tất. Truy cập **Project Settings -> API** để ghi nhận 3 giá trị:
   - `Project URL` (gán cho cả `SUPABASE_URL` và `VITE_SUPABASE_URL`)
   - `anon public` key (gán cho `VITE_SUPABASE_ANON_KEY`)
   - `service_role secret` key (gán cho `SUPABASE_SERVICE_ROLE_KEY` — **tuyệt đối không bao giờ gắn tiền tố `VITE_`**)

### Bước 1.2. Thực thi Lược đồ Đa thuê bao (`supabase/schema.sql`)

1. Tại thanh điều hướng trái của Supabase Dashboard, mở **SQL Editor -> New query**.
2. Sao chép toàn bộ nội dung tệp [schema.sql](file:///e:/file/TRACE%20EDU/supabase/schema.sql) trong kho mã nguồn và dán vào trình soạn thảo SQL.
3. Nhấn **Run** (`Ctrl + Enter`). Kịch bản được thiết kế lũy đẳng (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`), an toàn tuyệt đối khi chạy lại trên cơ sở dữ liệu đang có dữ liệu.
4. Lược đồ sẽ khởi tạo đầy đủ **5 bảng cốt lõi** cùng hệ thống chỉ mục và chính sách cô lập dữ liệu:
   - `public.organizations`: Quản lý đơn vị thuê bao (Trường, Khoa, hoặc không gian giảng viên độc lập) với ràng buộc gói cước `plan IN ('plg_free', 'lecturer_pro', 'school_license')`, hạn mức `max_courses` và `max_students`, cùng tên miền định danh `domain` (ví dụ: `ueh.edu.vn`).
   - `public.documents`: Kho lưu trữ tài liệu JSONB phân vùng theo `(collection, id)` kèm cột bắt buộc `organization_id`, chỉ mục tổ hợp `(collection, organization_id)` và trigger tự động cập nhật `updated_at`.
   - `public.leads`: Lưu trữ thông tin đăng ký triển khai thí điểm B2B từ trang chủ (`organization_name`, `contact_name`, `email`, `phone`, `role`, `estimated_students`, `status`, `source`, `note`).
   - `public.audit_logs`: Nhật ký kiểm toán bất biến ghi nhận mọi thao tác chấm điểm, sửa điểm, nâng cấp gói cước, đặt lại mật khẩu và xuất dữ liệu theo chỉ mục `(organization_id, created_at DESC)`.
   - `public.ai_cost_logs`: Nhật ký đo lường chi phí token thực tế theo từng lượt gọi AI Tier 1 (`Flash-Lite`) và Tier 2 (`Pro`) quy đổi sang USD và VNĐ theo `(organization_id, created_at DESC)`.

### Bước 1.3. Kiểm tra Xác nhận Bảng, Chỉ mục & Chính sách RLS

Chạy câu truy vấn kiểm tra sau trong **SQL Editor** để xác minh cả 5 bảng đều đã bật `Row Level Security` (`rowsecurity = true`) và không cấp quyền đọc/ghi trái phép cho `anon`:

```sql
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('organizations', 'documents', 'leads', 'audit_logs', 'ai_cost_logs')
ORDER BY tablename;
```

**Kết quả bắt buộc:** Trả về đúng `5 dòng` và cột `rls_enabled` của cả 5 dòng đều mang giá trị `true`.

### Bước 1.4. Cấu hình Đăng nhập Một lần (SSO OAuth) cho Tên miền `@edu.vn`

Để giảng viên và sinh viên đăng nhập tức thì bằng tài khoản email học thuật (Google Workspace for Education hoặc Microsoft Office 365 Education), cấu hình trong **Supabase Dashboard -> Authentication**:

#### A. Cấu hình URL Chuyển hướng (`Authentication -> URL Configuration`)
- **Site URL:** `https://traceedu.vn`
- **Redirect URLs:** Thêm đầy đủ danh sách cho phép sau:
  - `https://traceedu.vn`
  - `https://traceedu.vn/**`
  - `https://www.traceedu.vn/**`
  - `http://localhost:3000/**` *(chỉ giữ trong quá trình kiểm thử nội bộ)*

#### B. Cấu hình Google Workspace OAuth (`Authentication -> Providers -> Google`)
1. Truy cập [Google Cloud Console](https://console.cloud.google.com/) -> **APIs & Services -> OAuth consent screen**:
   - Chọn **External** (để hỗ trợ nhiều trường `@*.edu.vn` khác nhau), điền tên ứng dụng `TraceEdu`, email hỗ trợ `support@traceedu.vn`, và liên kết chính sách bảo mật `https://traceedu.vn/privacy-academic`.
   - Thêm các phạm vi (Scopes): `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `openid`.
2. Mở **Credentials -> Create Credentials -> OAuth client ID** (loại `Web application`):
   - **Authorized JavaScript origins:** `https://traceedu.vn`
   - **Authorized redirect URIs:** Dán chính xác Callback URL từ Supabase (`https://<project-ref>.supabase.co/auth/v1/callback`).
3. Sao chép **Client ID** và **Client Secret** dán vào mục **Google Provider** trên Supabase Dashboard và bật **Enable Sign in with Google**.

#### C. Cấu hình Microsoft Entra ID / Azure OAuth (`Authentication -> Providers -> Azure`)
1. Truy cập [Microsoft Entra Admin Center / Azure Portal](https://portal.azure.com/) -> **App registrations -> New registration**:
   - **Name:** `TraceEdu Academic SSO`
   - **Supported account types:** Chọn **`Accounts in any organizational directory (Any Microsoft Entra ID tenant - Multitenant)`** để hỗ trợ toàn bộ các trường đại học Việt Nam sử dụng hệ thống email Microsoft 365 (`@*.edu.vn`, `@student.*.edu.vn`).
   - **Redirect URI:** Chọn nền tảng `Web` và dán `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Sau khi tạo ứng dụng, ghi nhận **Application (client) ID**.
3. Vào **Certificates & secrets -> New client secret**:
   - Đặt thời hạn 24 tháng, nhấn **Add**, và sao chép ngay cột **`Value`** *(lưu ý: không sao nhầm cột `Secret ID`)*.
4. Vào **API permissions**: Đảm bảo đã có quyền `Microsoft Graph -> Delegated -> email, openid, profile, User.Read`.
5. Quay lại Supabase Dashboard -> **Authentication -> Providers -> Azure**:
   - Bật **Enable Sign in with Azure**.
   - **Azure Client ID:** Dán `Application (client) ID`.
   - **Secret:** Dán `Value` của Client Secret vừa tạo.
   - **Azure Tenant URL:** Đặt `https://login.microsoftonline.com/common` (hoặc `organizations` nếu chỉ cho phép tài khoản tổ chức/trường học).
6. Khi người dùng đăng nhập qua Google hoặc Microsoft, API `POST /api/auth/oauth` của TraceEdu sẽ xác thực `access_token` trực tiếp với `supabase.auth.getUser(access_token)`, trích xuất hậu tố tên miền email (ví dụ `@ueh.edu.vn`, `@fpt.edu.vn`) và tự động gán người dùng vào đúng `organization_id` của nhà trường nếu đã đăng ký trên hệ thống.

---

## 3. Giai đoạn 2: Cấu hình Biến Môi trường & Triển khai lên Vercel

### Bước 2.1. Kiểm tra Cấu hình Định tuyến trong `vercel.json`

Đảm bảo tệp [vercel.json](file:///e:/file/TRACE%20EDU/vercel.json) ở thư mục gốc của dự án chứa đầy đủ cấu hình định tuyến API, SPA Fallback, thời gian chờ Serverless `60 giây` và lịch chạy Cron sao lưu lúc `02:00 sáng giờ Việt Nam` (`19:00 UTC`):

```json
{
  "version": 2,
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "/api/index.mjs"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ],
  "functions": {
    "api/index.mjs": {
      "maxDuration": 60
    }
  },
  "crons": [
    {
      "path": "/api/cron/backup",
      "schedule": "0 19 * * *"
    }
  ]
}
```

### Bước 2.2. Khởi tạo Khóa Bí mật Mật mã chuẩn Production

Trước khi khai báo biến môi trường trên Vercel, chạy lệnh Node.js sau trên máy trạm quản trị để sinh các khóa bí mật chuẩn **64 ký tự thập lục phân (256-bit entropy)**:

```powershell
# 1. Sinh AUTH_SECRET (64 ký tự hex dùng ký phiên đăng nhập HMAC)
node -e "console.log('AUTH_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# 2. Sinh CRON_SECRET (xác thực tiến trình sao lưu tự động từ Vercel Cron)
node -e "console.log('CRON_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# 3. Sinh BILLING_WEBHOOK_SECRET (xác thực webhook gạch nợ tự động VietQR)
node -e "console.log('BILLING_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

### Bước 2.3. Bảng Đặc tả Đầy đủ Biến Môi trường trên Vercel (`Production`)

Thiết lập toàn bộ các biến dưới đây trong **Vercel Project -> Settings -> Environment Variables** (áp dụng cho môi trường `Production` và `Preview`):

| Tên biến môi trường | Bắt buộc | Phạm vi | Giá trị mẫu / Quy tắc cấu hình chuẩn |
| :--- | :---: | :---: | :--- |
| `SUPABASE_URL` | Có | Server | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Server | `eyJhbGciOiJIUzI1NiIsInR5cCI6...` *(Chỉ dùng ở backend, giữ bí mật tuyệt đối)* |
| `VITE_SUPABASE_URL` | Có | Client | `https://<project-ref>.supabase.co` *(Dùng cho luồng OAuth PKCE ở trình duyệt)* |
| `VITE_SUPABASE_ANON_KEY` | Có | Client | `eyJhbGciOiJIUzI1NiIsInR5cCI6...` *(Khóa anon công khai, được bảo vệ bởi RLS)* |
| `GEMINI_API_KEY` | Có | Server | Khóa Google AI Studio / Vertex AI thuộc **Paid Billing Tier** |
| `AI_ZERO_TRAINING_CONFIRMED` | Có | Server | `"true"` *(Chỉ bật `"true"` sau khi đã gắn thẻ thanh toán Paid Tier cho Gemini API)* |
| `GEMINI_FAST_MODEL` | Khuyến nghị | Server | `"gemini-2.5-flash-lite"` *(Mô hình Tier 1 cho Co-Think, Live Coach, Are You Sure?)* |
| `GEMINI_FAST_FALLBACKS` | Khuyến nghị | Server | `"gemini-2.5-flash,gemini-2.0-flash"` |
| `GEMINI_PRO_MODEL` | Khuyến nghị | Server | `"gemini-2.5-pro"` *(Mô hình Tier 2 cho bộ chấm Rubric 6 tiêu chí 0–10)* |
| `GEMINI_PRO_FALLBACKS` | Khuyến nghị | Server | `"gemini-2.5-flash"` |
| `COURSE_MONTHLY_TOKEN_QUOTA` | Khuyến nghị | Server | `"2000000"` *(Ngân sách 2.000.000 token/học phần/tháng để bảo vệ biên lợi nhuận)* |
| `AUTH_SECRET` | Có | Server | Chuỗi hex **64 ký tự** sinh từ `crypto.randomBytes(32).toString('hex')` |
| `CRON_SECRET` | Có | Server | Chuỗi hex **64 ký tự**; Vercel tự động đính kèm vào header `Authorization: Bearer <CRON_SECRET>` |
| `RESEND_API_KEY` | Có | Server | `re_xxxxxxxxx` *(Dùng gửi mã OTP 6 chữ số đặt lại mật khẩu và email mời sinh viên)* |
| `LEAD_WEBHOOK_URL` | Tùy chọn | Server | URL Incoming Webhook của Slack / Lark / Discord nhận thông báo tức thì khi có trường đăng ký Pilot |
| `ALERT_WEBHOOK_URL` | Khuyến nghị | Server | URL Incoming Webhook nhận cảnh báo khẩn khi `/api/cron/backup` hoặc hàng đợi chấm gặp lỗi |
| `BILLING_WEBHOOK_SECRET` | Có | Server | Chuỗi hex **64 ký tự** xác thực giao dịch chuyển khoản VietQR tự động (Casso / SePay / cổng thanh toán) |
| `APP_URL` | Có | Server | `"https://traceedu.vn"` *(Không có dấu gạch chéo `/` ở cuối)* |
| `SEED_DEMO_DATA` | Có | Server | `"false"` trên Production thật (hoặc `"true"` trên môi trường Sandbox giới thiệu nhà đầu tư) |
| `ADMIN_PASSWORD` | Có | Server | Mật khẩu mạnh tối thiểu 16 ký tự cho tài khoản Quản trị viên hệ thống khởi tạo ban đầu |

> [!CAUTION]
> **Kiểm tra an toàn trước khi Build:** Tuyệt đối không khai báo `VITE_SUPABASE_SERVICE_ROLE_KEY`, `VITE_GEMINI_API_KEY` hay `VITE_AUTH_SECRET`. Mọi biến bắt đầu bằng `VITE_` sẽ được Vite đóng gói trực tiếp vào mã JavaScript phía trình duyệt.

### Bước 2.4. Triển khai Lên Vercel (GitHub CI/CD hoặc Vercel CLI)

#### Phương án A: Tích hợp Tự động qua GitHub (Khuyến nghị cho Vận hành Dài hạn)
1. Đẩy mã nguồn lên nhánh `main` của kho lưu trữ GitHub tổ chức (`lauyennhi/trace-ai`).
2. Vào [Vercel Dashboard](https://vercel.com/new) -> **Import Git Repository** -> Chọn kho mã nguồn.
3. Cấu hình Build & Output:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build` *(lệnh này lần lượt chạy `vite build` tách gói vendor, biên dịch `dist/server.cjs` và biên dịch `api/index.mjs`)*
   - **Output Directory:** `dist`
4. Mở mục **Project Settings -> Functions -> Function Region**: Chuyển từ mặc định `iad1` (US East) sang **`sin1` (Singapore)** để nằm sát cạnh cụm cơ sở dữ liệu Supabase `ap-southeast-1`, giảm thời gian truy vấn khứ hồi từ `250ms` xuống dưới `10ms`.
5. Nhấn **Deploy**.

#### Phương án B: Triển khai Trực tiếp bằng Vercel CLI
Trong trường hợp triển khai từ máy trạm kỹ thuật đã xác thực:

```powershell
# 1. Cài đặt Vercel CLI và liên kết dự án
npm install -g vercel
vercel login
vercel link

# 2. Kiểm tra kiểu tĩnh trước khi đóng gói
npm run lint

# 3. Triển khai thẳng lên môi trường Production
vercel --prod
```

---

## 4. Giai đoạn 3: Cấu hình Tên miền Riêng (`traceedu.vn`) & Xác thực Email

### Bước 3.1. Trỏ DNS cho Tên miền `traceedu.vn`
1. Trong **Vercel Project -> Settings -> Domains**, nhập `traceedu.vn` và nhấn **Add** (chọn phương án tự động thêm `www.traceedu.vn` chuyển hướng `308 Permanent Redirect` về `traceedu.vn`).
2. Đăng nhập trang quản trị DNS của nhà đăng ký tên miền `.vn` (VNNIC / PA Việt Nam / Nhân Hòa / Cloudflare DNS — lưu ý đặt chế độ **DNS Only / Tắt đám mây cam** khi đang cấp chứng chỉ SSL lần đầu) và cấu hình bản ghi:

| Loại bản ghi (Type) | Tên (Host / Name) | Giá trị đích (Value / Target) | TTL |
| :---: | :---: | :--- | :---: |
| `A` | `@` | `76.76.21.21` | `300` |
| `CNAME` | `www` | `cname.vercel-dns.com` | `300` |

3. Chờ 2–10 phút để Vercel tự động cấp phát chứng chỉ SSL/TLS Let's Encrypt cho cả `traceedu.vn` và `www.traceedu.vn`.

### Bước 3.2. Xác thực Tên miền Gửi Email trên Resend (`no-reply@traceedu.vn`)
1. Đăng nhập [Resend Dashboard](https://resend.com/domains) -> **Add Domain** -> Nhập `traceedu.vn` (Region: `Tokyo - ap-northeast-1` hoặc `Singapore` nếu khả dụng).
2. Thêm các bản ghi `TXT` (DKIM, SPF) và `MX` do Resend cung cấp vào bảng DNS của `traceedu.vn`.
3. Đợi trạng thái chuyển sang **`Verified`**. Việc này đảm bảo email chứa mã OTP đặt lại mật khẩu và thư mời tham gia học phần gửi tới hộp thư tường lửa nghiêm ngặt của các trường đại học (`@*.edu.vn`) vào thẳng Inbox 100%, không rơi vào Spam.

---

## 5. Giai đoạn 4: Sao lưu Tự động Hàng ngày (`/api/cron/backup`) & Cảnh báo Vận hành

### Cơ chế Hoạt động
- Theo cấu hình `"schedule": "0 19 * * *"` trong `vercel.json`, vào đúng **19:00 UTC mỗi ngày (tức 02:00 sáng giờ Việt Nam - ICT)** — khung giờ thấp điểm nhất của sinh viên đại học — hệ thống Vercel Cron tự động gọi `GET https://traceedu.vn/api/cron/backup` kèm header `Authorization: Bearer <CRON_SECRET>`.
- Endpoint `/api/cron/backup` thực hiện:
  1. Xác thực nghiêm ngặt header `CRON_SECRET` (hoặc token quản trị viên hợp lệ). Mọi truy cập không hợp lệ đều bị từ chối với mã `401 Unauthorized`.
  2. Chụp bản sao toàn vẹn (Snapshot JSON) thống kê số lượng bản ghi của các tập dữ liệu (`organizations`, `users`, `courses`, `assignments`, `submissions`, `leads`, `audit_logs`, `ai_cost_logs`) kèm dấu thời gian chuẩn ISO-8601 và ghi nhận sự kiện kiểm toán `system.cron_backup`.
  3. Nếu phát hiện lỗi kết nối Supabase hoặc bất thường dữ liệu, hệ thống lập tức bắn cảnh báo JSON tới `ALERT_WEBHOOK_URL` để đội kỹ thuật xử lý ngay lập tức.

### Kiểm thử Tay Tiến trình Cron Ngay sau Khi Deploy
Chạy lệnh PowerShell sau (thay `<CRON_SECRET_THUC_TE>` bằng giá trị đã cài trên Vercel):

```powershell
$headers = @{ Authorization = "Bearer <CRON_SECRET_THUC_TE>" }
Invoke-RestMethod -Method Get -Uri "https://traceedu.vn/api/cron/backup" -Headers $headers | ConvertTo-Json -Depth 4
```

**Kết quả kỳ vọng:** HTTP `200 OK` trả về đối tượng JSON có `ok: true` (hoặc `status: "ok"`), dấu thời gian sao lưu và số lượng tài liệu từng bảng.

---

## 6. Giai đoạn 5: Danh mục Kiểm thử Khói Production (Smoke-Test Checklist)

Không bàn giao môi trường Production cho bất kỳ trường đại học nào cho đến khi **toàn bộ 8 hạng mục dưới đây** đều đạt trạng thái hoàn thành:

- [ ] **1. Kiểm tra Sức khỏe Hệ thống & Cam kết Zero-Training (`/api/health`):**
  - Thực thi: `Invoke-RestMethod -Uri "https://traceedu.vn/api/health"`
  - Tiêu chuẩn đạt: Trả về HTTP `200`, xác nhận kết nối Supabase hoạt động, `ai_zero_training_confirmed: true`, không bật `AI_MOCK` trên môi trường thật.
- [ ] **2. Kiểm tra Định tuyến Clean URLs & Trang Pháp lý Học thuật (`/privacy-academic`):**
  - Thực thi: Mở trình duyệt ẩn danh truy cập trực tiếp `https://traceedu.vn/privacy-academic` và nhấn `F5` tải lại trang; đồng thời kiểm tra liên kết cũ dạng `#/privacy-academic`.
  - Tiêu chuẩn đạt: Trả về HTTP `200` (không bị lỗi `404 NOT_FOUND` của Vercel), URL tự chuẩn hóa sạch không còn dấu `#`, hiển thị đầy đủ nội dung tuân thủ Nghị định 13/2023/NĐ-CP và Phụ lục DPA để in PDF.
- [ ] **3. Kiểm tra SSO `@edu.vn` (Google & Microsoft) và Luồng Quên Mật khẩu:**
  - Thực thi: Tại màn hình Đăng nhập, nhấn đăng nhập bằng Google và Microsoft bằng tài khoản `@*.edu.vn`; thử tính năng **Quên mật khẩu** (`POST /api/auth/forgot-password` -> nhận mã OTP 6 số qua Resend -> `POST /api/auth/reset-password`).
  - Tiêu chuẩn đạt: Phiên đăng nhập khởi tạo thành công, gán đúng `organization_id`, mã OTP hết hạn đúng sau 15 phút và ghi nhận bản ghi `auth.password_reset` trong `audit_logs`.
- [ ] **4. Kiểm tra Phản hồi AI Thời gian thực SSE & Hàng đợi Chấm Bất đồng bộ:**
  - Thực thi: Đăng nhập vai trò Sinh viên, hoàn thành `Think First`, gửi tin nhắn `Co-Think` (quan sát chữ chạy mượt theo luồng `POST /api/chat/stream`), hoàn thành `Are you sure?` và nhấn **Nộp bài**.
  - Tiêu chuẩn đạt: Yêu cầu nộp bài trả về HTTP `200` dưới `200ms` với trạng thái `eval_status: "evaluating"`, giao diện tự động hỏi vòng `GET /api/submissions/:id/eval-status` mỗi `2.5 giây` cho tới khi `eval_status: "done"` cùng điểm Rubric 6 tiêu chí `0–10` và biểu đồ Radar lục giác.
- [ ] **5. Kiểm tra Biểu mẫu Thu thập Khách hàng Trường học (B2B Lead Capture):**
  - Thực thi: Tại trang chủ `https://traceedu.vn`, mở hộp thoại **"Triển khai thí điểm cho Nhà trường"**, gửi thông tin thử nghiệm.
  - Tiêu chuẩn đạt: `POST /api/leads` trả về HTTP `200`, tin nhắn thông báo đổ ngay vào kênh Slack/Lark qua `LEAD_WEBHOOK_URL`, và bản ghi xuất hiện trong thẻ **Leads** của trang Quản trị (`/admin`).
- [ ] **6. Kiểm tra Thanh toán VietQR Gói `Lecturer Pro` (`199.000 VNĐ/tháng`):**
  - Thực thi: Đăng nhập tài khoản giảng viên gói `plg_free`, mở hộp thoại Nâng cấp gói cước (`POST /api/billing/checkout-qr`), kiểm tra mã VietQR hiển thị đúng số tiền `199.000đ` và nội dung chuyển khoản `TRACEPRO <orgId>`. Giả lập gọi `POST /api/billing/webhook` kèm header bảo mật `BILLING_WEBHOOK_SECRET`.
  - Tiêu chuẩn đạt: Tổ chức của giảng viên tự động nâng cấp lên `plan: "lecturer_pro"`, hạn mức tăng tức thì từ `2 môn / 80 SV` lên `6 môn / 300 SV`, ghi nhận kiểm toán `billing.upgrade_lecturer_pro`.
- [ ] **7. Kiểm tra Cô lập Đa thuê bao (Multi-Tenant Isolation Check):**
  - Thực thi: Dùng token của Giảng viên thuộc Tổ chức A gọi API truy xuất danh sách bài nộp hoặc báo cáo Validation Study của Tổ chức B.
  - Tiêu chuẩn đạt: Máy chủ từ chối hoàn toàn (`403 Forbidden` hoặc `404 Not Found`), không rò rỉ bất kỳ thông tin sinh viên hay tài liệu lớp học nào giữa hai trường.
- [ ] **8. Kiểm tra Hiệu năng Gói tải Trang chủ (Bundle Size Check):**
  - Thực thi: Mở Chrome DevTools -> Network (Disable cache) tại `https://traceedu.vn`.
  - Tiêu chuẩn đạt: Gói JavaScript khởi tạo của trang chủ nhỏ hơn `300 KB` nhờ tách gói `vendor-charts`, `vendor-math`, `vendor-motion` và tải lười (`React.lazy`) các phân hệ bên trong.

---

## 7. Quy trình Xử lý Sự cố Khẩn cấp & Khôi phục (Incident & Rollback)

| Tình huống sự cố | Dấu hiệu nhận biết | Quy trình xử lý trong 5 phút |
| :--- | :--- | :--- |
| **Lỗi bản dựng mới sau khi Deploy** | Tỷ lệ lỗi HTTP `5xx` tăng đột biến trên Vercel Logs | Mở **Vercel Dashboard -> Deployments**, tìm bản triển khai ổn định liền trước, nhấn menu ba chấm -> **Instant Rollback**. Thời gian khôi phục: `< 15 giây`. |
| **Chạm ngưỡng Rate Limit Gemini API (`429`)** | Giờ cao điểm nộp bài, hàng đợi `evalQueue` tăng độ trễ | `evalQueue` tự động giới hạn đồng thời (`MAX_CONCURRENCY = 3`) và thử lại theo cấp số nhân (Exponential Backoff), đồng thời `aiRouter` tự chuyển đổi dự phòng từ `gemini-2.5-pro` sang `gemini-2.5-flash`. Kiểm tra `GET /api/admin/queue-stats` và nâng hạn mức Tier trên Google Cloud Billing nếu cần. |
| **Nghi ngờ lộ khóa `AUTH_SECRET` hoặc `BILLING_WEBHOOK_SECRET`** | Cảnh báo bảo mật nội bộ | Sinh khóa 64-hex mới, cập nhật trong **Vercel Environment Variables**, và nhấn **Redeploy** bản hiện tại để xoay vòng khóa (Key Rotation) trên toàn bộ Serverless instances. |
| **Khôi phục dữ liệu cấp thảm họa** | Thao tác nhầm trên dữ liệu cấp trường | Truy cập **Supabase Dashboard -> Database -> Backups**, sử dụng bản sao lưu hàng ngày hoặc **Point-in-Time Recovery (PITR)** kết hợp đối chiếu với snapshot kiểm toán từ `/api/cron/backup`. |
