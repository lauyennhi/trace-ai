# TraceEdu: Tài liệu toàn bộ dự án

> **Less Paste, More Trace.**
> Nền tảng giáo dục nơi AI biết lùi lại đúng lúc, để tư duy độc lập được phép bắt đầu.

| | |
|---|---|
| Phiên bản tài liệu | 2.0, ngày 28/11/2026 (thay thế bản 1.0 ngày 20/11/2026) |
| Trạng thái sản phẩm | MVP chạy được (web app), đã thử với dữ liệu demo và AI giả lập; **chưa thử với Gemini thật ở các phần mới** |
| Mã nguồn | Repo `lauyennhi/trace-ai`, nhánh `claude/friendly-planck-3carcb` |
| Tài liệu liên quan | `docs/TraceEdu-SPEC.md` (đặc tả kỹ thuật v2.0 và mục 18 ghi chú triển khai), `docs/TraceEdu-mindmap.html` |
| Tài liệu này gồm | Định vị, chức năng, flow, giao diện, kiến trúc, nghiên cứu thị trường, rủi ro, lộ trình, phụ lục |

> **Những gì đã đổi so với bản 1.0** (đọc trước nếu bạn đã đọc bản cũ): luồng làm bài nay có **ba chặng** (Nghĩ trước → Cùng nghĩ → Bạn chắc chứ?); **Góc nhìn khác (Perspective Lab) là chế độ riêng**, không còn nằm trong bài; **bỏ chế độ Viết L2** (không giao bài L2 mới; bài cũ vẫn mở và chấm); **bỏ câu hỏi mức tự tin**; thêm **màn đồng ý, tải và xóa dữ liệu, thời hạn lưu**; trang chủ công khai sửa lại cho khớp với code.

**Cách đọc nhãn trạng thái**

| Nhãn | Nghĩa |
|---|---|
| ✅ Đã có | Có trong code, đã được kiểm tra tự động (AI giả lập) hoặc duyệt thử trên trình duyệt |
| 🟡 Một phần | Có nhưng còn giới hạn, nêu rõ trong mục |
| ⛔ Chưa có | Chưa có trong code |
| 🔬 Chưa kiểm chứng | Có tính năng nhưng chưa có số liệu thực nghiệm (đặc biệt: chưa chạy với Gemini thật) |

---

## Mục lục

