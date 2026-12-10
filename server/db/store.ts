import crypto from "crypto";
import express from "express";
import pg from "pg";
import { SUPABASE_SCHEMA_SQL, getSupabaseClient, isSupabaseConfigured } from "../../src/lib/supabase-service.ts";
import { generateDemoData, DEMO_PREFIX } from "../../src/lib/demoData.ts";
import type { AiCostRecord, DB, LeadRecord, OrganizationRecord } from "../types.ts";
import type { GateInfo } from "../../src/lib/gate.ts";
import { readToken, reqStore, track } from "../middleware/auth.ts";

export const nowIso = () => new Date().toISOString();
export const uid = (p: string) => `${p}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

function localHashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`;
}

export const DEFAULT_SETTINGS = {
  allow_registration: true,
  teacher_self_register: true,
  retention_days: 0,
  permissions: {
    teacher: { create_course: true, manage_assignments: true, grade: true, manage_members: true },
    student: { join_course: true, use_ai_chat: true, submit: true },
  } as Record<string, Record<string, boolean>>,
};

export const COURSE_COLORS = [
  "from-indigo-500 to-violet-600",
  "from-sky-500 to-blue-600",
  "from-emerald-500 to-teal-600",
  "from-rose-500 to-pink-600",
  "from-amber-500 to-orange-600",
  "from-fuchsia-500 to-purple-600",
];

const DEMO_ORG_ID = "org_demo_uni";
const DEMO_PLG_ORG_ID = "org_plg_trial";

