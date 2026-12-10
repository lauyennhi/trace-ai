import type { PasteMode } from "./lib/paste";
import type { CoachNote } from "./lib/coach";
import type { FrictionLevel, ChatIntent } from "./lib/friction";
import type { AnswerGate, GateInfo } from "./lib/gate";

export type UserRole = "teacher" | "student" | "admin";
export type PlanTier = "plg_free" | "lecturer_pro" | "school_license";
export type LeadStatus = "new" | "contacted" | "pilot" | "won" | "archived";

export interface Organization {
  id: string;
  name: string;
  plan: PlanTier;
  max_courses: number;
  max_students: number;
  domain?: string;
  created_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  phone?: string;
  class_name?: string;
  school?: string;
  organization_id?: string;
  organization_name?: string;
  plan?: PlanTier;
  quota?: { plan?: PlanTier; courses_used: number; courses_max: number; students_used: number; students_max: number };
  auth_provider?: "password" | "google" | "microsoft";
  active?: boolean;
  last_seen?: string;
  permissions?: string[];
  /** When a student accepted how their learning data is stored and processed. */
  consent_at?: string;
}

export interface Course {
  id: string;
  organization_id?: string;
  name: string;
  code: string;
  teacher_id: string;
  teacher_name: string;
  semester: string;
  description: string;
  invite_code?: string;
  accent_color: string;
  /** Class materials the AI stays close to. The client only ever receives names and sizes. */
  materials?: { id: string; name: string; chars: number; added_at?: string }[];
  created_at: string;
  member_count?: number;
  open_assignments_count?: number;
  assignments_count?: number;
  ungraded_count?: number;
  todo_count?: number;
  next_due?: { id: string; title: string; due_date: string } | null;
}

export interface CourseMember {
  course_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  student_avatar?: string;
  student_code?: string;
  joined_at: string;
}

export type SubmissionMode = "file_only" | "ai_chat_only" | "both";
export type AISubmode = "normal" | "socratic";

export interface AssignmentAttachment {
  id: string;
  name: string;
  url: string;
  size?: string;
  type?: string;
}

export interface Assignment {
  id: string;
  organization_id?: string;
  course_id: string;
  title: string;
  description: string;
  rubric: string;
  due_date: string;
  attachments: AssignmentAttachment[];
  submission_mode: SubmissionMode;
  ai_submode: AISubmode;
  allow_late?: boolean;
  preset?: string;
  /** Input friction for AI-chat assignments (Stage 1: Think First). */
  friction?: FrictionLevel;
  /** Whether pasting / copying is blocked inside this assignment. */
  paste_mode?: PasteMode;
  /** Live coaching note under each student turn. */
  live_coach?: boolean;
  /** Stage 3 settings: Are you sure?. */
  stages?: {
    are_you_sure?: { enabled: boolean; required: boolean; turns: number; time_limit_sec?: number };
  };
  friction_prompts?: string[];
  /** Stage 2 Blur-to-Unlock (30%/70%). */
  answer_gate?: AnswerGate;
  /** Optional teacher-prepared unlock questions (1..5). */
  gate_questions?: string[];
  created_at: string;
  submitted_count?: number;
  ungraded_count?: number;
  member_count?: number;
  my_grade?: number;
  submission_status?: SubmissionStatus;
  submitted_at?: string;
  my_process_score?: number;
}

export type SubmissionStatus = "draft" | "submitted" | "late" | "not_submitted";

export interface ProcessCriteria {
  xac_dinh_van_de: number; // 0-10
  bang_chung: number; // 0-10
  lap_luan: number; // 0-10
  da_goc_nhin: number; // 0-10
  tu_duy_doc_lap: number; // 0-10
  dung_ai_co_trach_nhiem: number; // 0-10
}

export interface AttentionFlag {
  code: string;
  severity: "info" | "warn" | "high";
  label: string;
  detail: string;
}

export interface TelemetrySummary {
  tab_switches: number;
  blur_duration_ms: number;
  pasted_chars: number;
  keystroke_count?: number;
  style_jump_score: number;
  ays_overtime_count: number;
  avg_ays_response_sec: number | null;
  injection_attempts: number;
  flags: AttentionFlag[];
}

export interface AiCostSummary {
  total_cost_vnd: number;
  total_cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  tier1_calls: number;
  tier2_calls: number;
}

export interface HighlightSegment {
  doan_van_ban: string;
  mau: "xanh" | "vang" | "do";
  ly_do: string;
  stage?: "think_first" | "co_think" | "are_you_sure";
}

export interface ProcessScoreResult {
  process_score: number; // 0-10 (1 decimal)
  tieu_chi: ProcessCriteria;
  noi_dung_ngoai_luong: string | null;
  nhan_xet_ngan: string;
  summary_90s?: string;
  attention_flags?: AttentionFlag[];
  highlight_segments: HighlightSegment[];
  dropped_quotes?: number;
  eval_model?: string;
  evidence_truncated?: boolean;
}

