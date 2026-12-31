// Shelf and read input schemas, shared by the Edge Functions (authoritative) and the app's
// log sheet (form feedback only). The database repeats the rules that matter (api.log_read).
import { z } from 'zod';

export const REVIEW_MAX = 20000;

export const SHELF_STATUSES = ['want_to_read', 'reading', 'read', 'dnf'] as const;
export const READ_STATUSES = ['in_progress', 'finished', 'dnf'] as const;

export const shelfStatusSchema = z.enum(SHELF_STATUSES);
export const readStatusSchema = z.enum(READ_STATUSES);

export const ratingSchema = z.number().min(0.5).max(5).multipleOf(0.5);

// Calendar dates as YYYY-MM-DD, in the reader's own time zone (no time part).
const isoDate = z.iso.date();

export const setShelfSchema = z.strictObject({
  workId: z.uuid(),
  status: shelfStatusSchema.nullable(),
  editionId: z.uuid().nullable().optional(),
});

// The edition whose cover a shelved book shows; null goes back to the book's default.
export const setCoverSchema = z.strictObject({
  workId: z.uuid(),
  editionId: z.uuid().nullable(),
});

export const logReadSchema = z
  .strictObject({
    readId: z.uuid().optional(),
    workId: z.uuid(),
    editionId: z.uuid().nullable().optional(),
    status: readStatusSchema,
    startedOn: isoDate.nullable().optional(),
    finishedOn: isoDate.nullable().optional(),
    rating: ratingSchema.nullable().optional(),
    review: z.string().max(REVIEW_MAX).nullable().optional(),
    hasSpoilers: z.boolean().optional(),
    isReread: z.boolean().optional(),
  })
  .superRefine((read, ctx) => {
    if (read.status === 'in_progress') {
      if (read.finishedOn) {
        ctx.addIssue({ code: 'custom', path: ['finishedOn'], message: 'not finished yet' });
      }
      if (read.rating != null) {
        ctx.addIssue({ code: 'custom', path: ['rating'], message: 'rate it once finished' });
      }
    }
    // ISO dates compare correctly as strings.
    if (read.startedOn && read.finishedOn && read.finishedOn < read.startedOn) {
      ctx.addIssue({ code: 'custom', path: ['finishedOn'], message: 'before the start date' });
    }
  });

export const deleteReadSchema = z.strictObject({ readId: z.uuid() });

export type ShelfStatus = z.infer<typeof shelfStatusSchema>;
export type ReadStatus = z.infer<typeof readStatusSchema>;
export type SetShelfInput = z.input<typeof setShelfSchema>;
export type SetCoverInput = z.input<typeof setCoverSchema>;
export type LogReadInput = z.input<typeof logReadSchema>;