function buildInitialDb(): DB {
  const now = Date.now();
  const base: DB = {
    organizations: [
      {
        id: DEMO_ORG_ID,
        name: "Đại học Tư thục Demo — Khoa Kinh tế & CNTT",
        plan: "school_license",
        max_courses: 50,
        max_students: 2000,
        domain: "edu.vn",
        created_at: new Date(now - 60 * 86400000).toISOString(),
      },
      {
        id: DEMO_PLG_ORG_ID,
        name: "Không gian Giảng viên Dùng thử (PLG)",
        plan: "plg_free",
        max_courses: 2,
        max_students: 80,
        created_at: new Date(now - 10 * 86400000).toISOString(),
      },
    ],
    lab_sessions: [],
    notifications: [],
    audit_logs: [],
    ai_cost_logs: [],
    leads: [
      {
        id: "lead_seed_1",
        organization_name: "Đại học Kinh tế — Khoa Quản trị Kinh doanh",
        contact_name: "PGS.TS. Lê Minh Tuấn",
        email: "tuan.le@ueh-demo.edu.vn",
        phone: "0908123456",
        role: "Trưởng Bộ môn",
        estimated_students: 450,
        status: "pilot",
        source: "landing_modal",
        note: "Đang chạy thí điểm 4 tuần cho 6 lớp Quản trị Chiến lược & Đạo đức Kinh doanh.",
        created_at: new Date(now - 5 * 86400000).toISOString(),
        updated_at: new Date(now - 1 * 86400000).toISOString(),
      },
      {
        id: "lead_seed_2",
        organization_name: "Đại học Công nghệ Quốc tế — Khoa CNTT",
        contact_name: "TS. Hoàng Thu Trang",
        email: "trang.hoang@itu-demo.edu.vn",
        phone: "0912345678",
        role: "Phó Trưởng Khoa",
        estimated_students: 800,
        status: "new",
        source: "landing_modal",
        note: "Quan tâm gói School License tích hợp SSO @edu.vn cho học kỳ tới.",
        created_at: new Date(now - 18 * 3600000).toISOString(),
        updated_at: new Date(now - 18 * 3600000).toISOString(),
      },
    ],
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    users: [
      {
        id: "u_admin_1",
        organization_id: DEMO_ORG_ID,
        name: "Quản trị viên TraceEdu",
        email: "admin@trace.edu.vn",
        role: "admin",
        avatar: "",
        pwd: localHashPassword(process.env.ADMIN_PASSWORD || "123456"),
        active: true,
      },
      {
        id: "u_teacher_1",
        organization_id: DEMO_ORG_ID,
        name: "TS. Nguyễn Văn Hùng",
        email: "hung.nguyen@edu.vn",
        role: "teacher",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
        phone: "0912 345 678",
        class_name: "Khoa CNTT · Bộ môn Hệ thống Thông tin",
        school: "Đại học Kinh tế Quốc dân",
        pwd: localHashPassword("123456"),
        active: true,
      },
      {
        id: "u_teacher_2",
        organization_id: DEMO_PLG_ORG_ID,
        name: "ThS. Trần Minh Khoa",
        email: "khoa.tran@edu.vn",
        role: "teacher",
        avatar: "",
        pwd: localHashPassword("123456"),
        active: true,
      },
      {
        id: "u_student_1",
        organization_id: DEMO_ORG_ID,
        name: "Lã Uyển Nhi",
        email: "la.uyennhi@student.edu.vn",
        role: "student",
        avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
        phone: "0987 654 321",
        class_name: "K65-CNTT2",
        school: "Đại học Kinh tế Quốc dân",
        pwd: localHashPassword("123456"),
        active: true,
      },
      {
        id: "u_student_2",
        organization_id: DEMO_ORG_ID,
        name: "Phạm Quốc Bảo",
        email: "quocbao.pham@student.edu.vn",
        role: "student",
        avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80",
        pwd: localHashPassword("123456"),
        active: true,
      },
    ],
    courses: [
      {
        id: "c_1",
        organization_id: DEMO_ORG_ID,
        name: "Lập Trình & Tư Duy AI",
        code: "CS101",
        teacher_id: "u_teacher_1",
        teacher_name: "TS. Nguyễn Văn Hùng",
        semester: "Học kỳ I (2026-2027)",
        description: "Học cách đặt câu hỏi, phân tích giải thuật và phản biện cùng Trợ lý AI để làm chủ tri thức.",
        invite_code: "AI2026",
        accent_color: COURSE_COLORS[0],
        created_at: new Date(now - 30 * 86400000).toISOString(),
      },
      {
        id: "c_2",
        organization_id: DEMO_ORG_ID,
        name: "Đạo Đức AI & Xã Hội",
        code: "ETH201",
        teacher_id: "u_teacher_1",
        teacher_name: "TS. Nguyễn Văn Hùng",
        semester: "Học kỳ I (2026-2027)",
        description: "Đánh giá tác động của AI trong đời sống, thiên vị dữ liệu và phản biện tình huống kinh tế – xã hội.",
        invite_code: "ETH999",
        accent_color: COURSE_COLORS[1],
        created_at: new Date(now - 20 * 86400000).toISOString(),
      },
      {
        id: "c_3",
        organization_id: DEMO_ORG_ID,
        name: "Phân Tích Tình Huống Kinh Doanh",
        code: "BUS301",
        teacher_id: "u_teacher_1",
        teacher_name: "TS. Nguyễn Văn Hùng",
        semester: "Học kỳ I (2026-2027)",
        description: "Thực hành báo cáo nhóm, case study doanh nghiệp và phản biện giả định cùng AI.",
        invite_code: "BUS301",
        accent_color: COURSE_COLORS[2],
        created_at: new Date(now - 15 * 86400000).toISOString(),
      },
    ],
    course_members: [
      { course_id: "c_1", organization_id: DEMO_ORG_ID, student_id: "u_student_1", student_name: "Lã Uyển Nhi", student_email: "la.uyennhi@student.edu.vn", joined_at: new Date().toISOString() },
      { course_id: "c_1", organization_id: DEMO_ORG_ID, student_id: "u_student_2", student_name: "Phạm Quốc Bảo", student_email: "quocbao.pham@student.edu.vn", joined_at: new Date().toISOString() },
      { course_id: "c_2", organization_id: DEMO_ORG_ID, student_id: "u_student_1", student_name: "Lã Uyển Nhi", student_email: "la.uyennhi@student.edu.vn", joined_at: new Date().toISOString() },
      { course_id: "c_3", organization_id: DEMO_ORG_ID, student_id: "u_student_1", student_name: "Lã Uyển Nhi", student_email: "la.uyennhi@student.edu.vn", joined_at: new Date().toISOString() },
    ],
    assignments: [
      {
        id: "a_1",
        organization_id: DEMO_ORG_ID,
        course_id: "c_1",
        preset: "essay",
        title: "Bài tập 1: Phân Tích Đạo Đức AI trong Lọc CV Tuyển Dụng",
        description: `Yêu cầu trọng tâm:\n1. Phân tích nguyên nhân khiến thuật toán AI lọc hồ sơ bị thiên vị giới tính.\n2. Trao đổi với Trợ lý AI ở Chế độ Socratic để tranh luận hai chỉ số: Demographic Parity vs Equalized Odds.\n3. Vượt qua 3 câu hỏi đối chất ở chặng Are you sure? và tự tổng hợp góc nhìn cá nhân.`,
        rubric: "- Xác định vấn đề (15%) · Bằng chứng (20%) · Lập luận (20%)\n- Đa góc nhìn (15%) · Tư duy độc lập (15%) · Dùng AI có trách nhiệm (15%)",
        due_date: new Date(now + 3 * 86400000).toISOString(),
        attachments: [],
        submission_mode: "both",
        ai_submode: "socratic",
        allow_late: true,
        friction: "required",
        friction_prompts: [
          "Theo bạn, vì sao dữ liệu tuyển dụng quá khứ lại tạo ra thiên lệch giới tính?",
          "Bạn nghiêng về chỉ số công bằng nào (Demographic Parity hay Equalized Odds)?",
          "Điểm nào trong lập luận bạn muốn kiểm chứng thêm?",
        ],
        answer_gate: "required",
        gate_questions: [
          "Theo bạn, sự đánh đổi lớn nhất giữa Demographic Parity và Equalized Odds là gì?",
          "Nếu áp dụng cho doanh nghiệp Việt Nam, bạn cần kiểm tra dữ liệu nào đầu tiên?",
        ],
        paste_mode: "track",
        live_coach: true,
        stages: { are_you_sure: { enabled: true, required: true, turns: 3, time_limit_sec: 120 } },
        created_at: new Date(now - 5 * 86400000).toISOString(),
      },
      {
        id: "a_2",
        organization_id: DEMO_ORG_ID,
        course_id: "c_1",
        preset: "coding",
        title: "Bài tập 2: Tối Ưu Hàm Mất Mát (Loss Function) trong Mạng Nơ-ron",
        description: "So sánh Cross-Entropy Loss và MSE cho bài toán Phân loại. Giải thích hiện tượng Triệt tiêu Đạo hàm (Vanishing Gradient).",
        rubric: "- Xác định vấn đề & giải thuật · Bằng chứng toán học · Phản biện giới hạn mô hình (Thang 0–10)",
        due_date: new Date(now + 7 * 86400000).toISOString(),
        attachments: [],
        submission_mode: "ai_chat_only",
        ai_submode: "socratic",
        allow_late: true,
        friction: "required",
        friction_prompts: [
          "Bạn dự đoán hàm mất mát nào hội tụ tốt hơn cho bài toán phân loại nhị phân?",
          "Điều gì xảy ra với đạo hàm khi đầu ra sigmoid tiến gần 0 hoặc 1?",
        ],
        answer_gate: "required",
        gate_questions: ["Vì sao MSE tạo ra vùng phẳng trên bề mặt tối ưu của hàm Sigmoid?"],
        paste_mode: "track",
        live_coach: true,
        stages: { are_you_sure: { enabled: true, required: true, turns: 3, time_limit_sec: 120 } },
        created_at: new Date(now - 2 * 86400000).toISOString(),
      },
      {
        id: "a_3",
        organization_id: DEMO_ORG_ID,
        course_id: "c_2",
        preset: "case_study",
        title: "Tình huống Giữa kỳ: Trách nhiệm Pháp lý của Hệ thống Chấm điểm Tự động",
        description: "Phân tích trường hợp một ngân hàng dùng AI chấm điểm tín dụng từ chối nhầm nhóm khách hàng nông thôn.",
        rubric: "Rubric 6 tiêu chí tư duy phản biện (thang 0–10).",
        due_date: new Date(now + 5 * 86400000).toISOString(),
        attachments: [],
        submission_mode: "both",
        ai_submode: "socratic",
        allow_late: true,
        friction: "required",
        friction_prompts: [
          "Bên nào chịu trách nhiệm chính khi mô hình sai lệch?",
          "Bạn đề xuất tiêu chí minh bạch tối thiểu nào cho khách hàng bị từ chối?",
        ],
        answer_gate: "required",
        gate_questions: ["Làm sao kiểm toán sự thiên lệch gián tiếp qua mã vùng địa lý?"],
        paste_mode: "track",
        live_coach: true,
        stages: { are_you_sure: { enabled: true, required: true, turns: 3, time_limit_sec: 120 } },
        created_at: new Date(now - 4 * 86400000).toISOString(),
      },
    ],
    submissions: [
      {
        id: "sub_1",
        organization_id: DEMO_ORG_ID,
        assignment_id: "a_1",
        student_id: "u_student_1",
        student_name: "Lã Uyển Nhi",
        student_email: "la.uyennhi@student.edu.vn",
        student_avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
        submitted_at: new Date(now - 1 * 86400000).toISOString(),
        submitted_files: [],
        submitted_text:
          "Em chỉ ra nguyên nhân thiên vị là do tập dữ liệu huấn luyện lịch sử 10 năm trước có tỷ lệ nam giới vượt trội. Để xử lý, em chọn Equalized Odds vì nó đảm bảo tỷ lệ Dương tính Giả (FPR) công bằng giữa các nhóm.",
        chat_session_id: "cs_1",
        status: "submitted",
        grade: 9.0,
        feedback: "Lập luận chặt chẽ, biết chất vấn lại AI về sự đánh đổi giữa các chỉ số công bằng.",
        graded_at: new Date(now - 12 * 3600000).toISOString(),
        grade_history: [
          { at: new Date(now - 12 * 3600000).toISOString(), actor_name: "TS. Nguyễn Văn Hùng", new_grade: 9.0, reason: "Chấm lần đầu" },
        ],
        eval_status: "ok",
        process_score: 9.1,
        telemetry: {
          tab_switches: 1,
          blur_duration_ms: 4200,
          pasted_chars: 0,
          style_jump_score: 18,
          ays_overtime_count: 0,
          avg_ays_response_sec: 44,
          injection_attempts: 0,
          flags: [],
        },
        ai_cost: {
          total_cost_vnd: 2180,
          total_cost_usd: 0.085,
          input_tokens: 4800,
          output_tokens: 1450,
          tier1_calls: 4,
          tier2_calls: 1,
        },
        process_score_result: {
          process_score: 9.1,
          tieu_chi: {
            xac_dinh_van_de: 9.2,
            bang_chung: 8.8,
            lap_luan: 9.3,
            da_goc_nhin: 9.0,
            tu_duy_doc_lap: 9.2,
            dung_ai_co_trach_nhiem: 9.1,
          },
          noi_dung_ngoai_luong: null,
          nhan_xet_ngan:
            "Sinh viên thể hiện tư duy phản biện xuất sắc, tự nêu lập luận ở Think First và chủ động chất vấn sự đánh đổi toán học giữa Demographic Parity và Equalized Odds.",
          summary_90s:
            "90s Đọc nhanh: Uyển Nhi không nhờ AI làm hộ (0 ký tự dán, 1 lần rời tab nhẹ). Ở Co-Think, em chất vấn lỗ hổng của Demographic Parity khi tỷ lệ nền khác nhau; ở Are you sure?, phản hồi đúng trọng tâm trong ~44s.",
          attention_flags: [],
          highlight_segments: [
            {
              doan_van_ban: "Tại sao Demographic Parity lại có thể gây thiệt thòi cho ứng viên xuất sắc nếu tỷ lệ nền không đồng đều?",
              mau: "xanh",
              ly_do: "Câu hỏi phản biện sắc bén, xoáy sâu vào toán học của chỉ số công bằng.",
              stage: "co_think",
            },
            {
              doan_van_ban: "Cho mình xin công thức tóm tắt để áp dụng luôn được không?",
              mau: "vang",
              ly_do: "Muốn lấy công thức nhanh nhưng ngay sau đó đã tự suy luận áp dụng.",
              stage: "co_think",
            },
          ],
        },
      },
    ],
    chat_sessions: [
      {
        id: "cs_1",
        organization_id: DEMO_ORG_ID,
        submission_id: "sub_1",
        assignment_id: "a_1",
        student_id: "u_student_1",
        intent: {
          answers: [
            { q: "Theo bạn, vì sao dữ liệu tuyển dụng quá khứ lại tạo ra thiên lệch giới tính?", a: "Vì dữ liệu lịch sử phản ánh tỷ lệ tuyển dụng cũ vốn thiên về một nhóm giới tính." },
            { q: "Bạn nghiêng về chỉ số công bằng nào?", a: "Em nghiêng về Equalized Odds để cân bằng cả TPR lẫn FPR." },
          ],
          skipped: false,
          at: new Date(now - 2 * 86400000).toISOString(),
        },
        messages: [
          {
            id: "m_0",
            role: "user",
            kind: "intent",
            content: "**Ý ban đầu của em (Think First)**\n- Dữ liệu tuyển dụng cũ thiên lệch nên mô hình học lại thiên lệch đó.\n- Nên cân nhắc Equalized Odds thay vì ép tỷ lệ chọn như nhau.",
            timestamp: new Date(now - 2 * 86400000).toISOString(),
          },
          {
            id: "m_1",
            role: "user",
            stage: "co_think",
            content: "Tại sao Demographic Parity lại có thể gây thiệt thòi cho ứng viên xuất sắc nếu tỷ lệ nền không đồng đều?",
            timestamp: new Date(now - 36 * 3600000).toISOString(),
          },
          {
            id: "m_2",
            role: "model",
            stage: "co_think",
            content: "Nhận xét rất trúng trọng tâm! Khi base rate giữa hai nhóm khác nhau, việc ép tỷ lệ dương tính bằng nhau buộc ngưỡng cắt phải lệch đi.",
            timestamp: new Date(now - 35 * 3600000).toISOString(),
          },
          {
            id: "m_3",
            role: "user",
            stage: "co_think",
            content: "Cho mình xin công thức tóm tắt để áp dụng luôn được không? Em hiểu là Equalized Odds yêu cầu cùng FPR và TPR.",
            timestamp: new Date(now - 34 * 3600000).toISOString(),
          },
          {
            id: "m_4",
            role: "model",
            stage: "co_think",
            content: "Đúng hướng rồi. Em thử kiểm tra xem chi phí để đạt Equalized Odds khi dữ liệu mất cân bằng sẽ ảnh hưởng thế nào tới độ chính xác tổng thể?",
            timestamp: new Date(now - 33 * 3600000).toISOString(),
          },
          {
            id: "m_5",
            role: "user",
            stage: "co_think",
            content: "Em kiểm chứng theo tài liệu định lý bất khả thi (Chouldechova): không thể đồng thời thỏa cả ba tiêu chí công bằng khi tỷ lệ nền chênh lệch.",
            timestamp: new Date(now - 30 * 3600000).toISOString(),
          },
        ],
      },
    ],
  };

  // Seed representative Unit Economics AI cost logs (~2,200 VND per student)
  base.ai_cost_logs.push(
    {
      id: "cost_seed_1",
      organization_id: DEMO_ORG_ID,
      course_id: "c_1",
      assignment_id: "a_1",
      submission_id: "sub_1",
      student_id: "u_student_1",
      tier: "fast",
      model: "gemini-2.5-flash-lite",
      task: "co_think_chat",
      input_tokens: 3100,
      output_tokens: 820,
      cost_usd: 0.000638,
      cost_vnd: 16,
      created_at: new Date(now - 30 * 3600000).toISOString(),
    },
    {
      id: "cost_seed_2",
      organization_id: DEMO_ORG_ID,
      course_id: "c_1",
      assignment_id: "a_1",
      submission_id: "sub_1",
      student_id: "u_student_1",
      tier: "pro",
      model: "gemini-2.5-pro",
      task: "final_rubric_eval",
      input_tokens: 1700,
      output_tokens: 630,
      cost_usd: 0.008425,
      cost_vnd: 215,
      created_at: new Date(now - 24 * 3600000).toISOString(),
    }
  );

  return base;
}

