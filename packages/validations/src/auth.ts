import { z } from 'zod';
import { PORTALS, ROLES } from '@gso/shared';
import { indianPhoneSchema, indianPincodeSchema, uuidSchema } from './common.js';

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required').max(150),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  portal: z.enum([PORTALS.STOREFRONT, PORTALS.ADMIN, PORTALS.POS]),
});

export const registerCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: indianPhoneSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  address: z
    .object({
      label: z.string().trim().min(1).max(40).default('Home'),
      line1: z.string().trim().min(3).max(255),
      line2: z.string().trim().max(255).optional(),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      stateCode: z.string().trim().length(2),
      pincode: indianPincodeSchema,
    })
    .optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().email().toLowerCase().optional(),
    token: z.string().trim().min(6, 'Enter the 6-digit reset code from your email').max(256),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Password must include an uppercase letter')
      .regex(/[0-9]/, 'Password must include a number'),
  })
  .refine((data) => data.token.length >= 32 || Boolean(data.email), {
    message: 'Email address is required when resetting with a verification code',
    path: ['email'],
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
});

export const staffRoleAssignmentSchema = z.object({
  roleCode: z.enum([
    ROLES.SUPER_ADMIN,
    ROLES.OWNER,
    ROLES.MANAGER,
    ROLES.SALES_STAFF,
    ROLES.INVENTORY_STAFF,
    ROLES.PACKING_STAFF,
  ]),
  branchId: uuidSchema.nullable().optional(),
});

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: indianPhoneSchema,
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  roles: z.array(staffRoleAssignmentSchema).min(1, 'At least one role assignment is required'),
});

export const updateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: indianPhoneSchema.optional(),
  isActive: z.boolean().optional(),
  roles: z.array(staffRoleAssignmentSchema).min(1).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterCustomerInput = z.infer<typeof registerCustomerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
