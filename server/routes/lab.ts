import express from "express";
import { Type } from "@google/genai";
import type { AuthedRequest } from "../types.ts";
import { pickPassages, scrub, wordSimilarity } from "../../src/lib/coach.ts";
import { LAB_LIMITS } from "../../src/lib/stages.ts";
import { db, findCourse, isMember, isOwner, nowIso, saveDocument, uid, whoIs } from "../db/store.ts";
import { can, denied, fail, needConsent } from "../middleware/auth.ts";
import { aiJson, chatRateLimited } from "../services/aiRouter.ts";

const STR = { type: Type.STRING };
const cap = (v: any, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const clampInt = (v: any, max = 100000) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

const LAB_SAMPLES = [
  {
    id: "mxh",
    title: "Mạng xã hội đang làm hỏng giới trẻ",
    text: "Mạng xã hội là nguyên nhân chính khiến giới trẻ ngày nay sống ảo, thiếu tập trung và mất khả năng giao tiếp thật. Ai dành hơn hai giờ mỗi ngày trên mạng đều bị trầm cảm. Vì vậy cách duy nhất để bảo vệ thế hệ trẻ là cấm hoàn toàn học sinh dùng mạng xã hội trước 18 tuổi. Những người phản đối chỉ là các công ty công nghệ muốn kiếm tiền, nên ý kiến của họ không đáng nghe.",
  },
  {
    id: "online",
    title: "Học trực tuyến luôn tốt hơn học trên lớp",
    text: "Học trực tuyến hiệu quả hơn học trên lớp ở mọi môn học vì sinh viên được học vào bất cứ lúc nào họ muốn. Không còn mất thời gian đi lại nên ai cũng có nhiều thời gian học hơn và điểm số chắc chắn sẽ tăng. Giảng viên chỉ cần quay video một lần là đủ cho cả chục năm. Vì thế các trường đại học nên đóng cửa giảng đường và chuyển toàn bộ sang học trực tuyến.",
  },
  {
    id: "ai",
    title: "AI sẽ thay thế giáo viên",
    text: "Trí tuệ nhân tạo trả lời nhanh hơn, kiên nhẫn hơn và biết nhiều hơn bất kỳ giáo viên nào, nên chẳng bao lâu nữa giáo viên sẽ không còn cần thiết. Học sinh chỉ cần hỏi AI là có ngay đáp án đúng, không cần ai chấm bài hay giảng bài. Những giáo viên lo lắng về điều này chỉ đang sợ mất việc. Mọi nước tiến bộ đều đã bắt đầu giảm số giáo viên.",
  },
];

const LAB_KINDS = ["phan_bien", "he_qua_dai_han", "gia_dinh_ngam"] as const;
const PASTE_MSG = "Phần này cần bạn tự gõ bằng lời của mình, không dán.";

function labStudent(req: AuthedRequest, res: express.Response): boolean {
  if (req.user.role !== "student") {
    fail(res, 403, "Chỉ sinh viên mới dùng Phòng Lab.");
    return false;
  }
  if (!can(req.user, "use_ai_chat")) {
    denied(res);
    return false;
  }
  if (needConsent(req, res)) return false;
  return true;
}

function labOwn(req: AuthedRequest, res: express.Response) {
  const s = db.lab_sessions.find((x: any) => x.id === req.params.id && x.student_id === req.user.id);
  if (!s) {
    fail(res, 404, "Không tìm thấy phiên Lab này.");
    return null;
  }
  return s;
}

const labSave = (s: any) => saveDocument("lab_sessions", s.id, s);

export function registerLabRoutes(app: express.Express) {
  app.get("/api/lab/samples", (_req, res) =>
    res.json({ success: true, data: LAB_SAMPLES.map((s) => ({ id: s.id, title: s.title, preview: s.text.slice(0, 90) + "…" })) })
  );

  app.get("/api/lab/sessions", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên xem được Phòng Lab của mình.");
    const cid = req.query.course_id;
    const list = db.lab_sessions
      .filter((s: any) => s.student_id === req.user.id && (!cid || s.course_id === cid))
      .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
    res.json({ success: true, data: list });
  });

  app.post("/api/lab/sessions", async (req: AuthedRequest, res) => {
    if (!labStudent(req, res)) return;
    const course = findCourse(req.body?.course_id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    if (db.lab_sessions.filter((s: any) => s.student_id === req.user.id && s.course_id === course.id).length >= 30) {
      return fail(res, 400, "Mỗi môn tối đa 30 phiên Lab. Hãy xóa bớt phiên cũ.");
    }
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");
    const kind = req.body?.kind;
    let text = "";
    let title = cap(req.body?.title, LAB_LIMITS.maxTitle);
    let pasted = 0;

    if (kind === "sample") {
      const s = LAB_SAMPLES.find((x) => x.id === req.body?.sample_id);
      if (!s) return fail(res, 400, "Không tìm thấy văn bản mẫu.");
      text = s.text;
      title = title || s.title;
    } else if (kind === "own") {
      text = String(req.body?.text ?? "").replace(/\r\n/g, "\n").trim();
      pasted = clampInt(req.body?.pasted_chars);
      title = title || "Bài nháp của tôi";
    } else if (kind === "ai") {
      const topic = cap(req.body?.topic, LAB_LIMITS.maxTopic);
      if (topic.length < 5) return fail(res, 400, "Hãy nhập chủ đề (ít nhất 5 ký tự).");
      try {
        const out = await aiJson(
          `Viết MỘT đoạn văn nghị luận tiếng Việt khoảng 90-130 chữ về chủ đề dưới đây, giọng tự tin của một bài luận sinh viên, có ít nhất hai câu khẳng định mạnh. Chỉ trả đoạn văn, không tiêu đề.\n\nChủ đề: ${scrub(
            topic,
            whoIs(req.user.id)
          )}`,
          { text: STR },
          ["text"],
          0.8,
          { tier: "fast", task: "lab_generate", organization_id: course.organization_id, course_id: course.id, student_id: req.user.id }
        );
        text = cap(out.text, LAB_LIMITS.maxText);
        title = title || topic.slice(0, LAB_LIMITS.maxTitle);
      } catch (e: any) {
        console.error("Lab ai text error:", e?.message || e);
        return fail(res, 502, "Trợ lý AI tạm thời không viết được đoạn văn. Hãy thử lại.");
      }
    } else {
      return fail(res, 400, "Nguồn văn bản không hợp lệ.");
    }

    if (text.length < LAB_LIMITS.minText) return fail(res, 400, `Văn bản cần ít nhất ${LAB_LIMITS.minText} ký tự.`);
    if (text.length > LAB_LIMITS.maxText) return fail(res, 400, `Văn bản tối đa ${LAB_LIMITS.maxText.toLocaleString("vi-VN")} ký tự.`);
    const s = {
      id: uid("lab"),
      organization_id: course.organization_id || req.user.organization_id || "org_demo_uni",
      student_id: req.user.id,
      course_id: course.id,
      title,
      kind,
      text,
      pasted_chars: pasted,
      events: [] as any[],
      created_at: nowIso(),
    };
    db.lab_sessions.push(s);
    labSave(s);
    res.json({ success: true, data: s });
  });

  app.get("/api/lab/sessions/:id", (req: AuthedRequest, res) => {
    const s = db.lab_sessions.find((x: any) => x.id === req.params.id);
    if (!s) return fail(res, 404, "Không tìm thấy phiên Lab này.");
    const course = findCourse(s.course_id);
    const ok = s.student_id === req.user.id || (course && (req.user.role === "admin" || (req.user.role === "teacher" && isOwner(course, req.user))));
    if (!ok) return fail(res, 403, "Bạn không có quyền xem phiên này.");
    res.json({ success: true, data: s });
  });

  app.delete("/api/lab/sessions/:id", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên xóa được phiên Lab của mình.");
    const s = labOwn(req, res);
    if (!s) return;
    db.lab_sessions = db.lab_sessions.filter((x: any) => x.id !== s.id);
    res.json({ success: true, data: { id: s.id } });
  });

  app.post("/api/lab/sessions/:id/lens", async (req: AuthedRequest, res) => {
    if (!labStudent(req, res)) return;
    const s = labOwn(req, res);
    if (!s) return;
    const course = findCourse(s.course_id);
    if (!course) return fail(res, 404, "Môn học không còn tồn tại.");
    if (s.events.some((e: any) => !e.action)) return fail(res, 409, "Hãy đối chất với góc nhìn đang mở trước khi bôi đen đoạn khác.");
    const start = Math.round(Number(req.body?.start));
    const end = Math.round(Number(req.body?.end));
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > s.text.length || start >= end) {
      return fail(res, 400, "Vùng chọn không hợp lệ.");
    }
    const selText = s.text.slice(start, end);
    if (selText.trim().length < LAB_LIMITS.minSel) return fail(res, 400, `Hãy bôi đen một câu hoặc đoạn dài ít nhất ${LAB_LIMITS.minSel} ký tự.`);
    if (selText.length > LAB_LIMITS.maxSel) return fail(res, 400, `Đoạn chọn tối đa ${LAB_LIMITS.maxSel.toLocaleString("vi-VN")} ký tự.`);
    if (s.events.some((e: any) => start < e.selection.end && end > e.selection.start)) return fail(res, 409, "Đoạn này trùng với một đoạn bạn đã đối chất.");
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");

    const passage = scrub(selText, whoIs(req.user.id));
    const context = scrub(s.text, whoIs(req.user.id)).slice(0, 6000);
    const aiCtx = { tier: "fast" as const, task: "lab_lens", organization_id: course.organization_id, course_id: course.id, student_id: req.user.id };

    try {
      const cls = await aiJson(
        `Phân loại ĐOẠN ĐƯỢC CHỌN theo bản chất của nó.
- "tranh_luan": ý kiến, giá trị, cách tiếp cận, dự đoán.
- "su_kien": khẳng định sự kiện, số liệu hoặc định nghĩa có thể kiểm chứng.
- "khong_ro": quá mơ hồ hoặc quá ngắn.
Trả JSON {mode, reason}.

ĐOẠN ĐƯỢC CHỌN:
${passage}`,
        { mode: STR, reason: STR },
        ["mode", "reason"],
        0.2,
        aiCtx
      );
      const mode: "tranh_luan" | "su_kien" | "khong_ro" = ["tranh_luan", "su_kien", "khong_ro"].includes(cls.mode) ? cls.mode : "khong_ro";
      if (mode === "khong_ro") {
        return res.json({ success: true, data: { event: null, clarify: "Mình chưa rõ đoạn này đang khẳng định điều gì. Bạn thử bôi đen một câu khẳng định cụ thể hơn nhé.", session: s } });
      }
      const ev: any = { id: uid("ev"), selection: { start, end, text: selText }, mode, reason: cap(cls.reason, 300), counterviews: [], ts: nowIso() };

      if (mode === "tranh_luan") {
        const passages = pickPassages(course.materials || [], passage, 3500, 3);
        const mats = passages.length ? passages.map((p) => `[${p.name}]\n${p.text}`).join("\n---\n") : "(Lớp này chưa có tài liệu phù hợp. Để source_ref trống.)";
        const out = await aiJson(
          `Bạn giúp một sinh viên nhìn lại MỘT đoạn trong văn bản từ góc khác. KHÔNG viết lại văn bản. Hãy đưa 1 đến 2 góc nhìn KHÁC nhắm thẳng vào đoạn được chọn.
Mỗi góc nhìn có: kind (phan_bien | he_qua_dai_han | gia_dinh_ngam), stance (một câu), argument (2-3 câu tiếng Việt), source_ref (tên tài liệu trong ngoặc vuông nếu dùng, không thì để trống). KHÔNG đưa đường link, KHÔNG bịa nguồn.

TÀI LIỆU CỦA LỚP:
${mats}

TOÀN VĂN:
${context}

ĐOẠN ĐƯỢC CHỌN:
${passage}`,
          {
            counterviews: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { kind: STR, stance: STR, argument: STR, source_ref: STR },
                required: ["kind", "stance", "argument", "source_ref"],
              },
            },
          },
          ["counterviews"],
          0.6,
          aiCtx
        );
        ev.counterviews = (Array.isArray(out.counterviews) ? out.counterviews : [])
          .slice(0, 2)
          .map((v: any) => {
            const ref = cap(v.source_ref, 120).toLowerCase();
            const hit = ref && passages.find((p) => p.name.toLowerCase() === ref);
            const kind = (LAB_KINDS as readonly string[]).includes(v.kind) ? v.kind : "phan_bien";
            return { kind, stance: cap(v.stance, 200), argument: cap(v.argument, 700), source: hit ? { title: hit.name, verified: true } : null };
          })
          .filter((v: any) => v.stance && v.argument);
        if (!ev.counterviews.length) throw new Error("AI chưa đưa được góc nhìn nào.");
      } else {
        const out = await aiJson(
          `Đoạn sau khẳng định điều có thể kiểm chứng. Nêu: claim_to_check (1 câu) và how_to_check (2-3 gợi ý cách tìm bằng chứng). Tiếng Việt.\n\nĐOẠN ĐƯỢC CHỌN:\n${passage}`,
          { claim_to_check: STR, how_to_check: { type: Type.ARRAY, items: STR } },
          ["claim_to_check", "how_to_check"],
          0.4,
          aiCtx
        );
        ev.verify = {
          claim_to_check: cap(out.claim_to_check, 300),
          how_to_check: (Array.isArray(out.how_to_check) ? out.how_to_check : []).slice(0, 3).map((x: any) => cap(x, 250)).filter(Boolean),
        };
      }
      s.events.push(ev);
      labSave(s);
      res.json({ success: true, data: { event: ev, session: s } });
    } catch (err: any) {
      console.error("Lab lens error:", err?.message || err);
      fail(res, 502, "Trợ lý AI tạm thời không phản hồi được. Hãy thử lại.");
    }
  });

  app.post("/api/lab/sessions/:id/respond", (req: AuthedRequest, res) => {
    if (!labStudent(req, res)) return;
    const s = labOwn(req, res);
    if (!s) return;
    const ev = s.events.find((e: any) => e.id === req.body?.event_id);
    if (!ev) return fail(res, 404, "Không tìm thấy đoạn này.");
    if (ev.action) return fail(res, 409, "Bạn đã đối chất đoạn này rồi.");
    const action = req.body?.action;
    if (action !== "defend" && action !== "adjust") return fail(res, 400, "Hãy chọn Bảo vệ luận điểm hoặc Điều chỉnh câu gốc.");
    if (clampInt(req.body?.pasted) > 0) return fail(res, 400, PASTE_MSG);
    if (action === "defend") {
      const t = cap(req.body?.text, 2000);
      if (t.length < LAB_LIMITS.minRebut) return fail(res, 400, `Hãy viết 1-2 câu phản bác (ít nhất ${LAB_LIMITS.minRebut} ký tự).`);
      ev.defense = { text: t, typed: clampInt(req.body?.typed), ts: nowIso() };
    } else {
      const after = cap(req.body?.after_text, LAB_LIMITS.maxAfter);
      if (after.length < LAB_LIMITS.minAfter) return fail(res, 400, "Đoạn sau khi sửa quá ngắn.");
      const sim = Math.round(wordSimilarity(ev.selection.text, after) * 100) / 100;
      if (sim >= 0.97) return fail(res, 400, "Bạn chưa thay đổi gì ở đoạn này. Hãy sửa cho chặt chẽ, đa chiều hơn.");
      ev.rewrite = { before: ev.selection.text, after, similarity: sim, typed: clampInt(req.body?.typed), deleted: clampInt(req.body?.deleted), rewritten_from_scratch: sim < 0.35, ts: nowIso() };
    }
    ev.action = action;
    labSave(s);
    res.json({ success: true, data: { event: ev, session: s } });
  });

  app.get("/api/courses/:id/lab", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!(req.user.role === "admin" || (req.user.role === "teacher" && isOwner(course, req.user)))) {
      return fail(res, 403, "Chỉ giảng viên phụ trách mới xem được Phòng Lab của lớp.");
    }
    const list = db.lab_sessions
      .filter((s: any) => s.course_id === course.id)
      .map((s: any) => ({ ...s, student_name: db.users.find((u: any) => u.id === s.student_id)?.name || "Sinh viên" }))
      .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
    res.json({ success: true, data: list });
  });
}