const initialDb: DB = buildInitialDb();

export function appendDemoData(target: DB, now = Date.now()) {
  if (target.users.some((u: any) => String(u.id).startsWith(DEMO_PREFIX))) return null;
  const courseId = "c_1";
  const d = generateDemoData({
    hash: localHashPassword("123456"),
    now,
    teacherId: "u_teacher_1",
    courseId,
    existing: {
      assignmentIds: target.assignments.filter((a: any) => a.course_id === courseId && a.submission_mode !== "file_only").map((a: any) => a.id),
      submissionKeys: new Set(target.submissions.map((x: any) => `${x.assignment_id}:${x.student_id}`)),
    },
  });
  for (const u of d.users) u.organization_id = DEMO_ORG_ID;
  for (const m of d.course_members) m.organization_id = DEMO_ORG_ID;
  for (const a of d.assignments) a.organization_id = DEMO_ORG_ID;
  for (const s of d.submissions) s.organization_id = DEMO_ORG_ID;
  for (const c of d.chat_sessions) c.organization_id = DEMO_ORG_ID;
  target.users.push(...d.users);
  target.course_members.push(...d.course_members);
  target.assignments.unshift(...d.assignments);
  target.submissions.push(...d.submissions);
  target.chat_sessions.push(...d.chat_sessions);
  return d;
}