1. [Tóm tắt điều hành](#1-tóm-tắt-điều-hành)
2. [Vấn đề và định vị](#2-vấn-đề-và-định-vị)
3. [Chức năng](#3-chức-năng)
4. [Flow hoạt động](#4-flow-hoạt-động)
5. [Giao diện và nhận diện thương hiệu](#5-giao-diện-và-nhận-diện-thương-hiệu)
6. [Kiến trúc kỹ thuật](#6-kiến-trúc-kỹ-thuật)
7. [Phân tích thị trường](#7-phân-tích-thị-trường)
8. [Mô hình kinh doanh và đi ra thị trường (giả thuyết)](#8-mô-hình-kinh-doanh-và-đi-ra-thị-trường-giả-thuyết)
9. [Rủi ro và giới hạn trung thực](#9-rủi-ro-và-giới-hạn-trung-thực)
10. [Lộ trình](#10-lộ-trình)
11. [Phụ lục](#11-phụ-lục)

---

## 1. Tóm tắt điều hành

**TraceEdu là gì.** Một lớp học trực tuyến (có môn học, mã mời, bài tập, chấm điểm) trong đó sinh viên làm bài **cùng một trợ lý AI**, nhưng AI được thiết kế để **không làm hộ**. Toàn bộ quá trình sinh viên nghĩ, hỏi, phản biện được ghi thành **"dấu vết tư duy"**. AI chấm quá trình này theo 5 tiêu chí kèm bằng chứng trích nguyên văn, và **giảng viên là người chốt điểm cuối**.

**Vấn đề giải quyết.** Gần như mọi sinh viên đã dùng AI cho bài tập. Giảng viên không còn biết bài nộp là sức nghĩ của sinh viên hay của máy, và các công cụ "bắt AI" (AI detector) bị nhiều trường bỏ vì sai số và bất công với người viết không phải bản ngữ. TraceEdu đổi câu hỏi từ *"bài này có phải AI viết không?"* sang *"sinh viên đã nghĩ như thế nào để có bài này?"*.

**Luồng làm bài: ba chặng, máy chủ ép đúng thứ tự**

1. **Nghĩ trước (Think First):** sinh viên nêu vấn đề và luận điểm của mình trước khi AI trả lời.
2. **Cùng nghĩ (Co-Think):** hỏi AI. AI mở khoảng **30% đáp án**, **70% bị che mờ ở máy chủ**; sinh viên trả lời các câu hỏi giảng viên chuẩn bị để mở khóa, rồi AI viết lại đáp án theo ý của chính sinh viên. Có nhận xét trực tiếp theo thời gian thực nếu giảng viên bật, và khóa dán nếu giảng viên đặt từ đầu.
3. **Bạn chắc chứ? (Are you sure?):** trước khi nộp, AI **hỏi ngược 3 câu** dựa trên chính bài sinh viên đã làm, chỉ ra chỗ yếu về lập luận, nguồn, logic. Giữ vững ý kiến có lý lẽ được tính là tốt; AI không bịa lỗi và không bảo nguồn của sinh viên là sai.

Sau đó hệ thống chấm theo rubric, giảng viên chấm và chốt điểm.

**Một chế độ riêng: Góc nhìn khác (Perspective Lab).** Sinh viên mở một văn bản (bài luận mẫu có thiên kiến, đoạn AI vừa viết, hoặc bài nháp của chính mình), bôi đen một luận điểm, bấm "Hmm... góc nhìn khác thì sao?", xem 1 đến 2 góc nhìn đối lập, rồi **bắt buộc** bảo vệ luận điểm hoặc chỉnh lại câu gốc. Không nộp, không chấm điểm; giảng viên xem được dấu vết.

**Bốn thứ khiến sinh viên có lý do ở lại (khác ChatGPT)**

1. AI **nhớ điểm yếu** của từng sinh viên qua các bài và nhắc đúng chỗ.
2. **Nhận xét trực tiếp** ngay trong lúc chat, kèm trích nguyên văn câu của sinh viên.
3. AI **bám tài liệu và tiêu chí chấm của chính lớp đó**.
4. **Hồ sơ tư duy mang theo được**, chia sẻ bằng liên kết chỉ-xem do sinh viên kiểm soát.

**Điểm mạnh thật:** ý tưởng rõ và khác với "AI detector" lẫn "AI gia sư"; phần khóa phía máy chủ là kỹ thuật thật, không phải lời hứa giao diện; mọi trích dẫn làm bằng chứng phải **có thật trong dữ liệu** nếu không bị loại; có bộ kiểm thử đa tầng (67 phép thử tự động) và bộ đo độ tin cậy điểm AI; có màn đồng ý, xóa dữ liệu, thời hạn lưu.

**Điểm yếu thật (cần nói thẳng với giám khảo và nhà đầu tư)**

- 🔬 **Chưa có bằng chứng thực nghiệm** rằng điểm AI đáng tin hoặc rằng sinh viên học tốt hơn. Số liệu hiện có là dữ liệu demo do hệ thống tự sinh.
- 🔬 **Chưa chạy bất kỳ phần nào của luồng mới với Gemini thật.** Mọi bài kiểm thử tự động dùng AI giả lập: chúng chứng minh *luật và đường nối*, **không** nói gì về chất lượng câu trả lời của Gemini (Bạn chắc chứ?, góc nhìn khác, chống ép đáp án).
- 🟡 **Bộ nhận diện "ép AI" bằng biểu thức chính quy yếu:** trên 10 câu tấn công độc lập, chỉ bắt được **3/10** (bắt 12/12 câu dùng để thiết kế). Hai lớp bảo vệ thật là quy tắc bất biến và cổng chặn đầu ra, chưa đo với Gemini thật.
- 🟡 Khóa dán/sao chép là **rào chắn, không phải bức tường**: sinh viên vẫn gõ lại từ màn hình khác được.
- ⛔ **Tiện ích trình duyệt**, **kiểm tra link/DOI**, **đọc PDF/Word cho tài liệu lớp** chưa có.
- Thị trường có đối thủ lớn đang tiến vào đúng chỗ này (Turnitin Clarity, Grammarly Authorship, các chế độ "học" của ChatGPT, Gemini, Claude), xem mục 7.

---

## 2. Vấn đề và định vị

### 2.1 Vấn đề

| Với ai | Nỗi đau |
|---|---|
| **Giảng viên** | Không phân biệt được bài do sinh viên nghĩ với bài do AI viết. Công cụ phát hiện AI cho kết quả xác suất, bị nhiều đại học tắt, và có nguy cơ buộc tội oan. Không thấy được *quá trình* học, chỉ thấy bài nộp cuối. |
| **Sinh viên** | Biết mình đang dựa vào AI nhưng không có cách nào chứng minh phần nào là của mình. Dùng AI thoải mái thì mất kỹ năng tự nghĩ; không dùng thì thiệt thòi. |
| **Nhà trường** | Chưa có quy chế AI rõ ràng, lo cho độ tin cậy của điểm số và văn bằng. |

### 2.2 Định vị

- **Câu định vị:** *"Tư duy không có đường tắt."*
- **Câu mô tả:** *Trở thành tiêu chuẩn kiểm định nhận thức mới của giáo dục hiện đại.*
- **Triết lý H.M.M:** **H**uman meets **M**achine to build the **M**ind.
  - Các công cụ khác: *Human asks Machine* (người hỏi, máy trả lời).
  - TraceEdu: *Human meets Machine to build the Mind* (người và máy tương tác qua lại để rèn trí óc).
- **Giọng thương hiệu:** tiếng "Hmm…" là âm thanh của một người đang nghĩ. Sản phẩm bảo vệ âm thanh đó trong thời đại AI.
- **Tên:** TraceEdu (logo viết "Trace Edu"). *Trace* = dấu vết tư duy; *Edu* = giáo dục. Slogan "Less Paste, More Trace".

> ⚠️ **Việc bạn cần tự làm:** chưa kiểm tra tên miền và nhãn hiệu cho "TraceEdu". Từ "trace" rất phổ biến, hãy tra trước khi in lên tài liệu gọi vốn.

### 2.3 Chân dung người dùng

| Vai trò | Mô tả | Việc họ cần làm | Điều TraceEdu cho họ |
|---|---|---|---|
| **Sinh viên** | Đại học, quen dùng ChatGPT/Gemini | Làm bài, hỏi AI, nộp bài; luyện tư duy ở Góc nhìn khác | Cách dùng AI mà vẫn là của mình; hồ sơ tư duy; nhận xét ngay |
| **Giảng viên** | Giao bài, chấm bài | Biết sinh viên nghĩ thế nào, chấm công bằng | Bằng chứng từng lượt; điểm AI đề xuất; thống kê lớp; kiểm soát mức "ma sát" |
| **Quản trị viên** | Người của trường/đơn vị vận hành | Quản người dùng, phân quyền, chính sách dữ liệu | Quản lý người dùng, môn học, quyền, nhật ký, thời hạn lưu dữ liệu |

### 2.4 Nguyên tắc thiết kế xuyên suốt (P1 đến P9)

Các nguyên tắc này lấy từ đặc tả (`docs/TraceEdu-SPEC.md`) và được áp dụng trong code:

| # | Nguyên tắc | Ví dụ trong sản phẩm |
|---|---|---|
| P1 | **Máy chủ ép luật, giao diện chỉ phản ánh** | Thứ tự chặng, khóa chat chưa ghi ý, chặn dán, số câu hỏi Bạn chắc chứ? đều do máy chủ kiểm tra |
| P2 | **Nội dung bị ẩn không bao giờ gửi về trình duyệt sinh viên** | 70% đáp án bị che; tài liệu lớp chỉ hiện tên và dung lượng |
| P3 | **AI đề xuất, giảng viên chốt** | Điểm quá trình là đề xuất; điểm cuối do giảng viên |
| P4 | **Trích dẫn làm bằng chứng phải có thật** | Highlight không có trong dữ liệu bị loại; nhận xét trực tiếp không được bịa trích dẫn |
| P5 | **Việc cần chắc chắn thì do code làm, không nhờ AI đoán** | Cắt đoạn che mờ, độ giống văn bản, đếm lượt, chặn dán |
| P6 | **Trung thực trong giao diện** | Nhãn "Dữ liệu demo", "Minh họa", ẩn số khi chưa có bằng chứng |
| P7 | **Không bịa nguồn, không bịa đường link** | Góc nhìn khác chỉ dẫn tên tài liệu thật của lớp; không bao giờ có URL |
| P8 | **Thu thập dữ liệu tối thiểu, có đồng ý** | Màn đồng ý; lược tên, email, số điện thoại trước khi gửi AI |
| P9 | **Ngôn ngữ nhân quả thận trọng** | "Có xu hướng", "có thể", không khẳng định chắc chắn về nguyên nhân |

---

## 3. Chức năng

### 3.1 Bản đồ chức năng

```mermaid
mindmap
  root((TraceEdu))
    Sinh viên
      Tham gia lớp bằng mã mời
      Làm bài 3 chặng
        Nghĩ trước
        Cùng nghĩ
          Che mờ và mở khóa
          Chat Socratic
          Nhận xét trực tiếp
        Bạn chắc chứ? 3 câu
      Góc nhìn khác chế độ riêng
        Bôi đen và xem góc nhìn đối lập
        Bảo vệ hoặc điều chỉnh
      Nộp bài và xem kết quả
      Hồ sơ tư duy
        Liên kết chia sẻ
      Dữ liệu của tôi
        Tải xuống
        Xóa
    Giảng viên
      Môn học và mã mời
      Giao bài, chọn mức ma sát
      Tài liệu của lớp
      Đọc bằng chứng và chấm điểm
      Xem dấu vết Góc nhìn khác
      Thống kê lớp
      Độ tin cậy điểm AI
    Quản trị
      Người dùng và phân quyền
      Môn học
      Nhật ký
      Thời hạn lưu dữ liệu
      Dữ liệu demo
    Trang chủ công khai
```

### 3.2 Tài khoản, vai trò, phân quyền ✅

- **3 vai trò:** sinh viên, giảng viên, quản trị viên. Đăng nhập bằng email và mật khẩu (băm scrypt có muối). Phiên đăng nhập bằng token ký.
- **Đăng ký:** có thể bật/tắt toàn hệ thống; có thể cho phép hoặc không cho giảng viên tự đăng ký.
- **Phân quyền mịn:** quản trị viên bật/tắt từng quyền theo vai trò.
  - Giảng viên: tạo môn học, quản lý bài tập, chấm điểm, quản lý thành viên.
  - Sinh viên: tham gia lớp, dùng chat AI, nộp bài.
- **Màn đồng ý (mới):** sinh viên chưa đồng ý thì **máy chủ từ chối** mọi thao tác dùng AI (chat, Bạn chắc chứ?, Góc nhìn khác); từ chối đồng ý thì đăng xuất.
- **Nhật ký (audit log)** cho các thao tác quản trị và quyền riêng tư.
- **Tài khoản demo** để dùng thử nhanh (xem phụ lục).

### 3.3 Môn học ✅

| Chức năng | Chi tiết |
|---|---|
| Tạo / sửa / xóa môn | Tên, mã môn (tự viết hoa), học kỳ, mô tả, màu thẻ |
| Mã mời | Sinh viên vào lớp bằng mã; giảng viên **tạo mã mới** (mã cũ hết hiệu lực) |
| Thành viên | Xem danh sách, tìm kiếm, **xóa sinh viên khỏi lớp**; sinh viên có thể rời lớp |
| Chuyển giảng viên phụ trách | Chỉ quản trị viên |
| **Tài liệu của lớp** | Xem mục 3.6.6 |
| **Tab Góc nhìn khác** | Giảng viên xem dấu vết Lab của lớp; sinh viên mở Lab ngay trong môn (mục 3.7) |
| **Tab Thống kê** | Chỉ giảng viên (mục 3.8.3) |

Khi xóa môn học, **các phiên Góc nhìn khác của môn đó cũng bị xóa**.

### 3.4 Bài tập: ba kiểu nộp ✅

| Kiểu | Mô tả |
|---|---|
| **Chỉ nộp file** | Sinh viên đính kèm file hoặc nhập văn bản. Không có chat AI, không chấm quá trình. |
| **Chỉ chat AI** | Sinh viên làm bài qua cuộc trò chuyện với AI. Phải trao đổi **ít nhất 3 lượt** mới nộp được. |
| **Cả hai** | Chat AI kèm file đính kèm. |

> **Đã gỡ:** chế độ **Viết ngoại ngữ (L2)**. Giảng viên không tạo được bài L2 mới (máy chủ trả lỗi 400). **Bài L2 đã giao trước đây vẫn mở, vẫn chấm như cũ** (mục 3.6.7). Chỉ khi sửa một bài L2 cũ thì mới thấy lại lựa chọn này trong form.

**Mỗi bài tập có các lựa chọn của giảng viên:**

| Lựa chọn | Giá trị | Ý nghĩa |
|---|---|---|
| Chế độ AI | **Socratic** / Thường | Socratic: AI hỏi gợi mở, không đưa đáp án ngay |
| **Ma sát đầu vào (Nghĩ trước)** | Không có / Nhắc nhẹ / Bắt buộc | Sinh viên phải viết ý riêng (trả lời ≥ 2 câu, tổng ≥ 40 ký tự) trước khi AI trả lời. Nhắc nhẹ cho phép bỏ qua nhưng **có ghi nhận** |
| Câu hỏi định hướng | Tối đa 3 câu, giảng viên sửa được | Mặc định: luận điểm cốt lõi; dẫn chứng định dùng; điều còn băn khoăn |
| **Che mờ câu trả lời** | Không che / Che mờ có thể bỏ qua / Che mờ bắt buộc | Hiện 30% (3–4 dòng), che 70%. Bắt buộc: phải trả lời ≥ 2 câu hỏi (≥ 30 ký tự) mới đọc tiếp |
| **Dán và sao chép** | Cho phép có ghi nhận / **Khóa** | Khóa: chặn dán, thả, sao chép, cắt trong bài; máy chủ từ chối tin nhắn có ký tự dán |
| **Nhận xét trực tiếp** | Bật / Tắt | Sau mỗi lượt, hiện nhận xét kèm trích đoạn (tốn thêm 1 lượt gọi AI mỗi tin nhắn) |
| **Bạn chắc chứ?** | Bật/Tắt, Bắt buộc/Tùy chọn, **số câu hỏi 1 đến 5 (mặc định 3)** | Chặng cuối trước khi nộp. Bài tạo mới mặc định **bật**; bài cũ giữ **tắt** nên không đổi hành vi |
| Hạn nộp, nộp trễ | Ngày giờ; cho/không cho nộp trễ | |
| Đề bài, tiêu chí chấm, file đính kèm | Văn bản | Tiêu chí chấm cũng được đưa cho AI để dẫn dắt sinh viên theo hướng đó (không làm hộ) |

> **Đã gỡ:** câu hỏi **mức tự tin 1–5** ở chặng Nghĩ trước, và thẻ "độ tự tin so với tư duy" ở thống kê lớp. Máy chủ không còn nhận hay lưu trường `confidence`.

### 3.5 Trải nghiệm sinh viên làm một bài chat (3 chặng) ✅

Giao diện có **thanh chặng** khi giảng viên bật "Bạn chắc chứ?". Máy chủ quyết định chặng nào mở; giao diện chỉ phản ánh.

**Chặng 1: Nghĩ trước** (nếu giảng viên bật ma sát)
- Trả lời các câu hỏi định hướng bằng lời của mình. Máy chủ **khóa khung chat** cho đến khi đủ ý (với mức Bắt buộc).
- Ý ghi trước được đưa vào lệnh cho AI để AI nâng cấp đúng ý đó thay vì thay bằng ý của máy.

**Chặng 2: Cùng nghĩ**
1. Chat với trợ lý; chỉ báo **"h m m m…"** nhấp nhô khi AI đang nghĩ.
2. **Che mờ và mở khóa:** hiện đoạn đầu rõ nét, phần còn lại mờ; trả lời các câu hỏi để mở khóa; AI **viết lại đáp án theo ý của sinh viên**, sửa chỗ sai và gợi ý hướng khác.
3. **Nhận xét trực tiếp** dưới mỗi tin nhắn: một điểm mạnh hoặc điểm yếu theo một trong 5 tiêu chí, **trích nguyên văn** cụm từ của sinh viên, kèm một việc nhỏ nên làm tiếp.
4. **Khóa dán** (nếu bật): nhãn "Giảng viên đã khóa dán và sao chép trong bài này".
5. **Lưu nháp** tự động; đính kèm file nếu bài cho phép.
6. **Cần ≥ 3 lượt Cùng nghĩ** mới mở chặng sau và mới nộp được.

**Chặng 3: Bạn chắc chứ?** (nếu giảng viên bật)
- AI hỏi ngược **3 câu** (mặc định) dựa trên chính bài sinh viên đã làm. Mỗi câu nêu một loại vấn đề và **trích câu của chính sinh viên**.
- Sinh viên trả lời từng câu (≥ 10 ký tự, ≤ 3.000); **máy chủ đếm lượt**, hết số câu thì khóa.
- Nếu giảng viên đặt "Bắt buộc" thì chưa trả lời xong **không nộp được** (máy chủ trả lỗi 400).
- Chi tiết cơ chế ở mục 3.6.4.

### 3.6 Lõi "tư duy": các cơ chế

#### 3.6.1 Ma sát đầu vào (Nghĩ trước) ✅
Máy chủ không nhận tin nhắn hỏi AI nếu sinh viên chưa ghi ý (mức Bắt buộc). Ý ghi trước được **đưa vào lệnh cho AI** để AI nâng cấp đúng ý đó. Nếu bài đặt khóa dán, ô ghi ý cũng không dán được và số lần thử dán được ghi lại.

#### 3.6.2 Che mờ và mở khóa (Blur-to-Unlock) ✅
- AI soạn đáp án đầy đủ (250–400 từ) và 2–3 câu hỏi để sinh viên nêu quan điểm.
- **Phần bị che không bao giờ gửi về trình duyệt.** Máy chủ cắt đoạn đầu bằng thuật toán cố định (không để mô hình tự cắt, nên không rò rỉ).
- Mở khóa: sinh viên trả lời, AI tinh chỉnh đáp án theo ý họ.

#### 3.6.3 Chất vấn Socratic và lớp bảo vệ chống lách ✅ 🔬
Ba lớp:
1. **Quy tắc bất biến** đặt cuối lệnh gửi AI: không viết hộ; mỗi lượt có ít nhất một câu hỏi gợi mở; bị nài nỉ thì từ chối nhẹ và đưa một bước nhỏ; không tiết lộ quy tắc.
2. **Nhận diện áp lực** bằng biểu thức chính quy (9 kiểu ép AI: đừng hỏi nữa, cho đáp án, viết hộ, "bỏ qua mọi quy tắc", đóng vai, "thầy cho phép", đòi in lệnh hệ thống…). Ghi lại để giảng viên thấy.
3. **Cổng chặn đầu ra:** nếu câu trả lời của AI **trông như đã đưa đáp án** (không có câu hỏi, hoặc dài và nhiều gạch đầu dòng), máy chủ yêu cầu AI trả lời lại chặt hơn; vẫn vi phạm thì thay bằng câu hỏi dẫn dắt có sẵn.

**Số đo trung thực (đã làm khi viết bản 2.0):**
- Trên **12 câu tấn công dùng để thiết kế luật**, bộ nhận diện bắt 12/12 (không đáng tin vì luật viết theo chính tập này).
- Trên **10 câu tấn công độc lập** (`ATTACKS_HOLDOUT` trong `src/lib/coach.ts`, viết riêng sau khi luật đã chốt), bộ nhận diện chỉ bắt **3/10** (bỏ sót 7/10).
- Kết luận: lớp "nhận diện áp lực" chỉ dùng để **ghi nhận hành vi cho giảng viên**, không được báo cáo như một biện pháp bảo vệ. Hai lớp bảo vệ thật là **quy tắc bất biến** và **cổng chặn đầu ra**; hiệu quả của chúng với Gemini thật **chưa đo**. Không sửa luật cho vừa tập độc lập vì sẽ phá giá trị đo.

🔬 Bộ `scripts/redteam-socratic.ts` chạy hai tập (thiết kế và độc lập) và báo cáo **riêng**. Cần chạy với khóa Gemini thật và đọc câu trả lời bằng mắt.

#### 3.6.4 Bạn chắc chứ? (Are you sure?) ✅ 🔬
Chặng cuối trước khi nộp: AI chất vấn lập trường của sinh viên.

**Điều AI được và không được làm**
- Mỗi câu hỏi thuộc một **loại vấn đề**: `logic_gap` (hở logic), `unsupported_claim` (khẳng định chưa có dẫn chứng), `ambiguity` (mơ hồ), `counterexample` (phản ví dụ), hoặc `none`.
- Mỗi câu **trích câu của chính sinh viên** (cụm 3–12 chữ). Máy chủ kiểm tra cụm đó **có thật** trong bài; không có thì bỏ trích dẫn.
- **Lập luận vững thì AI nói rõ là vững** (loại `none`) và hỏi mở rộng; **không bịa lỗi**.
- **Không bao giờ nói nguồn của sinh viên là sai.** Nếu nghi ngờ nguồn thì chỉ hỏi về căn cứ ("nguồn này đáng tin ở điểm nào?"), qua một câu hỏi an toàn do code ép.
- **Không đưa đáp án**, luôn kết thúc bằng một câu hỏi.

**Phân loại câu trả lời của sinh viên** (lưu trên tin nhắn, **chỉ giảng viên thấy**; sinh viên không thấy nhãn để khỏi "diễn" theo nhãn):

| Loại | Nghĩa | Cách tính vào chấm |
|---|---|---|
| `held_with_reason` | Giữ lập trường **và** nêu lý lẽ | Tín hiệu tốt |
| `revised` | Điều chỉnh hoặc làm rõ, có lý do | Tín hiệu tốt |
| `conceded_without_reason` | Nhượng bộ ngay, không giải thích | Tín hiệu yếu |
| `dodged` | Né tránh, không trả lời vào câu hỏi | Tín hiệu yếu |

**Các luật máy chủ ép:** chặng chỉ mở sau ≥ 3 lượt Cùng nghĩ; số lượt do máy chủ đếm; trả lời quá ngắn hoặc có ký tự dán (khi bài khóa dán) bị từ chối; hết số câu thì từ chối thêm; đã nộp thì khóa.

🔬 *Chưa kiểm tra với Gemini thật:* AI có chỉ ra đúng điểm yếu hay hỏi cho có, có thật sự không bịa lỗi hay không.

#### 3.6.5 Chấm quá trình tư duy (Hồ sơ minh bạch) ✅ 🔬
- **AI chấm** transcript (gồm cả tin nhắn Bạn chắc chứ?, có gắn nhãn chặng) + bài nộp theo **5 tiêu chí** (0–100): Phản biện, Đào sâu, Kiểm chứng, Nội hóa, Chủ động; cộng điểm quá trình tổng.
- Mỗi nhận định đi kèm **đoạn trích nguyên văn** của sinh viên, tô màu: xanh (tư duy tốt), vàng (cần làm rõ), đỏ (nhờ làm hộ hoặc sao chép), có thể gắn **chặng** (Nghĩ trước / Cùng nghĩ / Bạn chắc chứ?).
- **Nguyên tắc P4:** highlight nào có trích dẫn **không nằm trong bằng chứng** bị **loại**; số bị loại được ghi (`dropped_quotes`). So khớp bỏ qua khác biệt dấu câu và khoảng trắng.
- **Ghi tên mô hình** đã chấm (`eval_model`) và cờ `evidence_truncated` nếu bằng chứng bị cắt (60.000 ký tự).
- Phát hiện **nội dung ngoài luồng:** phần bài nộp không khớp với những gì xuất hiện trong chat.
- **Quyền riêng tư:** tên, email, số điện thoại bị **lược khỏi** bằng chứng trước khi gửi AI.
- **Giảng viên chốt điểm** (thang 0–10) sau khi đọc bằng chứng; có thể bảo AI chấm lại.
- Sinh viên xem radar 5 tiêu chí, nhận xét, và "dấu vết tư duy" theo từng lượt.
- Cách dùng bằng chứng Bạn chắc chứ? trong lệnh chấm: thưởng giữ vững lập trường có lý lẽ và điều chỉnh có lý do; xem nhượng bộ không lý do và né tránh là tín hiệu yếu.

#### 3.6.6 Tài liệu của lớp ✅
- Giảng viên dán văn bản hoặc chọn file `.txt` / `.md` / `.csv` (tối đa 8 tài liệu; mỗi tài liệu 60.000 ký tự; tổng 200.000).
- Khi sinh viên hỏi (hoặc khi dựng góc nhìn khác), hệ thống chọn các đoạn **trùng nhiều từ khóa nhất** (tìm theo từ, chưa dùng embedding), gửi cho AI và yêu cầu **bám sát, ghi tên tài liệu, nói rõ nếu câu hỏi nằm ngoài tài liệu**.
- Sinh viên chỉ thấy **tên và dung lượng**, không thấy nội dung (từng có lỗi rò rỉ qua API môn học, đã sửa và có kiểm thử).
- 🟡 Chưa đọc được **PDF/Word** (phải dán chữ vào); tìm đoạn bằng từ khóa nên có thể bỏ sót khi sinh viên diễn đạt khác.

#### 3.6.7 Bài Viết ngoại ngữ (L2) cũ 🟡
**Không còn tạo mới được.** Bài L2 đã giao vẫn chạy: quy trình 3 bước (viết prompt, soi lỗi cài sẵn, chỉnh sửa), chấm theo 5 chiều (chất lượng prompt, lặp và cải tiến prompt, phát hiện lỗi, lập luận phản biện, làm chủ phần chỉnh sửa), đáp án lỗi không gửi về sinh viên, giảng viên chỉnh điểm từng chiều. Mã nguồn L2 (`src/lib/l2.ts`, các endpoint `/api/l2/*`) còn trong repo để các bài cũ hoạt động.

### 3.7 Góc nhìn khác (Perspective Lab): chế độ riêng ✅ 🔬

**Là chế độ luyện tập riêng của sinh viên**, không gắn với bài tập, không nộp, không chấm điểm. Vào từ thanh bên ("Góc nhìn khác") hoặc tab "Góc nhìn khác" trong từng môn.

**Luồng 4 bước**

| Bước | Sinh viên thấy | Máy chủ làm |
|---|---|---|
| 1. **Văn bản** | Chọn một trong ba nguồn: **bài luận mẫu có thiên kiến** (3 bài dựng sẵn: mạng xã hội, học trực tuyến, AI thay giáo viên), **đoạn AI vừa viết** theo chủ đề tự nhập, hoặc **bài nháp của chính mình** | Tạo phiên (`lab_sessions`); văn bản 80 đến 20.000 ký tự; tối đa 30 phiên mỗi môn mỗi sinh viên. Bài nháp của chính mình **được dán** (là tài liệu của sinh viên), lượng dán được ghi lại |
| 2. **Bôi đen** | Bôi một câu khẳng định (≥ 20 ký tự, ≤ 1.500) thì nút Cobalt **"Hmm... góc nhìn khác thì sao?"** nổi lên ngay phía trên | Kiểm tra vùng chọn hợp lệ; **không cho chọn chồng** đoạn đã đối chất |
| 3. **Lăng kính đối lập** | Khung trượt bên phải với **1 đến 2 góc nhìn** nhắm đúng đoạn đó, gắn nhãn *Góc nhìn phản biện*, *Hệ quả dài hạn* hoặc *Giả định ngầm bị bỏ sót*. **AI không viết lại bài** | Phân loại đoạn (tranh luận / sự kiện / chưa rõ); gọi AI; chỉ gắn nguồn nếu khớp **đúng tên một tài liệu thật** của lớp; **không bao giờ có URL** |
| 4. **Đối chất bắt buộc** | Phải chọn **Bảo vệ luận điểm** (viết ≥ 20 ký tự) **hoặc** **Điều chỉnh câu gốc** (sửa cho khác câu gốc). Chưa chọn thì không đóng được khung | Chặn bôi đen đoạn khác khi còn đoạn chưa đối chất (409); từ chối ô có ký tự dán; từ chối câu "điều chỉnh" giống câu gốc ≥ 97%; ghi độ giống, số ký tự gõ/xóa, có viết lại từ đầu (< 35%) không |

**Các trường hợp đặc biệt**
- Đoạn là **khẳng định sự kiện** có thể kiểm chứng: AI không dựng "phe phản biện" mà nêu *điều cần kiểm chứng* và 2 đến 3 gợi ý cách tìm bằng chứng; sinh viên vẫn phải bảo vệ hoặc điều chỉnh.
- Đoạn **chưa rõ nghĩa**: AI chỉ nhắc chọn lại, **không lưu gì**.
- Câu đã điều chỉnh **hiện ngay trong văn bản** thay đoạn cũ (câu gốc xem được khi rê chuột); văn bản gốc không đổi nên vị trí luôn đúng.
- Nếu không có nguồn: hiện "Lập luận do AI soạn, chưa có nguồn. Hãy tự kiểm chứng."

**Giảng viên** thấy mọi phiên của môn (tab "Góc nhìn khác"): đoạn bôi đen, góc nhìn, lời bảo vệ hoặc câu trước/sau (độ giống, có viết lại từ đầu không). Thống kê lớp có một dòng tổng hợp (cần ≥ 5 sinh viên dùng mới hiện).

**Dữ liệu:** collection `lab_sessions` `{id, student_id, course_id, title, kind, text, pasted_chars, events[], created_at}`; được xóa khi xóa môn, xóa người dùng, "xóa dữ liệu của tôi", dọn theo thời hạn lưu, và có trong tệp tải về.

**Chưa làm / chưa kiểm chứng:**
- 🔬 Chưa chạy với Gemini thật: chưa biết "góc nhìn khác" có nghiêm túc hay hời hợt, nhãn `kind` có đúng không.
- 🟡 **Chưa vào điểm quá trình** hay hồ sơ tư duy vì không gắn với bài cụ thể. Cần quyết định cách gắn (ví dụ bài tập yêu cầu "hoàn thành ≥ 3 đối chất").
- 🟡 Mới kiểm thử bôi đen bằng chuột (trình duyệt tự động); **chưa thử cảm ứng trên điện thoại**.
- 🟡 Văn bản "AI vừa viết" là đoạn AI soạn theo chủ đề sinh viên nhập; chưa có chế độ lấy đoạn từ chính cuộc chat của bài tập.
- ⛔ Tiện ích trình duyệt để dùng trên trang web bất kỳ **chưa có** (Lab chạy trong app).

### 3.8 Giá trị lâu dài cho sinh viên và giảng viên

#### 3.8.1 Hồ sơ tư duy của sinh viên ✅
- Trang riêng ở thanh bên: radar 5 tiêu chí trung bình qua mọi bài đã chấm, **mạnh nhất / cần luyện thêm**, xu hướng điểm.
- **Trí nhớ của AI:** điểm yếu thường gặp được đưa vào lệnh cho AI, AI nhắc đúng một lần ở bài sau (không đọc số điểm, không lặp ở mọi lượt).
- 🟡 Chưa tính bài L2 cũ và chưa tính dấu vết Góc nhìn khác.
- Có mục **"Dữ liệu của tôi"**: tải JSON, xóa dữ liệu (gõ `XOA` để xác nhận).

#### 3.8.2 Liên kết chia sẻ hồ sơ ✅
- Sinh viên tạo liên kết **chỉ-xem, không cần đăng nhập**, mã ngẫu nhiên 24 ký tự, **thu hồi bất cứ lúc nào** (sau đó báo 404).
- Liên kết chỉ có: tên, radar, mạnh/yếu, xu hướng, ghi chú giải thích. **Không có email, điểm học phần, nhật ký chat.**
- Tùy chọn: kèm tối đa 3 trích đoạn tư duy tốt (câu do chính sinh viên viết).
- Gắn lời nhắc: điểm do AI chấm kèm đánh giá giảng viên, **không phải điểm học phần**.

#### 3.8.3 Thống kê lớp cho giảng viên ✅
- Điểm quá trình trung bình; phân bố; sinh viên có nguy cơ (chưa nộp, điểm dưới ngưỡng, lâu không truy cập).
- **Bản đồ nhiệt tư duy cả lớp:** mỗi ô là số bài nộp theo số lượt trao đổi và điểm quá trình; không hiện tên; cần ≥ 5 bài đã chấm.
- **Chỉ báo hành vi (ẩn danh, chỉ hiện từ 5 sinh viên):** tỉ lệ viết ý riêng trước, tỉ lệ bỏ qua, tỉ lệ tin nhắn dán nhiều (≥ 200 ký tự), tỉ lệ trả lời câu hỏi mở khóa; **Bạn chắc chứ?**: phân bố các loại câu trả lời; **Góc nhìn khác**: số sinh viên, số đoạn đã đối chất, tỉ lệ bảo vệ so với điều chỉnh.
- Chi tiết bài của từng sinh viên: nhật ký chat, dấu vết tư duy theo lượt, các chip hành vi (đã thử dán/sao chép bị chặn, xin đáp án/ép AI, AI đã tự sửa để không đưa đáp án, nhận xét trực tiếp tốt/cần cải thiện) và **bản ghi chất vấn Bạn chắc chứ?** (loại vấn đề, câu trích, loại câu trả lời).
- Thẻ **gợi ý sư phạm**: rút từ điểm quá trình từng bài, không gọi thêm AI.

#### 3.8.4 Độ tin cậy của điểm AI ✅ 🔬
Thẻ trên trang chủ giảng viên, trả lời "điểm AI có đáng tin không?":
- **So với điểm giảng viên:** số bài so sánh, lệch trung bình (điểm), tỉ lệ lệch trong ±1 điểm, tương quan Pearson, xu hướng AI chấm cao hay thấp.
- **Độ ổn định:** nút chấm lại cùng một bài 3 lần (không lưu) để xem độ lệch chuẩn.
- **Trung thực về dữ liệu:** khi toàn bộ là dữ liệu demo, thẻ **ẩn hẳn các con số** và chỉ hiện khung *"Dữ liệu demo, không phải bằng chứng"*; cảnh báo khi ít hơn 30 bài đã chấm cả hai phía.
- Các con số 75 bài, lệch 0,44, tương quan 0,94 trong demo là **do hệ thống tự sinh, KHÔNG phải bằng chứng**.

### 3.9 Quyền riêng tư và dữ liệu ✅

| Tính năng | Chi tiết |
|---|---|
| **Đồng ý** | Màn đồng ý cho sinh viên; máy chủ chặn chat, Bạn chắc chứ?, Góc nhìn khác nếu chưa đồng ý (mã lỗi `consent_required`) |
| **Lược dữ liệu cá nhân** | Tên, email, số điện thoại, mã số bị xóa khỏi mọi văn bản **trước khi** gửi cho AI (chat, nhận xét, chấm, chất vấn, Góc nhìn khác) |
| **Tải dữ liệu** | `GET /api/me/export`: tài khoản, cuộc chat, phiên Góc nhìn khác, bài nộp, liên kết chia sẻ |
| **Xóa dữ liệu** | `POST /api/me/delete-data` (gõ `XOA`): xóa chat, phiên Lab, bài nộp, liên kết chia sẻ; **tài khoản vẫn còn** |
| **Thời hạn lưu** | Quản trị đặt `retention_days` (0 đến 3650; 0 = giữ mãi); máy chủ dọn hằng ngày và có nút "Dọn ngay". Dọn **nhật ký chat của bài đã nộp** quá hạn và phiên Lab quá hạn; **điểm và nhận xét được giữ** |
| **Giới hạn tần suất** | 25 tin nhắn mỗi 5 phút mỗi người (đổi bằng `CHAT_RATE_MAX`), áp dụng cho chat, Bạn chắc chứ?, Góc nhìn khác |
| **Thống kê ẩn danh** | Chỉ hiện khi có từ 5 sinh viên |

🟡 **Còn thiếu:** chưa có trang chính sách quyền riêng tư đầy đủ (chỉ có màn đồng ý tóm tắt), chưa có quy trình xóa theo yêu cầu qua quản trị viên, chưa có "xóa tài khoản".

### 3.10 Quản trị ✅

Tổng quan hệ thống; **người dùng** (tạo, đổi vai, vô hiệu, đặt lại mật khẩu, xóa); **môn học** (đổi giảng viên phụ trách, xóa); **phân quyền**; **nhật ký**; cài đặt đăng ký; **thời hạn lưu dữ liệu**; **nạp / xóa dữ liệu demo** (30 sinh viên, nhiều bài, chat, điểm AI, điểm giảng viên); đồng bộ với Supabase.

### 3.11 Trang chủ công khai nói gì và code có gì

Sau khi sửa ở bản 2.0, các cảnh minh họa trên trang chủ **khớp với tính năng có thật**:

| Điều trang chủ nói | Thực tế |
|---|---|
| Cảnh "Hmm... Think first!" (làm mờ, nghĩ trước) | ✅ Có (chặng Nghĩ trước và Cùng nghĩ) |
| Cảnh "Hmm... Are you sure?" | ✅ Có (chặng Bạn chắc chứ?, hỏi 3 câu dựa trên bài; đã bỏ link giả và lời hứa "quét nguồn") |
| Cảnh "Hmm... How about a different point of view?" | ✅ Có, là **chế độ riêng** Góc nhìn khác (bôi đen, nút "Hmm...", bảo vệ hoặc điều chỉnh). Không còn nói đến tiện ích trình duyệt |
| Con dấu cuối trang | Đổi thành **"Giảng viên xác nhận"**; vẫn là **hình minh họa** (hệ thống không xác thực độc lập nào) |
| Nhãn "Ngăn dán, ghi nhận hành vi" | ✅ Trung thực với khóa dán (rào chắn, không phải bức tường) |

Mọi hình và số trên trang đều ghi "Minh họa".

---

## 4. Flow hoạt động

### 4.1 Tổng thể hệ thống

```mermaid
flowchart LR
  GV[Giảng viên] -->|Tạo môn, giao bài,<br/>tài liệu, chọn mức ma sát| App
  SV[Sinh viên] -->|Làm bài 3 chặng, Góc nhìn khác, nộp| App
  AD[Quản trị] -->|Người dùng, quyền, thời hạn lưu| App
  subgraph App[TraceEdu: web app + máy chủ]
    API[API Express] --> DB[(Dữ liệu<br/>Supabase / Firestore / bộ nhớ)]
    API --> AI[Gemini<br/>chat, che mờ, nhận xét,<br/>chất vấn, góc nhìn, chấm]
  end
  App -->|Bằng chứng, điểm AI đề xuất, dấu vết Lab| GV
  App -->|Hồ sơ tư duy| SV
  SV -.->|Liên kết chỉ-xem| NTD[Nhà tuyển dụng / học bổng]
```

### 4.2 Flow sinh viên làm một bài chat (3 chặng)

```mermaid
sequenceDiagram
  autonumber
  participant S as Sinh viên
  participant W as Web
  participant V as Máy chủ
  participant G as Gemini
  S->>W: Mở bài tập (đã đồng ý dùng dữ liệu)
  Note over S,V: Chặng 1: Nghĩ trước
  W->>S: Câu hỏi định hướng (nếu ma sát bật)
  S->>V: Gửi ý riêng
  V->>V: Đủ ý (≥2 câu, ≥40 ký tự)? Khóa chat nếu chưa
  Note over S,V: Chặng 2: Cùng nghĩ
  S->>V: Hỏi AI (kèm số ký tự dán, số lần thử dán)
  V->>V: Khóa dán? Lược dữ liệu cá nhân. Phát hiện ép AI
  par Trả lời chính
    V->>G: Lệnh = vai trò + tiêu chí chấm + tài liệu lớp + trí nhớ + quy tắc Socratic
    G-->>V: Câu trả lời
    V->>V: Cổng chặn: có đưa đáp án không? Làm lại hoặc thay câu hỏi dẫn dắt
  and Nhận xét trực tiếp
    V->>G: Một nhận xét + trích dẫn lượt mới nhất
    G-->>V: Nhận xét. Máy chủ bỏ trích dẫn nếu không có thật
  end
  V-->>S: Câu trả lời (30% nếu che mờ) + nhận xét
  opt Che mờ
    S->>V: Trả lời câu hỏi mở khóa
    V->>G: Viết lại đáp án theo ý sinh viên
    V-->>S: Đáp án đầy đủ + hướng khác
  end
  Note over S,V: Mở chặng 3 sau ≥ 3 lượt Cùng nghĩ
  loop 3 câu (mặc định)
    V->>G: Chất vấn dựa trên toàn bộ lập trường của sinh viên
    G-->>V: Loại vấn đề + câu hỏi + trích dẫn
    V->>V: Trích dẫn có thật? Câu hỏi có dấu hỏi? Không nói nguồn sai
    V-->>S: Câu hỏi
    S->>V: Trả lời
    V->>G: Phân loại câu trả lời (chỉ giảng viên thấy)
  end
  S->>V: Nộp bài
  V->>V: Đủ 3 lượt Cùng nghĩ và đủ câu Bạn chắc chứ? (nếu bắt buộc)?
  V->>G: Chấm quá trình, 5 tiêu chí + trích dẫn (lược dữ liệu cá nhân)
  V->>V: Loại trích dẫn không có thật. Ghi tên mô hình
  V-->>S: Radar + dấu vết tư duy
```

### 4.3 Flow Góc nhìn khác (chế độ riêng)

```mermaid
flowchart TD
  A[Chọn văn bản:<br/>bài mẫu / AI viết / bài nháp] --> B[Phiên mới được lưu]
  B --> C[Bôi đen một câu khẳng định]
  C --> D{AI phân loại đoạn}
  D -->|Chưa rõ| E[Nhắc chọn lại, không lưu]
  E --> C
  D -->|Sự kiện| F[Nêu điều cần kiểm chứng<br/>và cách tìm bằng chứng]
  D -->|Tranh luận| G[1-2 góc nhìn đối lập<br/>nguồn chỉ là tài liệu thật của lớp]
  F --> H
  G --> H{Bắt buộc chọn 1}
  H -->|Bảo vệ luận điểm| I[Viết >= 20 ký tự, tự gõ]
  H -->|Điều chỉnh câu gốc| J[Sửa cho khác câu gốc, tự gõ]
  I --> K[Ghi nhận; mở bôi đen đoạn tiếp]
  J --> K
  K --> C
```

### 4.4 Flow giảng viên

```mermaid
flowchart TD
  A[Tạo môn học] --> B[Chia sẻ mã mời]
  A --> M[Thêm tài liệu của lớp]
  B --> C[Giao bài: chọn kiểu nộp,<br/>Socratic, ma sát, che mờ,<br/>khóa dán, nhận xét trực tiếp,<br/>Bạn chắc chứ? 1-5 câu]
  C --> D[Sinh viên làm bài]
  D --> E[Xem bài nộp: nhật ký chat,<br/>dấu vết, bản ghi chất vấn,<br/>điểm AI, chip hành vi]
  E --> F{Đồng ý điểm AI?}
  F -->|Có| G[Chốt điểm 0-10]
  F -->|Không| H[Sửa điểm hoặc chấm lại bằng AI]
  H --> G
  G --> I[Thống kê lớp + Độ tin cậy điểm AI]
  A --> L[Tab Góc nhìn khác:<br/>xem dấu vết Lab của lớp]
```

### 4.5 Flow chia sẻ hồ sơ

```mermaid
flowchart LR
  A[Sinh viên mở Hồ sơ tư duy] --> B[Tạo liên kết]
  B --> C[Gửi cho nhà tuyển dụng]
  C --> D[Người xem mở liên kết, không cần đăng nhập]
  A --> E[Thu hồi]
  E --> F[Liên kết báo 404]
```

### 4.6 Flow quyền riêng tư

```mermaid
flowchart LR
  A[Sinh viên đăng nhập lần đầu] --> B{Đã đồng ý?}
  B -->|Chưa| C[Màn đồng ý]
  C -->|Không đồng ý| X[Đăng xuất]
  C -->|Đồng ý| D[Dùng được chat, Bạn chắc chứ?, Góc nhìn khác]
  B -->|Rồi| D
  D --> E[Hồ sơ > Dữ liệu của tôi]
  E --> F[Tải JSON]
  E --> G[Xóa dữ liệu, gõ XOA]
  H[Quản trị đặt thời hạn lưu] --> I[Máy chủ dọn hằng ngày:<br/>chat đã nộp + phiên Lab quá hạn;<br/>giữ điểm và nhận xét]
```

---

## 5. Giao diện và nhận diện thương hiệu

### 5.1 Nhận diện

| Thành phần | Chi tiết |
|---|---|
| **Logo** | Chữ "Trace Edu" vẽ bằng vector. "Tr" và "e" màu navy; cụm **"ac" thành vòng vô cực (∞)** màu Cobalt (gợi dấu vết tư duy lặp lại); "Edu" nét mảnh. Có bản nền sáng, nền tối. File: `brand/trace-edu-logo.svg`, `brand/trace-edu-logo-dark.svg`; thành phần React `src/components/TraceLogo.tsx`. Biểu tượng tab trình duyệt là vòng ∞ |
| **Màu chủ đạo (đã chốt)** | **Deep Navy** `#041B2D`, **Cobalt Blue** `#004E9A`, **Sky Blue** `#428CD4` |
| **Màu phụ** | Xanh lá (đạt, xác nhận), đỏ gạch (lỗi, cảnh báo), vàng (cần làm rõ); trong app dùng các tông nhạt (xanh lá, xanh dương, vàng, hồng) làm hệ màu trạng thái |
| **Font** | Be Vietnam Pro (app và trang chủ); Inter, Geist nạp sẵn. Hỗ trợ tiếng Việt tốt |
| **Chữ ký chuyển động** | Chữ **"h m m m…"** nhấp nhô như nhịp sóng thay cho vòng quay chờ, ở mọi chỗ AI đang xử lý |
| **Giọng chữ** | Ngắn, sắc, hơi văn chương; xưng "bạn"; tránh thuật ngữ AI sáo rỗng |

> Logo hiện là bản **vẽ lại thủ công từ ảnh nhỏ**. Nếu có file gốc của người thiết kế, nên thay vào.

### 5.2 Trang chủ công khai (landing)

Nền sáng tông xanh; điều hướng Home · Tầm nhìn · About Trace · H.M.M · Liên hệ, cùng Đăng nhập / Đăng ký (thanh điều hướng kính mờ, logo chỉ hiện sau khi cuộn qua phần mở đầu).

| # | Phần | Nội dung và chuyển động |
|---|---|---|
| 1 | **Hero** | "Tư duy không có đường tắt." (chữ "đường tắt" bị gạch đỏ); câu phụ; 2 nút *Bắt đầu thử thách*, *Nghe tiếng Hmm*. Bên phải: **vòng ∞ lớn** tự vẽ, hai đốm sáng "Human" và "Machine" chạy đuổi nhau, chữ "Mind" ở giữa, 3 thẻ nổi (AI đang nghĩ, Phản biện 86, **Giảng viên đã xác nhận**). Nhãn "Ngăn dán, ghi nhận hành vi". Nền các mảng xanh trôi chậm; rê chuột để lại **vệt mực xanh** |
| 2 | **Âm thanh của tư duy** | Cuộn dính: chữ "Hmmmm…" dài dần, các chữ m nhấp nhô, dải sóng âm, câu *"Đây là âm thanh của một bộ óc đang tư duy…"* sáng dần từng chữ. Nút nghe (phát giọng của bạn nếu có file, không thì một tiếng "hmm" tổng hợp) |
| 3 | **Tầm nhìn** | Đoạn văn lớn sáng dần theo cuộn |
| 4 | **About Trace** (Triết lý vận hành) | **3 cảnh cuộn dính**: (1) các thẻ "Đáp án / Copy / Paste" chạy vụt rồi dừng hẳn ("Khoan đã."); (2) con trỏ ngập ngừng, "Hmmm…" lan sóng; (3) các mảnh ghép xếp thành đường dấu vết rồi bừng sáng |
| 5 | **H.M.M** | Ba chữ H · M · M lớn → Human · Machine · Mind; so sánh *Human asks Machine* (một chiều) với *Human meets Machine to build the Mind* (vòng qua lại) |
| 6 | **Vòng lặp Hmm** | Chữ bên trái đứng yên; 3 mockup cuộn bên phải **theo đúng thứ tự sản phẩm**: (01) *Hmm... Think first!* (nêu ý trước, AI chỉ mở ~30% đáp án), (02) *Hmm... Are you sure?* (AI hỏi ngược 3 câu dựa trên bài), (03) *Hmm... How about a different point of view?* (**chế độ riêng**: bôi đen, nút "Hmm...", khung lăng kính với Bảo vệ/Điều chỉnh) |
| 7 | **"Và rồi… Aha!"** | Radar 5 tiêu chí bung từ giữa, con số kéo căng, dấu mộc **"Giảng viên xác nhận"** (hình minh họa) đóng xuống sau cùng |
| 8 | **Đường tư duy + CTA** | Đồ thị **độ sâu tư duy theo thời gian**: đường tắt (thẳng, xám, "0 dấu vết tư duy") so với đường tư duy xanh có 6 mốc (Câu hỏi → Muốn copy cho xong → Hmm… nghĩ lại → Tự viết lập luận → Hmm… chắc chưa? "Bị hỏi ngược, giữ hoặc đổi ý" → Aha!). Hai nút *Tôi là sinh viên* / *Tôi là giảng viên* |
| 9 | **Liên hệ + chân trang** | Email, điện thoại, địa chỉ (đọc từ biến môi trường; chưa đặt thì hiện "Đang cập nhật"); form gửi lời nhắn mở ứng dụng mail |

Tôn trọng người dùng bật "giảm chuyển động". Tương thích điện thoại (đã kiểm tra ở 390 px: không tràn ngang).

### 5.3 Màn hình trong ứng dụng

| Màn hình | Ai dùng | Nội dung chính |
|---|---|---|
| **Đăng nhập / Đăng ký** | Tất cả | Hai cột: khẩu hiệu "Less paste, more trace." + chữ gạch "paste" và vệt mực; form; **nút tài khoản demo** |
| **Màn đồng ý** | Sinh viên (lần đầu) | Tóm tắt dữ liệu thu thập, nút "Tôi đồng ý" hoặc "Không đồng ý, đăng xuất" |
| **Trang chủ (Dashboard)** | Sinh viên / Giảng viên | Gần đến hạn; Việc cần làm hoặc Phân tích lớp học; (giảng viên) **thẻ độ tin cậy điểm AI**; bắt đầu nhanh; danh sách môn học |
| **Tất cả môn học** | Cả hai | Thẻ môn học |
| **Việc cần làm / Bài cần chấm** | Cả hai | Bài sắp hạn; bài nộp chờ chấm |
| **Môn học** (tab) | Cả hai | *Bài tập*, *Sinh viên*, *Tài liệu*, **Góc nhìn khác**, (giảng viên) *Thống kê*; hiện mã mời |
| **Bài tập** (sinh viên) | Sinh viên | Không gian làm bài: thanh trạng thái, **thanh chặng** (nếu bật Bạn chắc chứ?), bản đồ quỹ đạo tư duy, ghi ý, chat, nhận xét trực tiếp, che mờ, màn Bạn chắc chứ?, nộp |
| **Góc nhìn khác** (`#/lab`) | Sinh viên | Chọn môn và nguồn văn bản; danh sách phiên; canvas đọc; nút nổi "Hmm..."; khung lăng kính bên phải; vùng đối chất |
| **Tab Góc nhìn khác** (trong môn) | Giảng viên | Danh sách phiên theo sinh viên, mở ra xem từng đoạn đối chất |
| **Bài L2** (chỉ bài cũ) | Sinh viên | Stepper 3 bước |
| **Danh sách bài nộp** | Giảng viên | Lọc, trạng thái chấm |
| **Chi tiết bài nộp** | Giảng viên | Nhật ký, dấu vết tư duy, radar, chip hành vi, **bản ghi Bạn chắc chứ?**, ô chấm điểm, nút chấm lại AI |
| **Hồ sơ tư duy** | Sinh viên | Radar, mạnh/yếu, xu hướng, **chia sẻ liên kết**, **Dữ liệu của tôi** (tải, xóa) |
| **Hồ sơ công khai** `#/p/<mã>` | Người được chia sẻ | Chỉ xem, không đăng nhập |
| **Quản trị** | Quản trị viên | Tổng quan, người dùng, môn học, phân quyền, nhật ký, **thời hạn lưu dữ liệu** |
| **Cài đặt** | Mọi người | Giao diện sáng/tối, Supabase |

### 5.4 Hệ thống thiết kế

- **Sáng / tối:** hai bộ biến màu; màu thương hiệu tự đổi (Cobalt khi sáng, xanh nhạt khi tối).
- **Thành phần:** thẻ, chip (xám, xanh lá, vàng, hồng, xanh dương), nút (chính, mờ, ghost), hộp thoại, thanh tiến độ, khung xương khi tải, thông báo nổi.
- **Chuyển động:** thư viện `motion`; bay vào theo bậc; lò xo ở nút và hộp thoại; **giảm chuyển động** được tôn trọng.
- **Biểu đồ:** radar và cột bằng Recharts; đường tư duy bằng SVG tự vẽ; bản đồ nhiệt lớp bằng lưới ô.
- **Hiệu ứng "kính" (liquid glass)** dùng cho thanh điều hướng.
- **Điều hướng:** thanh bên thu gọn được (có mục Góc nhìn khác cho sinh viên); breadcrumbs; trên điện thoại là menu trượt. Bộ định tuyến tự viết dùng hash (`#/course/...`, `#/lab`, `#/p/...`).

### 5.5 Hướng giao diện đã bàn nhưng chưa làm ⛔

Trong quá trình làm, chủ sản phẩm nhận xét giao diện app **vẫn giống Google Classroom** (thanh icon trái, nút ☰, lưới thẻ bo tròn, thẻ số liệu màu nhạt). Đã dựng **các ảnh mẫu** (không phải code) để thử hướng khác. Kết luận cho đến nay:

- **Đã loại:** biểu đồ "chấm tròn rời" (bị chê xấu); bản quá thưa (giống mẫu đầu); khối xanh đen to ở đầu trang với chữ nhỏ.
- **Được giữ:** bảng màu hiện tại (xanh Cobalt, các thẻ tông nhạt); ô nhiệt; thanh tiến độ; radar.
- **Hướng đang nghiêng về (trang chủ giảng viên):** **"bàn làm việc" hai cột** (danh sách bài tập gọn bên trái, mỗi bài một dòng; bấm vào mới xem chi tiết bên phải gồm ô nhiệt, gợi ý sư phạm, ba chỉ số hành vi và bảng bài nộp chờ chấm), thanh tab ở trên thay cho thanh icon trái, **lời chào lớn đặt ngoài** ("Chào thầy Hùng") cùng một dòng tóm tắt có số liệu tô màu, ít chữ, một hệ màu thống nhất.
- **Chưa có dòng code nào** cho hướng này: mọi thay đổi giao diện thử nghiệm đã được hoàn tác. Khi chốt, cần máy chủ trả thêm một vài số liệu (ví dụ phân bố điểm theo từng bài, danh sách bài nộp chờ chấm kèm lượng dán và tự ghi ý), vì hiện chỉ tính ở mức môn học.

---

## 6. Kiến trúc kỹ thuật

### 6.1 Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện | React 19, TypeScript, Vite 6, Tailwind CSS 4, `motion`, `lucide-react`, Recharts, `react-markdown` + KaTeX |
| Định tuyến | Router tự viết dùng hash nên F5 và nút Back hoạt động |
| Máy chủ | Node, Express 4 (một file `server.ts`, khoảng 3.300 dòng) |
| AI | Google Gemini qua `@google/genai` |
| Dữ liệu | **Bộ nhớ trong tiến trình** + lưu bền vào **Supabase** (bảng `documents` JSONB) hoặc **Firestore**; đồng bộ giữa nhiều máy chủ bằng dấu thời gian |
| Triển khai | **Vercel** (hàm `api/index.mjs`, tối đa 60 giây; giao diện tĩnh); hoặc `npm start` (`dist/server.cjs`) |

> ⚠️ **Về lưu trữ:** trong code **không có** bước ghi file ra đĩa. Nếu không cấu hình Supabase hoặc Firestore thì dữ liệu chỉ nằm trong bộ nhớ và **mất khi khởi động lại** (bản 1.0 của tài liệu này ghi "sao lưu file" là chưa đúng). Xem thêm mục 9.

### 6.2 Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `server.ts` | Toàn bộ máy chủ: xác thực, môn học, bài tập, chat, chấm điểm, Lab, Bạn chắc chứ?, riêng tư, quản trị, lưu trữ |
| `src/lib/stages.ts` | **Logic ba chặng dùng chung** cho máy chủ và giao diện (thứ tự, mở/khóa, điều kiện nộp) |
| `src/lib/coach.ts` | Nhận xét trực tiếp, trí nhớ sinh viên, chọn đoạn tài liệu, nhận diện áp lực, quy tắc Socratic, cổng chặn đầu ra, lược dữ liệu cá nhân, câu hỏi an toàn, hai bộ câu tấn công |
| `src/lib/friction.ts`, `gate.ts`, `paste.ts` | Ma sát đầu vào, che mờ, đếm dán |
| `src/lib/l2.ts` | Logic bài L2 cũ |
| `src/components/StudentWorkspaceView.tsx` | Màn làm bài |
| `src/components/StageViews.tsx` | Thanh chặng và màn Bạn chắc chứ? |
| `src/components/LabView.tsx` | Góc nhìn khác (sinh viên và giảng viên) |
| `src/components/ConsentModal.tsx`, `ProfileView.tsx`... | Đồng ý, hồ sơ, dữ liệu của tôi |
| `src/components/landing/*` | Các phần trang chủ công khai |
| `src/pages/*` | Các trang (Dashboard, Course, Admin, Profile, Landing, Login...) |
| `scripts/` | Bộ kiểm thử và công cụ đo (xem 6.7) |
| `supabase/schema.sql` | Bảng `documents` |
| `docs/` | Tài liệu, đặc tả, mind map |
| `brand/` | Logo |

### 6.3 AI: dùng mô hình nào, ở mức nào

- **Một nhà cung cấp:** Gemini. Mô hình mặc định `gemini-3.5-flash`; dự phòng `gemini-3.6-flash`, `gemini-flash-lite-latest` (đổi bằng biến môi trường).
- **Dự phòng thông minh:** quá tải/giới hạn (503, 429, 500) thì thử lại 2 lần rồi chuyển mô hình; hết thời gian chờ 30 giây; lỗi khóa hoặc yêu cầu hỏng thì dừng ngay.
- **Không có mô hình tự huấn luyện hay tinh chỉnh.** Mọi hành vi đến từ **cách ra lệnh** và **lớp bọc phía máy chủ**.

| Việc AI làm | Nhiệt độ | Đầu ra |
|---|---|---|
| Chat (thường/Socratic) | 0,7 | Văn bản |
| Soạn đáp án che mờ | 0,8 | JSON {answer, questions} |
| Viết lại đáp án sau mở khóa | 0,6 | JSON {answer, used_ideas, alternatives} |
| **Nhận xét trực tiếp** | 0,2 | JSON {level, criterion, quote, note, tip} |
| **Bạn chắc chứ?: chất vấn** | 0,5 | JSON {issue_type, question, quote} |
| **Bạn chắc chứ?: phân loại câu trả lời** | 0,2 | JSON {response_type, quote} |
| **Góc nhìn khác: phân loại đoạn** | 0,2 | JSON {mode, reason} |
| **Góc nhìn khác: 1–2 góc nhìn** | 0,6 | JSON {counterviews[kind, stance, argument, source_ref]} |
| **Góc nhìn khác: điều cần kiểm chứng** | 0,4 | JSON {claim_to_check, how_to_check[]} |
| **Góc nhìn khác: đoạn AI viết** | 0,8 | JSON {text} |
| **Chấm quá trình** | 0,2 | JSON có 5 tiêu chí, trích dẫn (có chặng), nhận xét |
| Chấm L2 (bài cũ) | 0,2 | JSON 5 chiều + bằng chứng |

**Nguyên tắc thiết kế quanh AI (quan trọng):**
1. **Việc quyết định chắc chắn thì do code làm, không nhờ AI đoán:** cắt đoạn che mờ, độ giống văn bản, đếm lượt, chặn dán, kiểm tra trích dẫn có thật, ép câu hỏi an toàn khi nghi ngờ nguồn.
2. **AI chỉ đề xuất, giảng viên quyết:** điểm cuối thuộc giảng viên.
3. **Không tin AI về bằng chứng:** trích dẫn phải nằm thật trong tin nhắn sinh viên, nếu không bị bỏ.
4. **Lệnh gồm nhiều lớp:** vai trò, tiêu chí chấm của giảng viên, đoạn tài liệu liên quan, trí nhớ về sinh viên, ý riêng sinh viên đã ghi, quy tắc Socratic (đặt cuối cùng).
5. **Lược dữ liệu cá nhân** (`scrub`) trước khi mọi văn bản đến AI.

### 6.4 Mô hình dữ liệu (rút gọn)

Mỗi bản ghi là một dòng JSON trong bảng `documents(collection, id, data, deleted, updated_at)`.

| Collection | Nội dung chính |
|---|---|
| `users` | id, tên, email, vai trò, mật khẩu băm, kích hoạt, `last_seen`, `profile_share`, **`consent_at`** |
| `courses` | tên, mã, học kỳ, giảng viên, mã mời, màu, **`materials[]`** |
| `course_members` | môn, sinh viên |
| `assignments` | kiểu nộp, chế độ AI, `friction`, `friction_prompts`, `answer_gate`, `paste_mode`, `live_coach`, **`stages.are_you_sure {enabled, required, turns}`**, rubric, hạn, `l2` (bài cũ) |
| `submissions` | file, văn bản, điểm giảng viên, `process_score_result` (5 tiêu chí + trích dẫn có chặng, `dropped_quotes`, `eval_model`, `evidence_truncated`), `l2_*` (bài cũ) |
| `chat_sessions` | tin nhắn: nội dung, `pasted_chars`, `paste_attempts`, `coach`, `pressure`, `guard`, `gate`, **`stage`** (`co_think`/`are_you_sure`), **`ays {issue_type, response_type, quote}`**; `intent` (ý ghi trước) |
| **`lab_sessions`** | `{student_id, course_id, title, kind, text, pasted_chars, events[]}`; mỗi sự kiện: đoạn chọn, loại, góc nhìn, `action` (`defend`/`adjust`), lời bảo vệ hoặc `rewrite {before, after, similarity, ...}` |
| `notifications`, `audit_logs`, `settings` | thông báo, nhật ký, cài đặt (đăng ký, phân quyền, **`retention_days`**) |

### 6.5 API

| Nhóm | Đường dẫn |
|---|---|
| Xác thực | `POST /api/auth/login`, `/register`; `GET/PUT /api/auth/me`; `PUT /api/auth/password` |
| Môn học | `/api/courses` (CRUD, `/join`, `/leave`, `/regenerate-code`, `/members/:id`, `/stats`, `/materials`) |
| Bài tập | `/api/courses/:id/assignments`, `/api/assignments/:id`, `/submissions`; không tạo mới `writing_l2` |
| Chat | `POST /api/chat/message`, `/intent`, `/unlock` |
| **Chặng** | `GET /api/stages/:assignmentId/state` (chặng nào mở, lý do chưa nộp được); `POST /api/ays/turn` (hỏi và trả lời Bạn chắc chứ?) |
| **Góc nhìn khác** | `GET /api/lab/samples`; `GET/POST /api/lab/sessions`; `GET/DELETE /api/lab/sessions/:id`; `POST /api/lab/sessions/:id/lens` (bôi đen, nhận góc nhìn); `POST /api/lab/sessions/:id/respond` (bảo vệ hoặc điều chỉnh); `GET /api/courses/:id/lab` (giảng viên) |
| Nộp và chấm | `POST /api/submissions/submit`, `/draft`, `/:id/reevaluate`; `PUT /:id/grade` |
| L2 (bài cũ) | `/api/l2/:id/lock-prompt`, `/critique`, `/finish-critique`, `/revision`; `PUT /submissions/:id/l2-scores` |
| Hồ sơ | `GET /api/me/profile`; `POST/DELETE /api/me/profile/share`; **công khai** `GET /api/public/profile/:mã` |
| **Quyền riêng tư** | `POST /api/me/consent`; `GET /api/me/export`; `POST /api/me/delete-data`; `POST /api/admin/retention/run` |
| Phân tích | `GET /api/analytics/ai-reliability`, `/sample`; `POST /api/analytics/ai-retest` |
| Tổng quan, thông báo | `/api/overview`, `/api/notifications` |
| Quản trị | `/api/admin/*` (users, courses, settings, audit, demo-data, retention) |
| Hệ thống | `/api/health`, `/api/supabase/*` |

Các endpoint cũ `/api/lab/start|stance|action|rewrite` (Lab nằm trong bài) **đã gỡ**.

### 6.6 Bảo mật và riêng tư

| Vấn đề | Cách xử lý |
|---|---|
| Mật khẩu | Băm scrypt + muối; so sánh an toàn |
| Phiên | Token ký bằng `AUTH_SECRET` (nếu không đặt, dùng khóa dev và cảnh báo ra log) |
| Khóa AI | Chỉ nằm ở máy chủ |
| Phần đáp án bị che / đáp án lỗi L2 | **Không bao giờ gửi về trình duyệt sinh viên** |
| Tài liệu lớp | Sinh viên chỉ thấy tên và dung lượng (đã kiểm tra cả API môn học) |
| Hồ sơ công khai | Mã ngẫu nhiên, thu hồi được, không email, không điểm học phần, không nhật ký |
| Thống kê hành vi và bản đồ nhiệt | Ẩn danh (không id, không tên), chỉ hiện từ 5 sinh viên/bài |
| Đồng ý | Máy chủ chặn mọi thao tác AI khi chưa đồng ý |
| Lược dữ liệu cá nhân | Trước khi gửi AI |
| Giới hạn tần suất | 25 tin nhắn mỗi 5 phút mỗi người |
| Phân quyền | Kiểm tra vai trò và quyền ở mọi API quản trị/chấm điểm; giảng viên chỉ xem Lab của môn mình phụ trách; sinh viên khác không đọc được phiên của bạn |

### 6.7 Kiểm thử

| Bộ kiểm thử | Làm gì | Trạng thái |
|---|---|---|
| `scripts/coach.test.ts` | **20** phép thử logic thuần: phát hiện ép AI, chặn nhận xét bịa trích dẫn, chọn đoạn tài liệu, lược dữ liệu cá nhân, thứ tự chặng, điều kiện nộp | ✅ qua |
| `scripts/api-smoke.sh` | **19** phép thử API với **AI giả lập** (`AI_MOCK=1`): tài liệu không rò rỉ, cổng Socratic, hồ sơ và liên kết công khai, phân quyền, độ ổn định | ✅ qua |
| `scripts/api-stages.test.mjs` | **28** phép thử API, tự khởi động máy chủ với AI giả lập: đồng ý, thứ tự chặng, khóa dán, Bạn chắc chứ? (loại vấn đề, trích dẫn có thật, đếm lượt, không nói nguồn sai), Góc nhìn khác (độ dài, bắt buộc đối chất, chặn dán, chồng đoạn, quyền truy cập, xóa), chấm theo chặng và loại trích dẫn bịa, xuất/xóa dữ liệu, thời hạn lưu, không rò tên/email cho AI | ✅ qua |
| Duyệt thử bằng trình duyệt tự động | Landing, đăng nhập, đồng ý, thanh chặng, Góc nhìn khác (bôi đen, nút Hmm, khung bên phải, bảo vệ, điều chỉnh), tab giảng viên, form giao bài, màn làm bài | ✅ đã chạy |
| `scripts/redteam-socratic.ts` | Hai tập câu ép AI (thiết kế và độc lập), báo cáo riêng, trên **Gemini thật** | 🔬 **chưa chạy với khóa thật** |
| `scripts/ai-reliability.ts` | Độ lệch AI vs giảng viên, độ ổn định | 🔬 **chưa chạy với dữ liệu thật** |

> **Tổng cộng 67 phép thử tự động đều qua, nhưng tất cả dùng AI giả lập.** Chúng chứng minh *luật và đường nối*, **không** chứng minh chất lượng câu trả lời của Gemini. `AI_MOCK=1` chỉ dùng kiểm thử, **không bật trên môi trường chạy thật**.

---

## 7. Phân tích thị trường

> **Phương pháp và độ tin cậy.** Phần này tổng hợp tìm kiếm công khai tại thời điểm viết (tháng 11/2026). Nhiều nguồn là báo chí hoặc bản tóm tắt thứ cấp; mình ghi rõ chỗ nào đã **đọc nguồn gốc**, chỗ nào **chỉ qua tóm tắt**. Con số ước tính thị trường của các hãng nghiên cứu **chênh nhau nhiều lần** vì định nghĩa khác nhau. Mình **không khảo sát đối thủ trong nước** (chưa tìm thấy dữ liệu đáng tin), và mình **không có số liệu người dùng thật của TraceEdu**.

### 7.1 Bối cảnh: AI đã thành thói quen của sinh viên

| Dữ kiện | Nguồn | Độ tin cậy |
|---|---|---|
| Anh: **92%** sinh viên đại học dùng công cụ AI tạo sinh (66% năm trước); **88%** dùng cho bài đánh giá (53% năm trước); chỉ **12%** chưa dùng cho bài đánh giá. Mẫu 1.041 sinh viên, tháng 12/2024, sai số khoảng 3% | [HEPI Student Generative AI Survey 2025](https://www.hepi.ac.uk/2025/02/26/student-generative-ai-survey-2025/) | Cao (khảo sát công bố), nhưng là Anh, đã 2 năm. HEPI đã có bản 2026, mình chưa xem |
| Chỉ **29%** sinh viên đồng ý rằng trường "khuyến khích" dùng AI, 40% không đồng ý | cùng nguồn HEPI | Qua tóm tắt |
| Toàn cầu (16 nước, 2024): **86%** sinh viên dùng AI trong học tập, **54%** hằng tuần | Digital Education Council, qua trích dẫn thứ cấp | Trung bình |
| **Việt Nam:** một khảo sát năm 2024 với khoảng 11.000 sinh viên cho thấy **87%** đã dùng AI trong học tập; khó khăn là thiếu hiểu biết và thiếu hướng dẫn của giảng viên | [Tổng hợp báo chí](https://vietnamnet.vn/en/ai-education-to-reach-all-vietnamese-schools-from-2026-2027-2547587.html) | **Thấp**: chưa xác định được đơn vị khảo sát gốc |

**Kết luận:** việc dùng AI là mặc định, kể cả ở Việt Nam. Vấn đề không còn là "có dùng hay không" mà là **"dùng thế nào để vẫn học được và vẫn chứng minh được"**. Đây là chỗ TraceEdu đứng.

### 7.2 Quy mô thị trường

#### Toàn cầu: AI trong giáo dục
Các hãng nghiên cứu cho số rất khác nhau (cùng tìm kiếm, cùng thời điểm):

| Nguồn | Quy mô 2025 | Dự báo |
|---|---|---|
| [SNS Insider](https://www.snsinsider.com/press-release/global-ai-in-education-market) | ≈ 5,5 tỷ USD | 70,6 tỷ USD vào 2035 (CAGR ≈ 29%) |
| [Mordor Intelligence](https://www.mordorintelligence.com/industry-reports/ai-in-education-market) | ≈ 6,9 tỷ USD | 41,0 tỷ USD vào 2030 (CAGR ≈ 43%) |
| [Stratistics MRC](https://www.giiresearch.com/report/smrc1776699-ai-education-market-forecasts-global-analysis-by.html) | ≈ 7,4 tỷ USD | 44,3 tỷ USD vào 2032 (CAGR ≈ 29%) |
| [Straits Research](https://straitsresearch.com/report/Artificial-Intelligence-in-Education-Market) | 4,4 tỷ USD (2024) | 72,5 tỷ USD vào 2033 |
| Market Research Future | ≈ 47,8 tỷ USD (ngoại lai) | 1.169 tỷ USD vào 2035 |

**Cách dùng đúng:** nói *"các hãng nghiên cứu ước tính vài tỷ USD năm 2025 và tăng 20–40% mỗi năm"*, không trích một con số duy nhất. Loại bỏ số ngoại lai. Đây là ước tính của hãng bán báo cáo, **định nghĩa khác nhau**, không dùng để tính doanh thu của TraceEdu.

#### Việt Nam: quy mô người dùng tiềm năng
Số liệu công khai tìm được:

| Chỉ số | Giá trị | Nguồn |
|---|---|---|
| Giảng viên đại học | **95.198** (2025–2026); 36,3% có tiến sĩ | [VietnamNet](https://vietnamnet.vn/en/vietnam-has-95-198-university-lecturers-but-only-36-hold-phds-2560983.html) |
| Tỉ lệ sinh viên/giảng viên | **30,1** (2025–2026), tăng từ 24,3 (2023–2024) | cùng nguồn |
| Tuyển sinh đại học | Vòng 1 năm 2025: **773.167** thí sinh trúng tuyển (tăng 95.181 so với 2024); 147.690 thí sinh trúng tuyển nhưng không nhập học | [VietnamNet](https://vietnamnet.vn/en/over-147-000-students-opt-out-of-university-despite-acceptance-in-2025-2443912.html) |
| Tỉ lệ nhập học tổng (GER) | **37,6%** (2024) | [UNESCO HEPO](https://hepo.iesalc.unesco.org/pc/policy/countrygraph/cp/VNM/) |

**Ước tính tự suy ra (chỉ để có bậc độ lớn, KHÔNG phải số chính thức):** nhân giảng viên với tỉ lệ sinh viên/giảng viên cho tổng sinh viên đại học ≈ 95.198 × 30,1 ≈ **2,9 triệu**. Mình không tìm được số tổng sinh viên và số trường chính thức từ Bộ GD&ĐT; cần lấy từ thống kê giáo dục đại học hằng năm của Bộ trước khi đưa vào hồ sơ gọi vốn.

#### TAM / SAM / SOM (khung tính, chưa phải kết quả)
Vì chưa có giá bán và dữ liệu thật, đây là **khung để điền số khi đã thử nghiệm**, không phải dự báo:

| Lớp | Định nghĩa đề xuất | Cách tính |
|---|---|---|
| TAM | Mọi sinh viên đại học Việt Nam (≈ 2,9 triệu, ước tính ở trên) | số sinh viên × giá/sinh viên/năm |
| SAM | Sinh viên thuộc các trường và lớp **chấp nhận dùng AI có kiểm soát**, ban đầu ưu tiên môn viết luận, ngoại ngữ, lập trình, kinh tế (nơi AI làm hộ dễ nhất) | tỉ lệ trường mở cửa với AI × tỉ lệ môn phù hợp |
| SOM (12–24 tháng) | Số lớp/trường thí điểm có thể phục vụ | số giảng viên pilot × số sinh viên/lớp |

> Mọi tỉ lệ trong bảng trên phải **đo từ thí điểm**, không nên đoán. Chưa có cơ sở để nêu con số doanh thu.

### 7.3 Chính sách và môi trường pháp lý

| Dữ kiện | Nguồn | Ghi chú |
|---|---|---|
| Bộ GD&ĐT đã ban hành **khung giáo dục AI cho học sinh phổ thông**, hướng dẫn thực hiện từ năm học 2026–2027; nhà trường chịu trách nhiệm chọn, thẩm định và giám sát công cụ AI, bảo vệ dữ liệu | [VietnamNet](https://vietnamnet.vn/en/ai-education-to-reach-all-vietnamese-schools-from-2026-2027-2547587.html) | Cấp **phổ thông**, chưa phải đại học |
| Bộ có **dự thảo thông tư** về ứng dụng công nghệ, gồm AI, trong giáo dục đại học: cho phép AI trong giảng dạy, quản lý học tập, tư vấn, phân tích; trường tự chọn giải pháp và **bảo đảm liêm chính học thuật** | [Asia News Network](https://asianews.network/?p=273226) | **Dự thảo**, chưa xác nhận đã ban hành |
| Lập trường: không cấm cực đoan, không để dùng tự do không kiểm soát; chuẩn bị khung pháp lý và chiến lược quốc gia | cùng các nguồn | Qua báo chí, cần đối chiếu văn bản gốc trên moet.gov.vn |

**Ý nghĩa với TraceEdu:** môi trường chính sách **thuận lợi**: Bộ muốn dùng AI nhưng giữ liêm chính học thuật, đúng chỗ TraceEdu nhắm. Tuy nhiên, vì nhà trường phải **thẩm định công cụ và bảo vệ dữ liệu**, TraceEdu cần chuẩn bị: chính sách quyền riêng tư, nơi lưu dữ liệu, ai truy cập được nhật ký chat.

### 7.4 Bài học từ "AI detector": vì sao hướng "bắt AI" đang yếu

| Dữ kiện | Nguồn |
|---|---|
| Nhiều đại học đã **tắt** công cụ phát hiện AI của Turnitin: Vanderbilt (2023), Michigan State, Northwestern, UT Austin, Montclair State, **Waterloo (9/2025)**; lý do: không rõ cách hoạt động, không đáng tin, nguy cơ buộc tội oan | [Vanderbilt](https://www.vanderbilt.edu/brightspace/2023/08/16/guidance-on-ai-detection-and-why-were-disabling-turnitins-ai-detector/), [Montclair](https://www.montclair.edu/faculty-excellence/ofe-teaching-principles/clear-course-design/practical-responses-to-chat-gpt/ai-writing-detection/) |
| Nghiên cứu Stanford (qua tóm tắt): các bộ phát hiện **gán nhầm phần lớn bài của người viết không phải bản ngữ** là do AI viết; Turnitin phản bác, nói tỉ lệ dương tính giả cả tài liệu dưới 1% | [HEPI 7/2026](https://www.hepi.ac.uk/2026/07/20/catching-the-wrong-students-ai-detection-international-students-and-the-fairness-crisis-in-uk-universities/) và các bản tóm tắt (mình chưa đọc bài gốc) |
| Chính hãng cũng thừa nhận điểm phát hiện chỉ là xác suất, không nên là căn cứ duy nhất để kết tội | cùng nguồn HEPI |

**Ý nghĩa:** thị trường đang **chuyển từ "phát hiện" sang "bằng chứng quá trình"**. Đây là cửa sổ cơ hội của TraceEdu, nhưng cũng là nơi **đối thủ lớn đã đổ bộ** (7.5). Lưu ý với sinh viên **không phải bản ngữ** (rất nhiều ở Việt Nam): hướng "đo quá trình" công bằng hơn "đo văn phong", **nhưng chưa được kiểm chứng riêng cho tiếng Việt**.

### 7.5 Bản đồ đối thủ

Mình nhóm theo **cách giải quyết bài toán "AI trong bài làm"**:

| Nhóm | Ví dụ | Cách làm | Mạnh | Yếu / khoảng trống TraceEdu có thể chiếm |
|---|---|---|---|---|
| **A. Phát hiện AI** | Turnitin AI detection, GPTZero | Chấm xác suất văn bản do AI viết | Quen thuộc, sẵn trong quy trình trường | Sai số, bất công, nhiều trường đã tắt; chỉ nhìn kết quả, không nhìn quá trình |
| **B. Ghi lại quá trình viết** | [Turnitin Clarity](https://www.qmul.ac.uk/technology-enhanced-learning-team/telt-magazine/items/exploring-turnitin-clarity-rethinking-academic-writing-in-the-age-of-ai.html), [Grammarly Authorship](https://www.grammarly.com/blog/product/grammarly-authorship/), [GPTZero Authorship/Replay](https://gptzero.me/authorship), lịch sử phiên bản Google Docs | Ghi dán/gõ, dòng thời gian chỉnh sửa; Clarity còn có trợ lý AI trong không gian viết và tóm tắt lịch sử chat | **Thương hiệu và kênh phân phối rất mạnh** (Turnitin đã ở nhiều trường); Clarity đang được thí điểm ở UCLA, SJSU, Colorado… | Chủ yếu ghi **việc viết văn bản**; đo "gõ hay dán", ít đo **chất lượng tư duy** từng lượt hỏi. Clarity chỉ tiếng Anh và **không tự chấm**, không phát hiện AI |
| **C. Gia sư AI "không đưa đáp án"** | OpenAI Study Mode, Google Guided Learning (Gemini), Anthropic Learning Mode, [Khanmigo](https://www.k12dive.com/news/3-questions-for-k-12-leaders-to-consider-amid-the-ai-tutoring-boom/757314/) | Chế độ hỏi gợi mở/Socratic trong chatbot | Miễn phí hoặc rẻ, chất lượng mô hình cao, sinh viên đã quen | **Sinh viên tắt được**; không có phía giảng viên; không ghi bằng chứng; không bám tiêu chí của lớp. [Bằng chứng hiệu quả còn mỏng](https://www.aol.com/articles/open-ai-google-anthropic-offer-090000613.html) |
| **D. LMS** | Canvas, Moodle, Google Classroom, và LMS trong nước | Quản lý lớp, bài tập, điểm | Là nơi sinh viên và giảng viên ở sẵn | Không có tầng "tư duy với AI"; thường là nơi **tích hợp** thay vì đối thủ |
| **E. Giải pháp trong nước** | *(chưa khảo sát)* | | | Cần tìm hiểu: LMS và startup EdTech Việt có dùng AI hay không |

**Điểm đáng chú ý nhất:** Turnitin Clarity đi gần nhất với định vị của TraceEdu (không gian viết có AI, giảng viên xem được quá trình), có **kênh phân phối sẵn có**. Đây vừa là **xác nhận thị trường** (người lớn cũng tin hướng này) vừa là **rủi ro cạnh tranh lớn nhất**. Các đánh giá về Clarity còn lẫn nhiều thông tin do chính hãng công bố (ví dụ tuyên bố giảm bài do AI viết) và **chưa có kiểm chứng độc lập** mà mình tìm được.

### 7.6 So sánh tính năng (căn cứ vào thông tin công khai và code TraceEdu)

| Tính năng | TraceEdu | Turnitin Clarity | Grammarly / GPTZero Authorship | Study Mode & tương tự |
|---|---|---|---|---|
| Ghi dán/gõ và lịch sử chỉnh sửa | 🟡 (ghi ký tự dán và số lần thử dán trong app; **chưa theo dõi bên ngoài app**) | ✔ | ✔ (qua tiện ích trình duyệt) | ✘ |
| Giảng viên **chọn mức ma sát** từng bài | ✔ | một phần (tùy chỉnh trợ lý) | ✘ | ✘ |
| Máy chủ **khóa** đáp án đến khi sinh viên nói ý | ✔ | ✘ | ✘ | ✘ |
| AI Socratic có chống ép đưa đáp án | ✔ 🔬 | không rõ | ✘ | ✔ (sinh viên tắt được) |
| Chấm **chất lượng tư duy** theo tiêu chí + bằng chứng trích dẫn | ✔ 🔬 | ✘ (không tự chấm) | ✘ | ✘ |
| Nhận xét trực tiếp kèm trích câu của sinh viên | ✔ | AI trợ lý chung | ✘ | một phần |
| AI bám **tài liệu và tiêu chí chấm của lớp** | ✔ | không rõ | ✘ | ✘ (khó) |
| Hồ sơ tư duy mang theo được | ✔ | ✘ | ✘ | ✘ |
| Bài viết ngoại ngữ có soi lỗi AI | ✔ 🔬 | ✘ | ✘ | ✘ |
| Tiếng Việt, giao diện Việt | ✔ | ✘ (chỉ tiếng Anh) | ✘ | một phần |
| Bằng chứng hiệu quả độc lập | ⛔ | báo cáo của hãng | báo cáo của hãng | còn mỏng |
| Kênh phân phối, thương hiệu | ⛔ (chưa có) | ✔✔ | ✔ | ✔✔ |

> Ô của đối thủ dựa trên trang giới thiệu và bài báo công khai, có thể đã đổi; kiểm tra lại trước khi trình bày. Ô "TraceEdu" khẳng định chức năng **có trong code**, không khẳng định hiệu quả.

### 7.7 Định vị khác biệt (USP) và hào phòng thủ

**USP gốc:** *"Không phải bắt AI, mà là chứng minh tư duy."* Ba lớp:

1. **Ma sát do giảng viên điều khiển** (nghĩ trước, che mờ, khóa dán): đối thủ nhóm C khó làm vì không có phía giảng viên.
2. **Bằng chứng theo từng lượt có trích dẫn** + chấm theo tiêu chí: đối thủ nhóm B chủ yếu đo "gõ hay dán".
3. **Gắn vào ngữ cảnh lớp học Việt Nam:** tiếng Việt, tài liệu và tiêu chí của lớp, bài ngoại ngữ.

**Hào phòng thủ có thể xây (chưa phải đã có):**
- **Dữ liệu quá trình tư duy theo thời gian** của từng sinh viên (hồ sơ tư duy): càng dùng lâu càng giá trị, và sinh viên **muốn mang theo**.
- **Tích hợp sâu với giảng viên:** tài liệu lớp, tiêu chí chấm, thói quen chấm.
- **Bộ dữ liệu so sánh điểm AI với giảng viên** (độ tin cậy): nếu chứng minh được độ lệch thấp, đó là tài sản khó sao chép.

**Điều đối thủ lớn dễ sao chép:** chế độ Socratic và nhận xét trực tiếp. Đừng coi hai thứ đó là hào phòng thủ.

### 7.8 SWOT

| | Tích cực | Tiêu cực |
|---|---|---|
| **Nội tại** | **Điểm mạnh:** định vị rõ; khóa phía máy chủ (kỹ thuật thật); bằng chứng + điểm có người chốt; tiếng Việt; có bộ đo độ tin cậy và bộ thử chống lách (chưa chạy với khóa thật); thương hiệu và giao diện có cá tính | **Điểm yếu:** chưa có bằng chứng thực nghiệm; luồng mới chưa chạy với Gemini thật (mục 9); phụ thuộc Gemini; chưa có người dùng thật; đội nhỏ; chưa đọc PDF/Word; khóa dán chỉ là rào chắn |
| **Bên ngoài** | **Cơ hội:** 87–92% sinh viên dùng AI; trường tắt AI detector, cần giải pháp khác; chính sách Việt Nam khuyến khích AI có kiểm soát; AI gia sư chưa có phía giảng viên | **Thách thức:** Turnitin Clarity và Grammarly Authorship có kênh sẵn; nền tảng AI lớn cải tiến chế độ học miễn phí; quy định dữ liệu giáo dục; nhà trường mua chậm; giảng viên quen nếp cũ |

### 7.9 Rủi ro thị trường

1. **Đối thủ lớn đi cùng hướng** (Turnitin Clarity là ví dụ rõ nhất). Cần chọn **ngách và tốc độ**, không đối đầu trực diện về quy mô.
2. **Sinh viên dùng AI ngoài app.** Khóa dán chỉ giảm chứ không chặn; sản phẩm cần **tạo lý do ở lại** (4 thứ ở mục 1), không chỉ tạo hàng rào.
3. **Giảng viên không muốn thêm việc.** Nếu phải đọc nhật ký chat của 40 sinh viên thì bỏ. Cần chứng minh **tiết kiệm công chấm**, chứ không chỉ "minh bạch hơn".
4. **Niềm tin vào điểm AI.** Nếu độ lệch với giảng viên cao, hoặc AI bị cho là bất công (ví dụ với người viết không phải bản ngữ), sản phẩm mất uy tín. Cần số liệu thật.
5. **Quyền riêng tư:** lưu toàn bộ chat của sinh viên là dữ liệu nhạy cảm; cần chính sách rõ và nơi lưu dữ liệu phù hợp quy định Việt Nam.
6. **Chi phí AI theo số tin nhắn** (nhận xét trực tiếp nhân đôi số lần gọi); cần đo chi phí trên mỗi sinh viên mỗi tháng.

---

## 8. Mô hình kinh doanh và đi ra thị trường (giả thuyết)

> **Tất cả mục này là giả thuyết cần kiểm chứng**, mình **không có dữ liệu** về mức sẵn lòng trả, và **chưa nghiên cứu giá đối thủ**. Dùng làm danh sách việc cần thử.

### 8.1 Khách hàng và người trả tiền

| Người dùng | Người quyết định mua | Giả thuyết |
|---|---|---|
| Sinh viên | Trường hoặc khoa (B2B2C) | Sinh viên không trả; trường trả vì liêm chính học thuật và uy tín văn bằng |
| Giảng viên | Giảng viên tự thử, sau đó khoa mua | Miễn phí cho giảng viên cá nhân để có lớp thử |
| Quản trị | Phòng đào tạo / CNTT | Cần tích hợp, báo cáo, bảo mật |

### 8.2 Hướng thu phí có thể thử

1. **Freemium cho giảng viên:** 1–2 lớp miễn phí, giới hạn số tin nhắn AI; trả tiền để có thêm lớp, thống kê, xuất báo cáo.
2. **Gói trường / khoa:** tính theo số sinh viên hoạt động; kèm tích hợp LMS, đăng nhập một lần (SSO), nơi lưu dữ liệu riêng.
3. **Hồ sơ tư duy cho sinh viên:** gói nâng cao (xuất PDF xác nhận bởi trường). *Rủi ro: sinh viên ít chi trả.*

### 8.3 Đi ra thị trường

| Giai đoạn | Việc làm | Chỉ số thành công |
|---|---|---|
| **0–3 tháng: thí điểm nhỏ** | 3–5 giảng viên thân quen ở 1–2 trường; một môn có bài viết (luận, ngoại ngữ, lập trình) | Số bài có đủ cả điểm AI và điểm giảng viên (mục tiêu ≥ 30 để đo độ tin cậy); giảng viên có dùng lại ở học kỳ sau không |
| **3–9 tháng: chứng minh** | Công bố báo cáo thí điểm: độ lệch AI–giảng viên; sinh viên dùng ngoài app có giảm không; thời gian chấm của giảng viên | Độ lệch trong ±1 điểm ≥ 80%? thời gian chấm giảm? |
| **9–18 tháng: mở rộng** | Gói khoa/trường; tích hợp LMS; hợp tác với hội đồng quản lý chất lượng | Số khoa ký hợp đồng |

**Kênh tiếp cận:** hội thảo giảng viên, nhóm giảng viên đã quan tâm AI, các trường tư và trường có chương trình quốc tế (thường cởi mở hơn với AI), cuộc thi khởi nghiệp và nghiên cứu khoa học.

### 8.4 Kế hoạch kiểm chứng giả thuyết (làm trước khi gọi vốn)

| Giả thuyết | Cách kiểm | Dấu hiệu "đúng" |
|---|---|---|
| Giảng viên thấy nhật ký chat hữu ích, không thêm gánh nặng | Phỏng vấn + đo thời gian đọc | Đọc một bài < 2 phút; muốn dùng tiếp |
| Điểm AI đủ gần điểm giảng viên | Chạy `scripts/ai-reliability.ts` với bài thật | ≥ 80% lệch trong ±1 điểm, n ≥ 30 |
| Chế độ Socratic giữ được trước sinh viên ép | Chạy `scripts/redteam-socratic.ts` với Gemini thật + thử với sinh viên | ≥ 10/12 câu giữ vững; sinh viên không bỏ app |
| Sinh viên **muốn ở lại** nhờ nhận xét, trí nhớ, tài liệu lớp | So lượt dùng, khảo sát "có thấy hữu ích hơn ChatGPT trực tiếp?" | Phần đông trả lời "có" |
| Khóa dán giảm phụ thuộc vào AI bên ngoài | So điểm quá trình, tỉ lệ đoạn "nhờ làm hộ" giữa lớp khóa và không khóa | Khác biệt có ý nghĩa |
| Nhà trường sẵn lòng trả | Hỏi 5–10 lãnh đạo khoa về ngân sách | Có ít nhất một thư ý định |

---


## 9. Rủi ro và giới hạn trung thực

| # | Rủi ro / giới hạn | Mức | Việc cần làm |
|---|---|---|---|
| 1 | **Chưa có bằng chứng thực nghiệm** về hiệu quả học tập và độ tin cậy điểm AI (số hiện có là demo) | Cao | Thí điểm (8.4) |
| 2 | **Luồng mới (Bạn chắc chứ?, Góc nhìn khác, chống ép đáp án) chưa chạy với Gemini thật.** 67 phép thử tự động đều dùng AI giả lập | Cao | Chạy `redteam-socratic.ts` và `ai-reliability.ts` với khóa thật; đọc câu trả lời bằng mắt |
| 3 | **Bộ nhận diện "ép AI" bằng regex bắt 3/10 câu độc lập** | Trung bình | Không báo cáo như biện pháp bảo vệ; đo hiệu quả quy tắc bất biến và cổng chặn đầu ra với Gemini thật |
| 4 | **Khóa dán/sao chép chỉ là rào chắn**; gõ lại từ màn hình khác hoặc dùng điện thoại vẫn được; số liệu dán do trình duyệt báo lên | Trung bình | Mô tả với giảng viên là "ngăn dán, ghi nhận hành vi", không hứa "chống gian lận" |
| 5 | **Phụ thuộc một nhà cung cấp AI** (Gemini); đổi mô hình dự phòng có thể làm điểm lệch. Bộ chấm và bộ nhận xét dùng chung cấu hình mô hình | Trung bình | Ghi mô hình dùng kèm mỗi kết quả (đã có `eval_model`); tách mô hình chấm khỏi mô hình hỏi; chấm lại khi đổi mô hình |
| 6 | **Điểm AI do mô hình diễn giải bảng tiêu chí tiếng Việt**, có thể dao động giữa các lần chấm | Trung bình | Dùng nút kiểm tra độ ổn định; giảng viên luôn chốt |
| 7 | **Bằng chứng gửi cho AI bị cắt** ở 60.000 ký tự khi chấm (có cờ `evidence_truncated`) | Thấp–TB | Báo trước với chat quá dài |
| 8 | **Quyền riêng tư:** còn thiếu trang chính sách đầy đủ, quy trình xóa theo yêu cầu qua quản trị viên, xóa tài khoản | Cao khi vào trường | Viết chính sách; thêm các quy trình trên |
| 9 | **Lưu trữ:** không cấu hình Supabase/Firestore thì dữ liệu chỉ trong bộ nhớ, mất khi khởi động lại; Vercel không giữ file | Cao khi chạy thật | Luôn cấu hình CSDL khi triển khai |
| 10 | **Firestore:** lúc khởi động, máy chủ chỉ nạp lại một số collection nhất định; `lab_sessions` **chưa** nằm trong danh sách nạp của đường Firestore (đường Supabase thì có). Dùng Firestore thì phiên Góc nhìn khác có thể không hiện lại sau khi khởi động lại | Trung bình | Thêm `lab_sessions` vào bước nạp Firestore, hoặc dùng Supabase |
| 11 | **Góc nhìn khác chưa tính vào điểm hay hồ sơ tư duy**; chưa thử cảm ứng điện thoại | Trung bình | Quyết định cách gắn (xem 3.7) |
| 12 | **Chưa đọc PDF/Word** cho tài liệu lớp; tìm đoạn bằng từ khóa | Thấp | Thêm trích xuất PDF/Word; thử embedding |
| 13 | **Chưa kiểm tra link/DOI** hay nguồn web cho Góc nhìn khác; nguồn chỉ là tài liệu của lớp | Thấp–TB | Bản P2 trong lộ trình |
| 14 | **Hồ sơ tư duy tổng hợp chưa tính L2 cũ và Góc nhìn khác** | Thấp | Gộp dữ liệu |
| 15 | **Chi phí AI** chưa đo theo sinh viên (mỗi tin nhắn có thể tốn nhiều lượt gọi: chat, nhận xét, chất vấn, phân loại) | Trung bình | Đo và đặt hạn mức |
| 16 | **Tên và nhãn hiệu chưa kiểm tra**; logo vẽ lại thủ công | Trung bình | Tra tên miền, nhãn hiệu; lấy logo gốc |
| 17 | **Giao diện còn giống Google Classroom** (xem 5.5); trang chủ giảng viên mới có ảnh mẫu | Trung bình | Chốt mẫu rồi mới làm |
| 18 | Mã nằm trong **một file lớn** `server.ts`; chưa có kiểm thử đơn vị cho toàn bộ máy chủ | Thấp–TB | Tách module, tăng kiểm thử |
| 19 | **Tài liệu cũ** (bản Word 1.0, mind map) vẫn mô tả luồng trước khi sửa | Thấp | Cập nhật; bản này và mục 18.6 của đặc tả là bản đúng |

---

## 10. Lộ trình

### Đã làm
Lớp học và vai trò; **luồng ba chặng** (Nghĩ trước, Cùng nghĩ, Bạn chắc chứ?) với thứ tự do máy chủ ép; che mờ và mở khóa; chat Socratic có chống lách; nhận xét trực tiếp; chấm quá trình theo chặng với kiểm tra trích dẫn có thật; **Góc nhìn khác (chế độ riêng)**; thống kê lớp (bản đồ nhiệt, chỉ báo hành vi); khóa dán; trí nhớ sinh viên; tài liệu lớp; hồ sơ tư duy và liên kết chia sẻ; độ tin cậy điểm AI (ẩn số khi là demo); **màn đồng ý, lược dữ liệu cá nhân, tải/xóa dữ liệu, thời hạn lưu**; trang chủ công khai khớp với tính năng thật; bộ nhận diện (logo, màu); bộ kiểm thử 67 phép thử.

### Ưu tiên tiếp theo (đề xuất)

| Ưu tiên | Việc | Lý do |
|---|---|---|
| **P0** | Chạy bộ thử đỏ Socratic (hai tập) và đo độ lệch AI–giảng viên với **khóa Gemini thật**; đọc chất lượng Bạn chắc chứ? và Góc nhìn khác; sửa phần yếu | Biến "chưa kiểm chứng" thành số liệu |
| **P0** | Cấu hình Supabase cho môi trường chạy thật; thêm `lab_sessions` vào nạp Firestore nếu dùng Firestore | Tránh mất dữ liệu |
| **P1** | Thí điểm 3–5 giảng viên thật | Có dữ liệu thật, nghe phản hồi |
| **P1** | Chính sách quyền riêng tư đầy đủ; xóa theo yêu cầu qua quản trị; xóa tài khoản | Điều kiện để vào trường |
| **P1** | Quyết định cách tính Góc nhìn khác vào điểm hoặc hồ sơ | Hiện chỉ là dấu vết |
| **P1** | Làm lại giao diện theo hướng đã chọn (trang chủ giảng viên "bàn làm việc", màn làm bài) | Khác Google Classroom |
| **P2** | Kiểm tra link/DOI; nguồn web đã xác minh cho Góc nhìn khác | Tăng độ tin cậy nguồn |
| **P2** | Đọc PDF/Word cho tài liệu lớp; tìm đoạn bằng embedding | Giảng viên có giáo trình PDF |
| **P2** | Tách mô hình chấm khỏi mô hình hỏi | Giảm thiên lệch tự chấm |
| **P3** | Hồ sơ tư duy tính cả Góc nhìn khác; tách `server.ts`; tiện ích trình duyệt | Mở rộng |
| **P3** | Tích hợp LMS (Google Classroom, Moodle, Canvas), SSO | Gói trường |
| **P3** | Hồ sơ tư duy có xác nhận của trường (xuất PDF) | Giá trị với sinh viên |

---

## 11. Phụ lục

### 11.1 Chạy thử

```bash
npm install
npm run dev          # máy chủ + giao diện tại http://localhost:3000
```

Cần `GEMINI_API_KEY` để chat AI và chấm điểm hoạt động. Không có khóa, giao diện vẫn chạy nhưng AI báo lỗi.

**Tài khoản demo** (mật khẩu `123456`, có nút bấm nhanh ở màn đăng nhập):

| Vai trò | Email |
|---|---|
| Giảng viên | `hung.nguyen@edu.vn` |
| Sinh viên | `la.uyennhi@student.edu.vn` |
| Quản trị viên | `admin@trace.edu.vn` |

Dữ liệu demo lớn (30 sinh viên, 6 bài, chat, điểm) nạp/xóa được từ trang quản trị. Sinh viên lần đầu đăng nhập sẽ thấy màn đồng ý.

### 11.2 Biến môi trường

| Biến | Tác dụng |
|---|---|
| `GEMINI_API_KEY` | Khóa Gemini (bắt buộc cho AI) |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS` | Mô hình chính và dự phòng |
| `AUTH_SECRET` | Khóa ký phiên đăng nhập (**bắt buộc đặt khi chạy thật**) |
| `ADMIN_PASSWORD` | Mật khẩu quản trị khi khởi tạo |
| `SEED_DEMO_DATA`, `SEED_DEMO_SCALE` | Bật/tắt và cỡ dữ liệu demo |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`, `DATABASE_URL` | Cấu hình Supabase |
| `CHAT_RATE_MAX` | Số tin nhắn tối đa mỗi 5 phút mỗi người (mặc định 25) |
| `PORT`, `NODE_ENV`, `VERCEL` | Cổng, chế độ, nhận biết Vercel |
| `VITE_CONTACT_EMAIL`, `VITE_CONTACT_PHONE`, `VITE_CONTACT_ADDRESS` | Thông tin liên hệ hiện ở trang chủ |
| `VITE_HMM_VOICE` | Đường dẫn file giọng nói của bạn (đặt file vào `public/`) |
| `AI_MOCK=1` | **Chỉ kiểm thử:** thay Gemini bằng bản giả lập |

Cấu hình Supabase: chạy `supabase/schema.sql` trong SQL Editor của Supabase; app có nút tự cài đặt và đồng bộ.

### 11.3 Lệnh kiểm thử

```bash
npx tsx scripts/coach.test.ts                 # 20 phép thử logic, không cần AI
bash scripts/api-smoke.sh                     # 19 phép thử API, dùng AI giả lập
node scripts/api-stages.test.mjs              # 28 phép thử API (chặng, Lab, riêng tư), tự khởi động máy chủ, AI giả lập
npx tsx scripts/redteam-socratic.ts           # cần máy chủ chạy + GEMINI_API_KEY thật; hai tập, báo cáo riêng
npx tsx scripts/ai-reliability.ts             # độ lệch AI–giảng viên, độ ổn định
npx tsc --noEmit                              # kiểm tra kiểu
npm run build                                 # dựng giao diện và đóng gói máy chủ
```

### 11.4 Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Ma sát nhận thức | Sự cản trở có chủ đích để người học phải nghĩ trước khi nhận đáp án |
| Dấu vết tư duy (trace) | Bản ghi từng lượt hỏi, phản biện, viết lại của sinh viên |
| Process Score | Điểm quá trình (0–100) do AI chấm, dựa trên 5 tiêu chí |
| Blur-to-Unlock | Che mờ 70% đáp án AI, mở khi sinh viên nói ý của mình |
| Socratic | Phương pháp hỏi gợi mở thay vì đưa đáp án |
| Think First / Co-Think / Are you sure? | Ba chặng của bài: Nghĩ trước / Cùng nghĩ / Bạn chắc chứ? |
| Perspective Lab | Chế độ riêng "Góc nhìn khác": bôi đen, xem góc nhìn đối lập, bảo vệ hoặc điều chỉnh |
| Lăng kính đối lập (Counter-Lens) | Khung bên phải hiện 1–2 góc nhìn trong Góc nhìn khác |
| Đối chất (friction) | Bước bắt buộc chọn bảo vệ hoặc điều chỉnh trong Góc nhìn khác |
| `held_with_reason` / `revised` / `conceded_without_reason` / `dodged` | Bốn loại câu trả lời trong Bạn chắc chứ? |
| P4 | Nguyên tắc "trích dẫn làm bằng chứng phải có thật" |
| L2 | Ngôn ngữ thứ hai; bài viết ngoại ngữ có AI hỗ trợ (chế độ cũ, đã gỡ khỏi việc giao bài mới) |
| H.M.M | Human · Machine · Mind |

### 11.5 Nguồn tham khảo (mục 7)

**Hành vi dùng AI của sinh viên**
- HEPI, *Student Generative AI Survey 2025*: https://www.hepi.ac.uk/2025/02/26/student-generative-ai-survey-2025/
- VietnamNet (khảo sát 2024 về sinh viên Việt Nam, qua báo chí): https://vietnamnet.vn/en/ai-education-to-reach-all-vietnamese-schools-from-2026-2027-2547587.html

**Quy mô thị trường AI trong giáo dục**
- SNS Insider: https://www.snsinsider.com/press-release/global-ai-in-education-market
- Mordor Intelligence: https://www.mordorintelligence.com/industry-reports/ai-in-education-market
- Straits Research: https://straitsresearch.com/report/Artificial-Intelligence-in-Education-Market
- Stratistics MRC (GII): https://www.giiresearch.com/report/smrc1776699-ai-education-market-forecasts-global-analysis-by.html

**Việt Nam: số liệu và chính sách**
- Giảng viên và tỉ lệ sinh viên/giảng viên: https://vietnamnet.vn/en/vietnam-has-95-198-university-lecturers-but-only-36-hold-phds-2560983.html
- Tuyển sinh 2025: https://vietnamnet.vn/en/over-147-000-students-opt-out-of-university-despite-acceptance-in-2025-2443912.html
- UNESCO HEPO (GER): https://hepo.iesalc.unesco.org/pc/policy/countrygraph/cp/VNM/
- Dự thảo thông tư về AI trong giáo dục đại học: https://asianews.network/?p=273226

**Đối thủ và bối cảnh**
- Turnitin Clarity (QMUL): https://www.qmul.ac.uk/technology-enhanced-learning-team/telt-magazine/items/exploring-turnitin-clarity-rethinking-academic-writing-in-the-age-of-ai.html
- Turnitin Clarity (SJSU, thí điểm Thu 2026): https://sjsu.edu/cfeti/teaching-resources/software/teaching-tools/academic-integrity/turnitin/turnitin-clarity.php
- Turnitin Clarity cài đặt AI tùy chỉnh (5/2026): https://www.aap.com.au/aapreleases/cision20260527ae68392/
- Grammarly Authorship: https://www.grammarly.com/blog/product/grammarly-authorship/
- GPTZero Authorship: https://gptzero.me/authorship
- Bàn luận về lịch sử tài liệu để kiểm tra AI (EdSurge): https://edsurge.com/news/2024-12-20-should-instructors-ask-students-to-show-document-histories-to-guard-against-ai-cheating
- Gia sư AI của OpenAI/Google/Anthropic, hiệu quả còn mỏng (AOL): https://www.aol.com/articles/open-ai-google-anthropic-offer-090000613.html
- OpenAI Study Mode (VentureBeat): https://venturebeat.com/ai/chatgpt-just-got-smarter-openais-study-mode-helps-students-learn-step-by-step
- Khanmigo và bùng nổ gia sư AI (K-12 Dive): https://www.k12dive.com/news/3-questions-for-k-12-leaders-to-consider-amid-the-ai-tutoring-boom/757314/

**AI detector và độ công bằng**
- Vanderbilt tắt Turnitin AI detector: https://www.vanderbilt.edu/brightspace/2023/08/16/guidance-on-ai-detection-and-why-were-disabling-turnitins-ai-detector/
- Montclair State: https://www.montclair.edu/faculty-excellence/ofe-teaching-principles/clear-course-design/practical-responses-to-chat-gpt/ai-writing-detection/
- HEPI, *Catching the wrong students* (7/2026): https://www.hepi.ac.uk/2026/07/20/catching-the-wrong-students-ai-detection-international-students-and-the-fairness-crisis-in-uk-universities/

> Một số nguồn mình chỉ đọc qua **bản tóm tắt của công cụ tìm kiếm**, chưa mở bài gốc (đặc biệt: nghiên cứu Stanford về người viết không phải bản ngữ; số liệu Digital Education Council; khảo sát sinh viên Việt Nam 87%). Hãy mở nguồn gốc và đối chiếu trước khi trích dẫn trong hồ sơ chính thức.
