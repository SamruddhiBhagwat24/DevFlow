import mongoose from 'mongoose';
import { z } from 'zod';

const optionalDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .transform((val, ctx) => {
    if (val === null || val === '') return null;
    const parsed = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide a valid date',
      });
      return z.NEVER;
    }
    return parsed;
  })
  .optional();

export const createProjectSchema = z
  .object({
    name: z
      .string({ required_error: 'Project name is required' })
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name cannot exceed 120 characters'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional()
      .default(''),
    startDate: optionalDateSchema,
    deadline: optionalDateSchema,
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadline) {
        return data.deadline >= data.startDate;
      }
      return true;
    },
    {
      message: 'Deadline cannot be earlier than start date',
      path: ['deadline'],
    }
  );

export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name cannot exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional(),
    startDate: optionalDateSchema,
    deadline: optionalDateSchema,
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadline) {
        return data.deadline >= data.startDate;
      }
      return true;
    },
    {
      message: 'Deadline cannot be earlier than start date',
      path: ['deadline'],
    }
  );

export const addMemberSchema = z.object({
  userId: z
    .string({ required_error: 'Developer userId is required' })
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), {
      message: 'Invalid developer user ID',
    }),
});

/**
 * Middleware factory that validates a route parameter as a MongoDB ObjectId.
 */
export function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${paramName} format`,
      });
    }
    return next();
  };
}