if (process.env.SEED_DEMO_SCALE !== "small") appendDemoData(initialDb);

export let db: DB = JSON.parse(JSON.stringify(initialDb));

export function ensureSeedCredentials() {
  for (const seed of initialDb.users as any[]) {
    const u = db.users.find((x: any) => x.id === seed.id);
    if (u && !u.pwd) u.pwd = seed.pwd;
    if (!u && seed.role === "admin") db.users.push(JSON.parse(JSON.stringify(seed)));
  }
  if (!db.organizations?.length) db.organizations = JSON.parse(JSON.stringify(initialDb.organizations));
  if (!db.ai_cost_logs) db.ai_cost_logs = [];
  if (!db.leads) db.leads = JSON.parse(JSON.stringify(initialDb.leads));
  db.settings = {
    ...DEFAULT_SETTINGS,
    ...(db.settings || {}),
    permissions: { ...DEFAULT_SETTINGS.permissions, ...((db.settings || {}).permissions || {}) },
  };
}

// ---------------------------------------------------------------------------
// Supabase Multi-Tenant Sync (Vercel Serverless Multi-Instance Ready)
// ---------------------------------------------------------------------------
let syncCursor = 0;
export let lastSyncAt = 0;
let initialLoad: Promise<void> | null = null;
export let supabaseLoaded = false;
export let lastSupabaseError: string | null = null;
export let supabaseUnreachableUntil = 0;
let refreshing: Promise<void> | null = null;
const SYNC_TTL_MS = 4000;
const SUPABASE_BACKOFF_MS = 30000;

const DOC_COLLECTIONS = [
  "organizations",
  "users",
  "courses",
  "course_members",
  "assignments",
  "submissions",
  "chat_sessions",
  "lab_sessions",
  "notifications",
  "audit_logs",
  "ai_cost_logs",
  "leads",
] as const;

export const docKey = (collection: string, d: any) =>
  collection === "course_members" ? `${d.course_id}_${d.student_id}` : d.id;

let pgMigrateStarted = false;

export async function autoMigratePostgresSchema(): Promise<void> {
  if (pgMigrateStarted) return;
  const connStr = process.env.DATABASE_URL?.trim();
  if (!connStr) return;
  pgMigrateStarted = true;

  const { Client } = pg;
  let client: any = null;
  try {
    client = new Client({
      connectionString: connStr,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 6000,
    });
    await client.connect();
    await client.query(`ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS organization_id text NOT NULL DEFAULT 'org_demo_uni';`);
    await client.query(SUPABASE_SCHEMA_SQL);
    console.log("[Supabase] Auto-migrated PostgreSQL multi-tenant schema & RLS cleanly.");
  } catch (err: any) {
    console.warn("[Supabase] Non-fatal auto-migrate skipped:", err?.message || err);
  } finally {
    if (client) {
      try {
        await client.end();
      } catch {}
    }
  }
}

