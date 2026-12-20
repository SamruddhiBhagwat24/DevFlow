import mongoose from 'mongoose';
import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';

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

const optionalDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .transform((val, ctx) => {
    if (val === null || val === '') return null;
    const parsed = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide a valid due date',
      });
      return z.NEVER;
    }
    return parsed;
  })
  .optional();

export const createTaskSchema = z.object({
  title: z
    .string({ required_error: 'Task title is required' })
    .trim()
    .min(2, 'Task title must be at least 2 characters')
    .max(160, 'Task title cannot exceed 160 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'Task description cannot exceed 2000 characters')
    .optional()
    .default(''),
  projectId: z
    .string({ required_error: 'Project ID is required' })
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), {
      message: 'Invalid project ID format',
    }),
  assigneeId: optionalObjectIdSchema,
  priority: z.enum(TASK_PRIORITIES).optional().default('Medium'),
  status: z.enum(TASK_STATUSES).optional().default('To Do'),
  dueDate: optionalDateSchema,
});

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Task title must be at least 2 characters')
    .max(160, 'Task title cannot exceed 160 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Task description cannot exceed 2000 characters')
    .optional(),
  assigneeId: optionalObjectIdSchema,
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  dueDate: optionalDateSchema,
});
