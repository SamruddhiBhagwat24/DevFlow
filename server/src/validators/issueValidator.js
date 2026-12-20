import mongoose from 'mongoose';
import { z } from 'zod';
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '../models/Issue.js';

const optionalObjectIdSchema = z
  .union([z.string(), z.null()])
  .transform((val, ctx) => {
    if (val === null || val.trim() === '') return null;
    const trimmed = val.trim();
    if (!mongoose.Types.ObjectId.isValid(trimmed)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid assignee user ID',
      });
      return z.NEVER;
    }
    return trimmed;
  })
  .optional();

export const createIssueSchema = z.object({
  title: z
    .string({ required_error: 'Bug title is required' })
    .trim()
    .min(2, 'Bug title must be at least 2 characters')
    .max(160, 'Bug title cannot exceed 160 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'Bug description cannot exceed 2000 characters')
    .optional()
    .default(''),
  projectId: z
    .string({ required_error: 'Project ID is required' })
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), {
      message: 'Invalid project ID format',
    }),
  assigneeId: optionalObjectIdSchema,
  severity: z.enum(ISSUE_SEVERITIES).optional().default('Medium'),
  status: z.enum(ISSUE_STATUSES).optional().default('Open'),
  resolutionNotes: z
    .string()
    .trim()
    .max(2000, 'Resolution notes cannot exceed 2000 characters')
    .optional()
    .default(''),
});

export const updateIssueSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Bug title must be at least 2 characters')
    .max(160, 'Bug title cannot exceed 160 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Bug description cannot exceed 2000 characters')
    .optional(),
  assigneeId: optionalObjectIdSchema,
  severity: z.enum(ISSUE_SEVERITIES).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  resolutionNotes: z
    .string()
    .trim()
    .max(2000, 'Resolution notes cannot exceed 2000 characters')
    .optional(),
});