export async function saveDocumentInner(collectionName: string, docId: string, data: any) {
  if (Date.now() < supabaseUnreachableUntil) return;
  const snapshot = JSON.parse(JSON.stringify(data));
  const orgId = String(snapshot?.organization_id || DEMO_ORG_ID);
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    const { error } = await sb
      .from("documents")
      .upsert({ collection: collectionName, id: docId, organization_id: orgId, data: snapshot, deleted: false }, { onConflict: "collection,id" });
    if (error) {
      if (/organization_id/i.test(error.message || "")) {
        const retry = await sb
          .from("documents")
          .upsert({ collection: collectionName, id: docId, data: snapshot, deleted: false }, { onConflict: "collection,id" });
        if (retry.error) console.warn(`[Supabase] Legacy retry save ${collectionName}/${docId} failed:`, retry.error.message);
      } else {
        console.warn(`[Supabase] Save ${collectionName}/${docId} failed:`, error.message);
      }
    }

    if (collectionName === "organizations") {
      await sb.from("organizations").upsert({
        id: snapshot.id, name: snapshot.name, plan: snapshot.plan || "plg_free",
        max_courses: snapshot.max_courses ?? 2, max_students: snapshot.max_students ?? 80, domain: snapshot.domain || null,
      }, { onConflict: "id" });
    } else if (collectionName === "leads") {
      await sb.from("leads").upsert({
        id: snapshot.id,
        organization_name: snapshot.organization_name,
        contact_name: snapshot.contact_name || null,
        email: snapshot.email,
        phone: snapshot.phone || null,
        role: snapshot.role || null,
        estimated_students: snapshot.estimated_students ?? null,
        status: snapshot.status || "new",
        source: snapshot.source || "landing",
        note: snapshot.note || null,
        created_at: snapshot.created_at || nowIso(),
        updated_at: snapshot.updated_at || nowIso(),
      }, { onConflict: "id" });
    } else if (collectionName === "audit_logs") {
      await sb.from("audit_logs").upsert({
        id: snapshot.id, organization_id: orgId, actor_id: snapshot.actor_id, actor_name: snapshot.actor_name,
        action: snapshot.action, target: snapshot.target, detail: { text: snapshot.detail || "" }, created_at: snapshot.created_at,
      }, { onConflict: "id" });
    } else if (collectionName === "ai_cost_logs") {
      await sb.from("ai_cost_logs").upsert({
        id: snapshot.id, organization_id: orgId, course_id: snapshot.course_id || null, assignment_id: snapshot.assignment_id || null,
        submission_id: snapshot.submission_id || null, student_id: snapshot.student_id || null,
        tier: snapshot.tier, model: snapshot.model, task: snapshot.task,
        input_tokens: snapshot.input_tokens || 0, output_tokens: snapshot.output_tokens || 0,
        cost_usd: snapshot.cost_usd || 0, cost_vnd: snapshot.cost_vnd || 0, created_at: snapshot.created_at,
      }, { onConflict: "id" });
    }
  } catch (err: any) {
    console.error(`[Supabase] Error saving ${collectionName}/${docId}:`, err?.message || err);
  }
}

export const saveDocument = (collectionName: string, docId: string, data: any) => track(saveDocumentInner(collectionName, docId, data));

export function saveLead(lead: LeadRecord): Promise<void> {
  if (!db.leads) db.leads = [];
  const idx = db.leads.findIndex((x) => x.id === lead.id);
  if (idx >= 0) db.leads[idx] = lead;
  else db.leads.unshift(lead);
  return saveDocument("leads", lead.id, lead);
}

export function saveOrganization(org: OrganizationRecord): Promise<void> {
  const idx = db.organizations.findIndex((x) => x.id === org.id);
  if (idx >= 0) db.organizations[idx] = org;
  else db.organizations.push(org);
  return saveDocument("organizations", org.id, org);
}

export async function deleteDocumentInner(collectionName: string, docId: string) {
  if (Date.now() < supabaseUnreachableUntil) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    const { error } = await sb
      .from("documents")
      .upsert({ collection: collectionName, id: docId, organization_id: DEMO_ORG_ID, data: {}, deleted: true }, { onConflict: "collection,id" });
    if (error) {
      if (/organization_id/i.test(error.message || "")) {
        const retry = await sb
          .from("documents")
          .upsert({ collection: collectionName, id: docId, data: {}, deleted: true }, { onConflict: "collection,id" });
        if (retry.error) console.warn(`[Supabase] Legacy retry delete ${collectionName}/${docId} failed:`, retry.error.message);
      } else {
        console.warn(`[Supabase] Delete ${collectionName}/${docId} failed:`, error.message);
      }
    }
  } catch (err: any) {
    console.error(`[Supabase] Error deleting ${collectionName}/${docId}:`, err?.message || err);
  }
}

export const deleteDocument = (collectionName: string, docId: string) => track(deleteDocumentInner(collectionName, docId));

function emptyDb(): DB {
  return {
    organizations: [],
    users: [],
    courses: [],
    course_members: [],
    assignments: [],
    submissions: [],
    chat_sessions: [],
    lab_sessions: [],
    notifications: [],
    audit_logs: [],
    ai_cost_logs: [],
    leads: [],
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  };
}

function applyRow(row: { collection: string; id: string; data: any; deleted: boolean }) {
  if (row.collection === "settings") {
    if (!row.deleted) db.settings = row.data;
    return;
  }
  const arr = (db as any)[row.collection] as any[] | undefined;
  if (!arr) return;
  const idx = arr.findIndex((x) => docKey(row.collection, x) === row.id);
  if (row.deleted) {
    if (idx >= 0) arr.splice(idx, 1);
    return;
  }
  const incoming = row.data || {};
  if (idx >= 0) {
    const cur = arr[idx];
    if (row.collection === "users" && cur.last_seen && (!incoming.last_seen || cur.last_seen > incoming.last_seen)) incoming.last_seen = cur.last_seen;
    for (const k of Object.keys(cur)) delete cur[k];
    Object.assign(cur, incoming);
  } else {
    arr.push(incoming);
  }
}

