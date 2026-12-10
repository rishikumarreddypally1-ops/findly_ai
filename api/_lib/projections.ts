import type { AiStatus, ProfileRow } from '../../src/types/database.js';
import type { ReportStatus, ReportType } from '../../src/types/domain.js';

export interface SafeProfileDto {
  id: string;
  email: string;
  fullName: string | null;
  campusId: string | null;
  avatarUrl: string | null;
  role: 'user' | 'admin';
  profileComplete: boolean;
  createdAt: string;
}

export interface SafePublicReportDto {
  id: string;
  reportType: ReportType;
  title: string;
  categoryId: string;
  description: string;
  visibleTraits: string | null;
  itemCondition: string | null;
  locationId: string;
  locationDetail: string | null;
  occurredAt: string;
  hasImage: boolean;
  imageUrl: string | null;
  status: ReportStatus;
  aiStatus: AiStatus;
  isOwner: boolean;
  hasPrivateClues?: boolean;
  clueCount?: number;
  createdAt: string;
}

export function toSafeProfileDto(row: ProfileRow): SafeProfileDto {
  const fullName = row.full_name?.trim() || null;
  const campusId = row.campus_id?.trim() || null;

  return {
    id: row.id,
    email: row.email,
    fullName,
    campusId,
    avatarUrl: row.avatar_url ?? null,
    role: row.role,
    profileComplete: Boolean(fullName && fullName.length >= 2),
    createdAt: row.created_at,
  };
}

export function toSafeReportDto(params: {
  reportType: ReportType;
  row: {
    id: string;
    user_id: string;
    title: string;
    category_id: string;
    description: string;
    visible_traits: string | null;
    item_condition?: string | null;
    location_id: string;
    location_detail: string | null;
    last_seen_at?: string;
    found_at?: string;
    primary_image_id: string | null;
    status: ReportStatus;
    ai_status: AiStatus;
    created_at: string;
  };
  callerUserId: string;
  signedImageUrl: string | null;
  clueCount?: number;
}): SafePublicReportDto {
  const { row, callerUserId, reportType, signedImageUrl, clueCount } = params;
  const isOwner = row.user_id === callerUserId;
  const occurredAt =
    reportType === 'lost' ? (row.last_seen_at ?? row.created_at) : (row.found_at ?? row.created_at);

  const dto: SafePublicReportDto = {
    id: row.id,
    reportType,
    title: row.title,
    categoryId: row.category_id,
    description: row.description,
    visibleTraits: row.visible_traits,
    itemCondition: reportType === 'found' ? (row.item_condition ?? null) : null,
    locationId: row.location_id,
    locationDetail: row.location_detail,
    occurredAt,
    hasImage: Boolean(row.primary_image_id),
    imageUrl: signedImageUrl,
    status: row.status,
    aiStatus: row.ai_status,
    isOwner,
    createdAt: row.created_at,
  };

  if (isOwner && typeof clueCount === 'number') {
    dto.hasPrivateClues = clueCount > 0;
    dto.clueCount = clueCount;
  }

  return dto;
}
