// Social input schemas (follows, blocks, mutes, reports), shared by the Edge Functions
// (authoritative) and the app (form feedback only). The database re-checks every rule.
import { z } from 'zod';

export const FOLLOW_ACTIONS = ['follow', 'unfollow', 'accept', 'decline', 'remove'] as const;
export const FOLLOW_STATUSES = ['none', 'pending', 'accepted'] as const;
export type FollowStatus = (typeof FOLLOW_STATUSES)[number];

// follow/unfollow act on my follow of them; accept/decline answer their request to follow me;
// remove ends their follow of me.
export const followSchema = z.strictObject({
  userId: z.uuid(),
  action: z.enum(FOLLOW_ACTIONS),
});
export type FollowInput = z.input<typeof followSchema>;

export const blockSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['block', 'unblock']), userId: z.uuid() }),
  z.strictObject({ action: z.literal('list') }),
]);
export type BlockInput = z.input<typeof blockSchema>;

export type BlockedAccount = {
  userId: string;
  username: string;
  displayName: string | null;
  blockedAt: string;
};

export const muteSchema = z.strictObject({
  userId: z.uuid(),
  muted: z.boolean(),
});
export type MuteInput = z.input<typeof muteSchema>;

// Reports cover profiles and reads (reviews) for now; comments and lists arrive with them.
export const REPORT_TARGETS = ['profile', 'read'] as const;
export const REPORT_REASONS = [
  'spam',
  'harassment',
  'hate',
  'sexual_content',
  'spoilers',
  'impersonation',
  'self_harm',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_DETAILS_MAX = 1000;

export const reportSchema = z.strictObject({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(REPORT_DETAILS_MAX).nullable().optional(),
});
export type ReportInput = z.input<typeof reportSchema>;