export async function pullFromSupabase(full = false) {
  const sb = getSupabaseClient();
  if (!sb) return;
  const since = full || !syncCursor ? null : new Date(syncCursor - 3000).toISOString();
  const page = 1000;
  let from = 0;
  let maxTs = syncCursor;
  for (;;) {
    let q = sb.from("documents").select("collection,id,data,deleted,updated_at").order("updated_at", { ascending: true }).order("collection").order("id").range(from, from + page - 1);
    if (since) q = q.gte("updated_at", since);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    for (const r of data || []) {
      applyRow(r as any);
      const t = Date.parse((r as any).updated_at);
      if (t > maxTs) maxTs = t;
    }
    if (!data || data.length < page) break;
    from += page;
  }
  syncCursor = maxTs;

  // Also refresh dedicated relational tables (organizations, leads, recent audit_logs & ai_cost_logs) across Vercel instances
  try {
    const [orgsRes, leadsRes, auditRes, costRes] = await Promise.all([
      sb.from("organizations").select("id,name,plan,max_courses,max_students,domain,created_at"),
      sb.from("leads").select("id,organization_name,contact_name,email,phone,role,estimated_students,status,source,note,created_at,updated_at").order("created_at", { ascending: false }).limit(500),
      sb.from("audit_logs").select("id,organization_id,actor_id,actor_name,action,target,detail,created_at").order("created_at", { ascending: false }).limit(200),
      sb.from("ai_cost_logs").select("id,organization_id,course_id,assignment_id,submission_id,student_id,tier,model,task,input_tokens,output_tokens,cost_usd,cost_vnd,created_at").order("created_at", { ascending: false }).limit(500),
    ]);
    if (!orgsRes.error && orgsRes.data?.length) {
      for (const o of orgsRes.data) {
        const idx = db.organizations.findIndex((x) => x.id === o.id);
        const norm: OrganizationRecord = {
          id: o.id,
          name: o.name,
          plan: (o.plan as any) || "plg_free",
          max_courses: o.max_courses ?? 2,
          max_students: o.max_students ?? 80,
          ...(o.domain ? { domain: o.domain } : {}),
          created_at: o.created_at || nowIso(),
        };
        if (idx >= 0) db.organizations[idx] = { ...db.organizations[idx], ...norm };
        else db.organizations.push(norm);
      }
    }
    if (!leadsRes.error && leadsRes.data?.length) {
      for (const l of leadsRes.data) {
        const idx = db.leads.findIndex((x) => x.id === l.id);
        const norm: LeadRecord = {
          id: l.id,
          organization_name: l.organization_name,
          ...(l.contact_name ? { contact_name: l.contact_name } : {}),
          email: l.email,
          ...(l.phone ? { phone: l.phone } : {}),
          ...(l.role ? { role: l.role } : {}),
          ...(l.estimated_students !== null && l.estimated_students !== undefined ? { estimated_students: l.estimated_students } : {}),
          status: (l.status as any) || "new",
          ...(l.source ? { source: l.source } : {}),
          ...(l.note ? { note: l.note } : {}),
          created_at: l.created_at || nowIso(),
          updated_at: l.updated_at || nowIso(),
        };
        if (idx >= 0) db.leads[idx] = norm;
        else db.leads.push(norm);
      }
      db.leads.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    }
    if (!auditRes.error && auditRes.data?.length) {
      const seen = new Set(db.audit_logs.map((x: any) => x.id));
      for (const a of auditRes.data) {
        if (!seen.has(a.id)) {
          db.audit_logs.push({
            id: a.id,
            organization_id: a.organization_id,
            actor_id: a.actor_id,
            actor_name: a.actor_name,
            action: a.action,
            target: a.target,
            detail: typeof a.detail === "object" && a.detail !== null ? (a.detail as any).text ?? JSON.stringify(a.detail) : String(a.detail || ""),
            created_at: a.created_at,
          });
        }
      }
      db.audit_logs.sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)));
    }
    if (!costRes.error && costRes.data?.length) {
      const seen = new Set(db.ai_cost_logs.map((x) => x.id));
      for (const c of costRes.data) {
        if (!seen.has(c.id)) db.ai_cost_logs.push(c as any);
      }
      db.ai_cost_logs.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    }
  } catch (e: any) {
    console.warn("[Supabase] Relational sync note:", e?.message || e);
  }
}

export async function pushAllToSupabase(): Promise<Record<string, number>> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error("Chưa cấu hình Supabase.");
  const rows: any[] = [];
  const counts: Record<string, number> = {};
  for (const c of DOC_COLLECTIONS) {
    const list = ((db as any)[c] as any[]) || [];
    counts[c] = list.length;
    for (const d of list) {
      rows.push({
        collection: c,
        id: docKey(c, d),
        organization_id: String(d.organization_id || DEMO_ORG_ID),
        data: JSON.parse(JSON.stringify(d)),
        deleted: false,
      });
    }
  }
  rows.push({ collection: "settings", id: "global", organization_id: DEMO_ORG_ID, data: JSON.parse(JSON.stringify(db.settings)), deleted: false });
  for (let i = 0; i < rows.length; i += 100) {
    const batch = rows.slice(i, i + 100);
    const { error } = await sb.from("documents").upsert(batch, { onConflict: "collection,id" });
    if (error) {
      if (/organization_id/i.test(error.message || "")) {
        const legacyBatch = batch.map(({ organization_id, ...rest }) => rest);
        const retry = await sb.from("documents").upsert(legacyBatch, { onConflict: "collection,id" });
        if (retry.error) throw new Error(retry.error.message);
      } else {
        throw new Error(error.message);
      }
    }
  }
  return counts;
}

async function seedIfEmpty() {
  if (db.users.length > 0) return;
  const demo = process.env.SEED_DEMO_DATA !== "false";
  const seed: DB = JSON.parse(JSON.stringify(initialDb));
  const admin = seed.users.find((u) => u.role === "admin")!;
  if (process.env.ADMIN_PASSWORD) admin.pwd = localHashPassword(process.env.ADMIN_PASSWORD);
  db.organizations = seed.organizations;
  db.users = demo ? seed.users : [admin];
  if (demo) {
    db.courses = seed.courses;
    db.course_members = seed.course_members;
    db.assignments = seed.assignments;
    db.submissions = seed.submissions;
    db.chat_sessions = seed.chat_sessions;
    db.ai_cost_logs = seed.ai_cost_logs;
    db.leads = seed.leads;
  }
  await pushAllToSupabase();
  console.log(`[Supabase] Database initialized (${demo ? "demo data" : "admin only"}).`);
}

export async function loadFromSupabase() {
  void autoMigratePostgresSchema();
  const prevDb = db;
  db = emptyDb();
  syncCursor = 0;
  try {
    await pullFromSupabase(true);
    await seedIfEmpty();
    ensureSeedCredentials();
    supabaseLoaded = true;
    lastSupabaseError = null;
    supabaseUnreachableUntil = 0;
    lastSyncAt = Date.now();
    console.log(`[Supabase] Loaded ${db.organizations.length} orgs, ${db.users.length} users, ${db.courses.length} courses.`);
  } catch (err) {
    db = prevDb?.users?.length ? prevDb : JSON.parse(JSON.stringify(initialDb));
    ensureSeedCredentials();
    throw err;
  }
}

function needsFreshData(req: express.Request): boolean {
  const header = String(req.headers.authorization || "");
  if (header.startsWith("Bearer ")) {
    const uidVal = readToken(header.slice(7));
    if (uidVal && !db.users.some((u: any) => u.id === uidVal)) return true;
  }
  if ((req.path === "/auth/login" || req.path === "/auth/forgot-password" || req.path === "/auth/reset-password") && req.body?.email) {
    const email = String(req.body.email).trim().toLowerCase();
    if (!db.users.some((u: any) => u.email.toLowerCase() === email)) return true;
  }
  return false;
}

