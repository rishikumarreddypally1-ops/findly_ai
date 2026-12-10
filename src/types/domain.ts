export type ReportType = 'lost' | 'found';

export type ReportStatus =
  | 'active'
  | 'potential_match'
  | 'verification_pending'
  | 'recovery_scheduled'
  | 'recovered'
  | 'rejected'
  | 'cancelled'
  | 'closed';

export type MatchTier = 'strong_potential' | 'potential' | 'uncertain' | 'rejected';

export type MatchStatus =
  | 'suggested'
  | 'notified'
  | 'under_verification'
  | 'verified'
  | 'rejected'
  | 'dismissed'
  | 'expired'
  | 'recovered';

export type VerificationStatus =
  | 'pending'
  | 'in_progress'
  | 'admin_review_required'
  | 'passed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export type RecoveryStatus =
  | 'pending'
  | 'scheduled'
  | 'token_issued'
  | 'handover_confirmed'
  | 'completed'
  | 'cancelled'
  | 'disputed'
  | 'expired';

export interface CampusLocationConfig {
  id: string;
  name: string;
  zoneGroup: 'academic' | 'student_life' | 'residential' | 'transit' | 'admin' | 'general';
}

export interface ItemCategoryConfig {
  id: string;
  name: string;
  parentGroup: 'electronics' | 'personal_carry' | 'identity_keys' | 'academics' | 'general';
}