export interface Submission {
  id: string;
  organization_id?: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  student_avatar?: string;
  submitted_at?: string;
  submitted_files: AssignmentAttachment[];
  submitted_text: string;
  chat_session_id?: string;
  process_score?: number; // 0-10
  process_score_result?: ProcessScoreResult;
  telemetry?: TelemetrySummary;
  ai_cost?: AiCostSummary;
  grade_history?: { at: string; actor_name: string; old_grade?: number; new_grade: number; reason?: string }[];
  status: SubmissionStatus;
  notes?: string;
  grade?: number;
  feedback?: string;
  graded_at?: string;
  eval_status?: "ok" | "done" | "evaluating" | "failed" | "skipped";
  eval_error?: string;
  draft_saved_at?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  kind?: "intent";
  pasted_chars?: number;
  paste_attempts?: number;
  coach?: CoachNote;
  pressure?: string;
  guard?: "regenerated" | "fallback";
  stage?: "co_think" | "are_you_sure";
  ays?: {
    issue_type?: string;
    response_type?: string;
    quote?: string;
    asked_at?: string;
    time_limit_sec?: number;
    response_time_sec?: number;
    overtime?: boolean;
  };
  gate?: GateInfo;
  content: string;
  timestamp: string;
}

export interface ChatSession {
  id: string;
  organization_id?: string;
  submission_id?: string;
  assignment_id: string;
  student_id: string;
  messages: ChatMessage[];
  intent?: ChatIntent;
  telemetry_raw?: { tab_switches?: number; blur_duration_ms?: number; keystroke_count?: number; injection_attempts?: number };
}

export interface StudentStat {
  scores?: number[];
  student_id: string;
  student_name: string;
  student_email: string;
  student_avatar?: string;
  submitted: number;
  total: number;
  late: number;
  avg_process_score: number | null;
  avg_grade: number | null;
  needs_attention: boolean;
}

export interface ClassStats {
  total_students: number;
  total_assignments: number;
  submission_rate: number;
  on_time_rate: number;
  late_rate: number;
  not_submitted_rate: number;
  average_process_score: number | null;
  evaluated_count: number;
  score_distribution: { range: string; label: string; count: number }[];
  per_assignment: {
    assignment_id: string;
    title: string;
    submitted: number;
    total: number;
    avg_score: number | null;
    recommendation: string;
  }[];
  students: StudentStat[];
  average_grade?: number | null;
  heatmap?: { enough: boolean; evaluated: number; min?: number; cols?: string[]; rows?: string[]; cells?: number[][]; share?: { high: number; mid: number; low: number } };
  behavior?: {
    enough: boolean;
    students: number;
    min_students?: number;
    gate?: { total: number; answered_rate: number | null; skipped_rate: number | null } | null;
    friction_sessions?: number;
    wrote_first_rate?: number | null;
    skipped_rate?: number | null;
    paste_heavy_rate?: number | null;
    paste_heavy_chars?: number;
    lab?: { students: number; events: number; defend_rate: number | null; adjust_rate: number | null } | null;
    ays?: { answered: number; distribution: Record<string, number> } | null;
  };
}

export interface AuditLogEntry {
  id: string;
  organization_id?: string;
  actor_id: string;
  actor_name: string;
  action: string;
  target: string;
  detail?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  created_at: string;
}

export interface LeadRecord {
  id: string;
  organization_name: string;
  contact_name?: string;
  email: string;
  phone?: string;
  role?: string;
  estimated_students?: number;
  status: LeadStatus;
  source?: string;
  note?: string;
  created_at: string;
  updated_at: string;
}

export interface ValidationStudyReport {
  sample_size: number;
  graded_pairs: number;
  pearson_r: number | null;
  mae_10: number | null;
  within_1pt_pct: number | null;
  avg_time_saved_pct: number;
  stage_completion_pct: number;
  teacher_retention_pct: number;
  criteria_averages: Record<string, number>;
  generated_at: string;
}

export type TraceMateShape = "orb" | "cube" | "drop";
export type TraceMatePalette =
  | "sky-pastel"
  | "peach-coral"
  | "mint-leaf"
  | "soft-lavender"
  | "butter-cream"
  | "rose-blush"
  | "trace-blue"
  | "deep-navy"
  | "sky-mint"
  | "warm-amber";
export type TraceMateExpression = "cheerful" | "curious" | "focused" | "supportive";
export type TraceMateAccessory = "none" | "glasses" | "headphones" | "sprout" | "grad-cap" | "scarf" | "beret";

export interface TraceMateConfig {
  name: string;
  shape: TraceMateShape;
  palette: TraceMatePalette;
  expression: TraceMateExpression;
  accessory?: TraceMateAccessory;
  goal: string;
  subject: string;
  style: string;
  initialized: boolean;
  updated_at?: string;
}

export interface TraceMateMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  nudge_tag?: string;
  created_at: string;
}

export interface TraceMateMemory {
  role: "student" | "teacher";
  rubric_averages: { key: string; label: string; score: number }[];
  weakest: { label: string; score: number }[];
  strongest: { label: string; score: number }[];
  ai_dependency_risk: "low" | "medium" | "high";
  summary_points: string[];
  submissions_analyzed: number;
}