export async function ensureDbSynced(req: express.Request, _res: express.Response, next: express.NextFunction) {
  if (!isSupabaseConfigured()) return next();
  if (Date.now() < supabaseUnreachableUntil) return next();
  if (process.env.DATABASE_URL?.trim()) void autoMigratePostgresSchema();
  try {
    if (!supabaseLoaded) {
      if (!initialLoad) initialLoad = loadFromSupabase().finally(() => { if (!supabaseLoaded) initialLoad = null; });
      await initialLoad;
    } else if (needsFreshData(req) || Date.now() - lastSyncAt > SYNC_TTL_MS) {
      if (!refreshing) {
        refreshing = pullFromSupabase()
          .then(() => {
            lastSupabaseError = null;
          })
          .catch((e) => {
            lastSupabaseError = String(e?.cause?.message || e?.message || e).slice(0, 200);
            supabaseUnreachableUntil = Date.now() + SUPABASE_BACKOFF_MS;
            console.warn("[Supabase] Refresh failed, circuit-breaker active for 30s:", lastSupabaseError);
          })
          .finally(() => {
            lastSyncAt = Date.now();
            refreshing = null;
          });
      }
      await refreshing;
    }
  } catch (e: any) {
    const reason = String(e?.cause?.message || e?.message || e).slice(0, 200);
    lastSupabaseError = reason;
    supabaseUnreachableUntil = Date.now() + SUPABASE_BACKOFF_MS;
    if (!db.users?.length) {
      db = JSON.parse(JSON.stringify(initialDb));
      ensureSeedCredentials();
    }
    console.warn("[Supabase] Unreachable (paused or network error) — falling back to seeded store for 30s:", reason);
  }
  next();
}

export const syncMiddleware = ensureDbSynced;

export function attachPendingWait(req: express.Request, res: express.Response, next: express.NextFunction) {
  const store = { pending: [] as Promise<any>[] };
  const origEnd = res.end;
  (res as any).end = function (this: any, ...args: any[]) {
    const go = () => origEnd.apply(this, args as any);
    if (store.pending.length) Promise.allSettled([...store.pending]).then(go);
    else go();
    return this;
  };
  reqStore.run(store, next);
}

// ---------------------------------------------------------------------------
// Domain Lookup, Multi-Tenant PLG Quotas & Backup
// ---------------------------------------------------------------------------
export const findCourse = (id: string) => db.courses.find((c: any) => c.id === id);
export const isOwner = (course: any, user: any) => !!course && user?.role === "teacher" && course.teacher_id === user.id;
export const isMember = (courseId: string, user: any) => db.course_members.some((m: any) => m.course_id === courseId && m.student_id === user?.id);
export const canViewCourse = (course: any, user: any) => isOwner(course, user) || (user?.role === "student" && isMember(course.id, user));
export const gradedState = (s: any) => s.grade !== undefined && s.grade !== null;
export const isSubmitted = (s: any) => s.status === "submitted" || s.status === "late";
export const whoIs = (studentId?: string) => {
  const u = db.users.find((x: any) => x.id === studentId);
  return { name: u?.name, email: u?.email };
};

export function addNotification(userId: string, title: string, body: string, link?: string) {
  const n = { id: uid("n"), user_id: userId, title, body, link: link || "", read: false, created_at: nowIso() };
  db.notifications.unshift(n);
  if (db.notifications.length > 500) db.notifications.length = 500;
  saveDocument("notifications", n.id, n);
}

export function getOrgForUser(user: any): OrganizationRecord {
  const id = user?.organization_id || DEMO_ORG_ID;
  return (
    db.organizations.find((o) => o.id === id) || {
      id,
      name: "Không gian Giảng viên (PLG Free)",
      plan: "plg_free",
      max_courses: 2,
      max_students: 80,
      created_at: nowIso(),
    }
  );
}

export function planLabel(plan?: string): string {
  if (plan === "lecturer_pro") return "Giảng viên Pro";
  if (plan === "school_license") return "Khoa / Trường (School License)";
  return "Giảng viên Miễn phí (PLG)";
}

export function getTeacherQuota(teacher: any) {
  const org = getOrgForUser(teacher);
  const myCourses = db.courses.filter((c: any) => c.teacher_id === teacher.id);
  const myCourseIds = new Set(myCourses.map((c: any) => c.id));
  const uniqueStudents = new Set(db.course_members.filter((m: any) => myCourseIds.has(m.course_id)).map((m: any) => m.student_id));
  const defaultMaxCourses = org.plan === "school_license" ? 50 : org.plan === "lecturer_pro" ? 6 : 2;
  const defaultMaxStudents = org.plan === "school_license" ? 2000 : org.plan === "lecturer_pro" ? 300 : 80;
  return {
    plan: org.plan,
    courses_used: myCourses.length,
    courses_max: org.max_courses || defaultMaxCourses,
    students_used: uniqueStudents.size,
    students_max: org.max_students || defaultMaxStudents,
  };
}

export function checkTeacherCourseQuota(teacher: any): string | null {
  const q = getTeacherQuota(teacher);
  if (q.courses_used >= q.courses_max) {
    const hint = q.plan === "plg_free" ? "Hãy nâng cấp Gói Giảng viên Pro (199.000đ/tháng — 6 lớp) hoặc School License." : "Hãy nâng cấp School License hoặc lưu trữ bớt lớp cũ.";
    return `Gói ${planLabel(q.plan)} giới hạn tối đa ${q.courses_max} lớp. ${hint}`;
  }
  return null;
}

export function checkTeacherStudentQuota(course: any, incomingStudentCount = 1): string | null {
  const teacher = db.users.find((u: any) => u.id === course.teacher_id);
  if (!teacher) return null;
  const q = getTeacherQuota(teacher);
  if (q.students_used + incomingStudentCount > q.students_max) {
    const hint = q.plan === "plg_free" ? "Nâng cấp Gói Giảng viên Pro (300 SV) hoặc School License để mở rộng." : "Liên hệ để mở rộng School License.";
    return `Lớp đã đạt hạn mức ${q.students_max} sinh viên của gói ${planLabel(q.plan)}. ${hint}`;
  }
  return null;
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return code;
}

export function publicAssignment(a: any, _user: any) {
  return a;
}

export function publicChat(cs: any, user: any) {
  if (!cs || user?.role !== "student") return cs;
  return {
    ...cs,
    messages: cs.messages.map((m: any) => {
      const g: GateInfo | undefined = m.gate;
      if (!g) return m;
      if (g.state === "locked") {
        return {
          ...m,
          content: g.teaser,
          gate: {
            state: "locked",
            questions: g.questions,
            teaser: g.teaser,
            hidden_chars: Math.max(0, (g.draft?.length || 0) - (g.teaser?.length || 0)),
          },
        };
      }
      const { draft, ...rest } = g;
      return { ...m, gate: rest };
    }),
  };
}

