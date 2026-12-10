import type {
  MatchStatus,
  MatchTier,
  RecoveryStatus,
  ReportStatus,
  ReportType,
  VerificationStatus,
} from './domain.js';

export type UserRole = 'user' | 'admin';

export type AiStatus = 'pending' | 'processing' | 'completed' | 'pending_retry' | 'failed';

export type ImageUploadStatus =
  | 'pending_validation'
  | 'validated'
  | 'rejected'
  | 'deleted'
  | 'expired_cleaned';

export type ClueScenario = 'both' | 'finder_only' | 'owner_only' | 'neither';

export type BackgroundJobType =
  | 'analyze_and_match'
  | 'rematch_report'
  | 'cleanup_abandoned_uploads';

export type BackgroundJobStatus =
  | 'pending'
  | 'processing'
  | 'retry_scheduled'
  | 'completed'
  | 'failed_permanent';

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  campus_id: string | null;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface PublicProfileViewRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
}

export interface SafePublicReportViewRow {
  id: string;
  report_type: ReportType;
  title: string;
  category_id: string;
  description: string;
  visible_traits: string | null;
  item_condition: string | null;
  location_id: string;
  location_detail: string | null;
  occurred_at: string;
  has_image: boolean;
  status: ReportStatus;
  ai_status: AiStatus;
  created_at: string;
}

export interface SafePublicMatchViewRow {
  id: string;
  lost_report_id: string;
  found_report_id: string;
  status: MatchStatus;
  match_tier: MatchTier;
  compatibility_score: number;
  score_breakdown: Record<string, unknown>;
  explanation: Record<string, unknown>;
  lost_user_dismissed: boolean;
  found_user_dismissed: boolean;
  notified_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VerificationSummary {
  id: string;
  match_id: string;
  clue_scenario: ClueScenario;
  status: VerificationStatus;
  claimant_passed: boolean;
  finder_check_passed: boolean;
  claimant_attempts: number;
  finder_attempts: number;
  created_at: string;
  updated_at: string;
}

export interface RecoverySessionSummary {
  id: string;
  verification_id: string;
  match_id: string;
  status: RecoveryStatus;
  pickup_location_id: string | null;
  pickup_location_detail: string | null;
  pickup_time: string | null;
  owner_confirmed_schedule: boolean;
  finder_confirmed_schedule: boolean;
  handover_token_expires_at: string | null;
  handover_token_used_at: string | null;
  finder_confirmed_handover: boolean;
  owner_confirmed_handover: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}
