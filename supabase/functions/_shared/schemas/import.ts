// Library import (the `import` Edge Function): the rows the app reads from a Goodreads or
// StoryGraph export, and the actions that start, fill, run and end an import. Shared with the
// app, which builds the rows (src/features/import/).
import { z } from 'zod';
import { ratingSchema, READ_STATUSES, REVIEW_MAX, SHELF_STATUSES } from './library.ts';

export const IMPORT_SOURCES = ['goodreads', 'storygraph'] as const;
export const IMPORT_MAX_ROWS = 5000;
// Rows per `add` request (the app also keeps each request under IMPORT_BATCH_BYTES).
export const IMPORT_BATCH = 200;
export const IMPORT_BATCH_BYTES = 1_000_000;
// Reads one row may carry (StoryGraph lists every read of a book).
export const IMPORT_MAX_READS = 20;

const isoDate = z.iso.date();

// No lone UTF-16 surrogates (half an emoji): Postgres's jsonb refuses them.
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const wellFormed = (value: string) => !LONE_SURROGATE.test(value);

export const importReadSchema = z
  .strictObject({
    status: z.enum(READ_STATUSES),
    startedOn: isoDate.nullable(),
    finishedOn: isoDate.nullable(),
    rating: ratingSchema.nullable(),
    review: z.string().max(REVIEW_MAX).refine(wellFormed).nullable(),
    hasSpoilers: z.boolean(),
    isReread: z.boolean(),
  })
  .superRefine((read, ctx) => {
    if (read.status === 'in_progress' && (read.finishedOn || read.rating !== null)) {
      ctx.addIssue({ code: 'custom', path: ['status'], message: 'an unfinished read has no end' });
    }
    if (read.startedOn && read.finishedOn && read.finishedOn < read.startedOn) {
      ctx.addIssue({ code: 'custom', path: ['finishedOn'], message: 'before the start date' });
    }
  });

export const importRowSchema = z.strictObject({
  position: z.number().int().min(0).max(IMPORT_MAX_ROWS - 1),
  title: z.string().trim().min(1).max(500).refine(wellFormed),
  author: z.string().trim().min(1).max(300).refine(wellFormed).nullable(),
  isbn13: z.string().regex(/^97[89]\d{10}$/).nullable(),
  shelf: z.enum(SHELF_STATUSES),
  reads: z.array(importReadSchema).max(IMPORT_MAX_READS),
});

export const importSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('start'),
    source: z.enum(IMPORT_SOURCES),
    total: z.number().int().min(1).max(IMPORT_MAX_ROWS),
  }),
  z.strictObject({
    action: z.literal('add'),
    importId: z.uuid(),
    rows: z.array(importRowSchema).min(1).max(IMPORT_BATCH),
  }),
  z.strictObject({ action: z.literal('process'), importId: z.uuid() }),
  z.strictObject({ action: z.literal('cancel'), importId: z.uuid() }),
]);

export type ImportSource = (typeof IMPORT_SOURCES)[number];
export type ImportRead = z.infer<typeof importReadSchema>;
export type ImportRow = z.infer<typeof importRowSchema>;
export type ImportInput = z.input<typeof importSchema>;

export const IMPORT_ITEM_STATUSES = [
  'pending',
  'imported',
  'already_there',
  'not_found',
  'failed',
  'skipped',
] as const;
export type ImportItemStatus = (typeof IMPORT_ITEM_STATUSES)[number];

// What `process` returns: progress so far. `paused`: a book provider is down, so the app waits
// a little before asking again.
export type ImportProgress = {
  status: 'running' | 'done' | 'cancelled';
  total: number;
  counts: Record<ImportItemStatus, number>;
  paused: boolean;
};