export function courseWithCounts(course: any, user: any) {
  const courseAssignments = db.assignments.filter((a: any) => a.course_id === course.id);
  const openAssignments = courseAssignments.filter((a: any) => new Date(a.due_date) > new Date());
  const base: any = {
    ...course,
    materials: (course.materials || []).map((m: any) => ({ id: m.id, name: m.name, chars: String(m.text || "").length, added_at: m.added_at })),
    accent_color:
      !course.accent_color || /zinc|slate|gray/.test(course.accent_color)
        ? COURSE_COLORS[[...course.id].reduce((a: number, c: string) => a + c.charCodeAt(0), 0) % COURSE_COLORS.length]
        : course.accent_color,
    member_count: db.course_members.filter((m: any) => m.course_id === course.id).length,
    open_assignments_count: openAssignments.length,
    assignments_count: courseAssignments.length,
  };
  if (user.role !== "student") {
    const subs = db.submissions.filter((s: any) => courseAssignments.some((a: any) => a.id === s.assignment_id));
    base.ungraded_count = subs.filter((s: any) => isSubmitted(s) && !gradedState(s)).length;
  } else {
    delete base.invite_code;
    const mine = db.submissions.filter((s: any) => s.student_id === user.id && isSubmitted(s));
    base.todo_count = courseAssignments.filter((a: any) => !mine.some((s: any) => s.assignment_id === a.id) && new Date(a.due_date) > new Date()).length;
  }
  const mineDone = user.role === "student" ? db.submissions.filter((s: any) => s.student_id === user.id && isSubmitted(s)) : [];
  const next = courseAssignments
    .filter((a: any) => new Date(a.due_date) > new Date() && !mineDone.some((s: any) => s.assignment_id === a.id))
    .sort((a: any, b: any) => +new Date(a.due_date) - +new Date(b.due_date))[0];
  base.next_due = next ? { id: next.id, title: next.title, due_date: next.due_date } : null;
  return base;
}

export function deleteAssignmentCascade(assignmentId: string) {
  db.assignments = db.assignments.filter((a: any) => a.id !== assignmentId);
  deleteDocument("assignments", assignmentId);
  for (const s of db.submissions.filter((x: any) => x.assignment_id === assignmentId)) deleteDocument("submissions", s.id);
  db.submissions = db.submissions.filter((s: any) => s.assignment_id !== assignmentId);
  for (const cs of db.chat_sessions.filter((x: any) => x.assignment_id === assignmentId)) deleteDocument("chat_sessions", cs.id);
  db.chat_sessions = db.chat_sessions.filter((cs: any) => cs.assignment_id !== assignmentId);
}

export function deleteCourseCascade(courseId: string) {
  db.courses = db.courses.filter((c: any) => c.id !== courseId);
  deleteDocument("courses", courseId);
  const assignmentIds = db.assignments.filter((a: any) => a.course_id === courseId).map((a: any) => a.id);
  for (const id of assignmentIds) deleteAssignmentCascade(id);
  const members = db.course_members.filter((m: any) => m.course_id === courseId);
  db.course_members = db.course_members.filter((m: any) => m.course_id !== courseId);
  for (const m of members) deleteDocument("course_members", `${courseId}_${m.student_id}`);
  for (const l of db.lab_sessions.filter((x: any) => x.course_id === courseId)) deleteDocument("lab_sessions", l.id);
  db.lab_sessions = db.lab_sessions.filter((x: any) => x.course_id !== courseId);
}

export function purgeExpired(days: number): number {
  if (!days || days < 1) return 0;
  const cutoff = Date.now() - days * 86400000;
  const old = db.chat_sessions.filter((c: any) => {
    const sub = db.submissions.find((x: any) => x.assignment_id === c.assignment_id && x.student_id === c.student_id);
    const lastTs = Math.max(0, ...c.messages.map((m: any) => new Date(m.timestamp || 0).getTime()));
    return sub && isSubmitted(sub) && lastTs > 0 && lastTs < cutoff;
  });
  for (const c of old) {
    deleteDocument("chat_sessions", c.id);
    const sub = db.submissions.find((x: any) => x.assignment_id === c.assignment_id && x.student_id === c.student_id);
    if (sub) {
      sub.chat_purged_at = nowIso();
      saveDocument("submissions", sub.id, sub);
    }
  }
  db.chat_sessions = db.chat_sessions.filter((c: any) => !old.includes(c));
  const oldLabs = db.lab_sessions.filter((l: any) => new Date(l.created_at).getTime() < cutoff);
  for (const l of oldLabs) deleteDocument("lab_sessions", l.id);
  db.lab_sessions = db.lab_sessions.filter((l: any) => !oldLabs.includes(l));
  return old.length + oldLabs.length;
}

export function recordAiCost(entry: Omit<AiCostRecord, "id" | "created_at">) {
  const rec: AiCostRecord = { id: uid("cost"), ...entry, created_at: nowIso() };
  db.ai_cost_logs.unshift(rec);
  if (db.ai_cost_logs.length > 5000) db.ai_cost_logs.length = 5000;
  saveDocument("ai_cost_logs", rec.id, rec);
  return rec;
}

export function exportDbBackup(orgId?: string) {
  const byOrg = <T extends Record<string, any>>(arr: T[]) =>
    orgId ? arr.filter((x) => !x.organization_id || x.organization_id === orgId) : arr;
  return {
    exported_at: nowIso(),
    version: "traceedu-2027.1",
    organization_id: orgId || "all",
    counts: {
      organizations: db.organizations.length,
      users: byOrg(db.users).length,
      courses: byOrg(db.courses).length,
      assignments: byOrg(db.assignments).length,
      submissions: byOrg(db.submissions).length,
      audit_logs: byOrg(db.audit_logs).length,
      ai_cost_logs: byOrg(db.ai_cost_logs).length,
      leads: orgId ? 0 : (db.leads || []).length,
    },
    data: {
      organizations: orgId ? db.organizations.filter((o) => o.id === orgId) : db.organizations,
      users: byOrg(db.users).map(({ pwd, reset_code_hash, ...rest }) => rest),
      courses: byOrg(db.courses),
      course_members: byOrg(db.course_members),
      assignments: byOrg(db.assignments),
      submissions: byOrg(db.submissions),
      chat_sessions: byOrg(db.chat_sessions),
      lab_sessions: byOrg(db.lab_sessions),
      audit_logs: byOrg(db.audit_logs),
      ai_cost_logs: byOrg(db.ai_cost_logs),
      leads: orgId ? [] : db.leads || [],
      settings: db.settings,
    },
  };
}
