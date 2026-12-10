import type express from "express";

export type AuthedRequest = express.Request & { user?: any };
export type PlanTier = "plg_free" | "lecturer_pro" | "school_license";
export type LeadStatus = "new" | "contacted" | "pilot" | "won" | "archived";

export interface OrganizationRecord {
  id: string;
  name: string;
  plan: PlanTier;
  max_courses: number;
  max_students: number;
  domain?: string;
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

export interface AiCostRecord {
  id: string;
  organization_id: string;
  course_id?: string;
  assignment_id?: string;
  submission_id?: string;
  student_id?: string;
  tier: "fast" | "pro";
  model: string;
  task: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  cost_vnd: number;
  created_at: string;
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

export interface DB {
  organizations: OrganizationRecord[];
  users: Array<any>;
  courses: Array<any>;
  course_members: Array<any>;
  assignments: Array<any>;
  submissions: Array<any>;
  chat_sessions: Array<any>;
  lab_sessions: Array<any>;
  notifications: Array<any>;
  audit_logs: Array<any>;
  ai_cost_logs: AiCostRecord[];
  leads: LeadRecord[];
  settings: any;
}
