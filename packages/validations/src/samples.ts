import { z } from 'zod';

export const SAMPLE_MEDIA_CATEGORIES = [
  'Hampers',
  'Resin Art',
  'Greeting Cards',
  'Surprise & Event',
  'Party Decoration',
] as const;

export const SAMPLE_MEDIA_TYPES = ['IMAGE', 'VIDEO'] as const;

export const createCustomSampleSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  category: z.enum(SAMPLE_MEDIA_CATEGORIES),
  subtitle: z.string().trim().min(5, 'Please describe the gift sample').max(500),
  mediaType: z.enum(SAMPLE_MEDIA_TYPES),
  mediaUrl: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'), {
      message: 'Media URL must be a valid HTTP/HTTPS or relative path',
    }),
  thumbnailUrl: z.string().trim().max(1000).nullable().optional(),
  instagramUrl: z.string().trim().url('Enter a valid Instagram URL').max(500).nullable().optional(),
  turnaround: z.string().trim().min(2).max(80).default('1-Day Express'),
  estimatedPrice: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const updateCustomSampleSchema = createCustomSampleSchema.partial();

export type SampleMediaCategory = (typeof SAMPLE_MEDIA_CATEGORIES)[number];
export type CreateCustomSampleInput = z.infer<typeof createCustomSampleSchema>;
export type UpdateCustomSampleInput = z.infer<typeof updateCustomSampleSchema>;
