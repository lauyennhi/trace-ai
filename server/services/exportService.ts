import * as XLSX from "xlsx";
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import mammoth from "mammoth";
import { CRITERIA, normalizeProcessScore10, normalizeRubric6 } from "../../src/lib/coach.ts";

export interface ParsedStudentRow {
  name: string;
  email: string;
  student_code?: string;
}

/** Parses .xlsx / .xls / .csv spreadsheets containing student rosters. */
export function parseStudentSpreadsheet(buffer: Buffer, filename = "roster.xlsx"): ParsedStudentRow[] {
  const wb = XLSX.read(buffer, { type: "buffer", codepage: 65001 });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (!rawRows.length) return [];

  const normHeader = (v: any) =>
    String(v || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  let headerIdx = 0;
  let colName = -1;
  let colEmail = -1;
  let colCode = -1;

  for (let i = 0; i < Math.min(5, rawRows.length); i++) {
    const row = rawRows[i].map(normHeader);
    const nIdx = row.findIndex((h) => /(ho.*ten|name|sinh vien|student)/.test(h));
    const eIdx = row.findIndex((h) => /(email|mail)/.test(h));
    const cIdx = row.findIndex((h) => /(mssv|ma sv|code|student id)/.test(h));
    if (eIdx >= 0) {
      headerIdx = i;
      colName = nIdx >= 0 ? nIdx : eIdx === 0 ? 1 : 0;
      colEmail = eIdx;
      colCode = cIdx;
      break;
    }
  }

  // Fallback if no header row: col 0 = name, col 1 = email
  const startRow = colEmail >= 0 ? headerIdx + 1 : 0;
  if (colEmail < 0) {
    colName = 0;
    colEmail = 1;
  }

  const out: ParsedStudentRow[] = [];
  const seen = new Set<string>();
  for (let i = startRow; i < rawRows.length; i++) {
    const r = rawRows[i];
    const email = String(r[colEmail] || "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || seen.has(email)) continue;
    seen.add(email);
    const name = String(r[colName] || email.split("@")[0]).trim().slice(0, 80);
    const student_code = colCode >= 0 ? String(r[colCode] || "").trim().slice(0, 32) : undefined;
    out.push({ name, email, ...(student_code ? { student_code } : {}) });
  }
  return out;
}

/** Sample .xlsx roster template so teachers can prepare student imports cleanly. */
export function buildStudentTemplateXlsx(): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([
    ["Họ và tên", "Email", "MSSV"],
    ["Nguyễn Minh An", "minhan.nguyen@student.edu.vn", "2026001"],
    ["Trần Thảo Vy", "thaovy.tran@student.edu.vn", "2026002"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Danh_sach_sinh_vien");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

/** Builds a native .xlsx gradebook using the unified 6-criteria 0-10 Rubric + Process Telemetry flags. */
export function buildGradebookXlsx(course: any, assignment: any | null, rows: any[]): Buffer {
  const headers = [
    "Họ và tên sinh viên",
    "Email",
    ...(assignment ? [] : ["Bài tập"]),
    "Trạng thái",
    "Điểm giảng viên (/10)",
    "Process Score (/10)",
    ...CRITERIA.map((c) => `${c.label} (/10)`),
    "Cờ lưu ý (10 giây)",
    "Nhận xét giảng viên",
  ];

  const aoa: any[][] = [headers];
  const telemetryAoa: any[][] = [
    ["Sinh viên", "Email", "Bài tập", "Ký tự dán", "Rời tab (lần)", "Nhảy vọt văn phong (/100)", "Are you sure? vượt giờ", "Cảnh báo"],
  ];

  for (const r of rows) {
    const pr = r.process_score_result;
    const crit6 = pr ? normalizeRubric6(pr.tieu_chi) : null;
    const score10 = pr ? normalizeProcessScore10(pr.process_score) : "";
    const tel = r.telemetry || {};
    const flagsText = (tel.flags || pr?.attention_flags || []).map((f: any) => f.label).join(" | ");

    aoa.push([
      r.student_name || "Sinh viên",
      r.student_email || "",
      ...(assignment ? [] : [r.assignment_title || ""]),
      r.status === "submitted" ? "Đã nộp" : r.status === "late" ? "Nộp trễ" : "Chưa nộp",
      r.grade ?? "",
      score10,
      ...CRITERIA.map((c) => (crit6 ? crit6[c.key] : "")),
      flagsText || "Bình thường",
      r.feedback || pr?.nhan_xet_ngan || "",
    ]);

    telemetryAoa.push([
      r.student_name || "Sinh viên",
      r.student_email || "",
      assignment?.title || r.assignment_title || "",
      tel.pasted_chars ?? 0,
      tel.tab_switches ?? 0,
      tel.style_jump_score ?? 0,
      tel.ays_overtime_count ?? 0,
      flagsText || "Không có",
    ]);
  }

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet(aoa);
  ws1["!cols"] = headers.map((_, idx) => ({ wch: idx < 2 ? 26 : idx === headers.length - 1 ? 42 : 16 }));
  XLSX.utils.book_append_sheet(wb, ws1, "Bang_diem_Rubric_0_10");

  const ws2 = XLSX.utils.aoa_to_sheet(telemetryAoa);
  ws2["!cols"] = [{ wch: 24 }, { wch: 28 }, { wch: 28 }, { wch: 12 }, { wch: 14 }, { wch: 22 }, { wch: 20 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Tin_hieu_qua_trinh");

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

/** Builds a clean formatted Word (.docx) Thinking Trace & Rubric report for a submission. */
export async function buildSubmissionDocx(course: any, assignment: any, submission: any, chatSession: any): Promise<Buffer> {
  const pr = submission.process_score_result;
  const crit6 = pr ? normalizeRubric6(pr.tieu_chi) : null;
  const score10 = pr ? normalizeProcessScore10(pr.process_score) : null;
  const flags = submission.telemetry?.flags || pr?.attention_flags || [];

  const children: any[] = [
    new Paragraph({ text: "BÁO CÁO QUÁ TRÌNH TƯ DUY & RUBRIC 6 TIÊU CHÍ (TRACEEDU)", heading: HeadingLevel.HEADING_1 }),
    new Paragraph({
      children: [
        new TextRun({ text: `Môn học: ${course?.name || ""} (${course?.code || ""})`, bold: true }),
      ],
    }),
    new Paragraph({ text: `Bài tập: ${assignment?.title || ""}` }),
    new Paragraph({ text: `Sinh viên: ${submission.student_name} (${submission.student_email})` }),
    new Paragraph({ text: `Thời gian nộp: ${submission.submitted_at ? new Date(submission.submitted_at).toLocaleString("vi-VN") : "Chưa nộp"}` }),
    new Paragraph({
      children: [
        new TextRun({ text: `Điểm Giảng viên chốt: ${submission.grade !== undefined ? `${submission.grade} / 10` : "Chưa chấm"}`, bold: true }),
        new TextRun({ text: `   |   Process Score (AI gợi ý): ${score10 !== null ? `${score10} / 10` : "Chưa đánh giá"}` }),
      ],
    }),
    new Paragraph({ text: "" }),
  ];

  if (crit6) {
    children.push(new Paragraph({ text: "Bảng điểm Rubric 6 tiêu chí (Thang 0–10)", heading: HeadingLevel.HEADING_2 }));
    const tableRows = [
      new TableRow({
        children: ["Tiêu chí", "Nguồn dấu vết", "Điểm (/10)"].map(
          (h) =>
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
            })
        ),
      }),
      ...CRITERIA.map(
        (c) =>
          new TableRow({
            children: [c.label, c.source, `${crit6[c.key]} / 10`].map(
              (cell) => new TableCell({ children: [new Paragraph({ text: cell })] })
            ),
          })
      ),
    ];
    children.push(new Table({ rows: tableRows, width: { size: 100, type: WidthType.PERCENTAGE } }));
    children.push(new Paragraph({ text: "" }));
  }

  if (pr?.summary_90s || pr?.nhan_xet_ngan) {
    children.push(new Paragraph({ text: "Tóm tắt quá trình (Đọc nhanh 90 giây)", heading: HeadingLevel.HEADING_2 }));
    children.push(new Paragraph({ text: pr.summary_90s || pr.nhan_xet_ngan }));
    children.push(new Paragraph({ text: "" }));
  }

  if (flags.length > 0) {
    children.push(new Paragraph({ text: "Tín hiệu quá trình (Cờ lưu ý tham khảo)", heading: HeadingLevel.HEADING_2 }));
    for (const f of flags) {
      children.push(new Paragraph({ text: `• [${f.severity}] ${f.label}: ${f.detail}` }));
    }
    children.push(new Paragraph({ text: "" }));
  }

  if (submission.feedback) {
    children.push(new Paragraph({ text: "Nhận xét của Giảng viên", heading: HeadingLevel.HEADING_2 }));
    children.push(new Paragraph({ text: submission.feedback }));
    children.push(new Paragraph({ text: "" }));
  }

  if (submission.submitted_text?.trim()) {
    children.push(new Paragraph({ text: "Bài nộp cuối của sinh viên", heading: HeadingLevel.HEADING_2 }));
    children.push(new Paragraph({ text: submission.submitted_text.trim() }));
    children.push(new Paragraph({ text: "" }));
  }

  const msgs = chatSession?.messages || [];
  if (msgs.length > 0) {
    children.push(new Paragraph({ text: "Dấu vết hội thoại 3 chặng (Think First · Co-Think · Are you sure?)", heading: HeadingLevel.HEADING_2 }));
    msgs.forEach((m: any, i: number) => {
      const tag = m.kind === "intent" ? "Think First" : m.stage === "are_you_sure" ? "Are you sure?" : "Co-Think";
      const who = m.role === "user" ? submission.student_name : "Trợ lý AI";
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `${i + 1}. [${tag}] ${who}: `, bold: true }), new TextRun({ text: String(m.content || "") })],
        })
      );
    });
  }

  const doc = new Document({ sections: [{ children }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

/** Extracts plain/markdown text from uploaded .docx, .txt, or .md files. */
export async function extractDocText(buffer: Buffer, filename: string): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".docx")) {
    const res = await mammoth.extractRawText({ buffer });
    return String(res.value || "").replace(/\r\n/g, "\n").trim();
  }
  return buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
}
