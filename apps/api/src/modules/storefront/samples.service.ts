import { prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type { CreateCustomSampleInput, UpdateCustomSampleInput } from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { MediaStorageService } from '../../integrations/storage.js';

export const SamplesService = {
  async listPublicSamples() {
    return ResponseCache.getOrSet('samples:public', 60_000, () =>
      prisma.customSampleGallery.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          category: true,
          subtitle: true,
          mediaType: true,
          mediaUrl: true,
          thumbnailUrl: true,
          instagramUrl: true,
          turnaround: true,
          estimatedPrice: true,
          createdAt: true,
        },
      })
    );
  },

  async listAdminSamples() {
    return prisma.customSampleGallery.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async createSample(input: CreateCustomSampleInput, actorUserId: string) {
    const created = await prisma.customSampleGallery.create({
      data: {
        title: input.title.trim(),
        category: input.category,
        subtitle: input.subtitle.trim(),
        mediaType: input.mediaType,
        mediaUrl: input.mediaUrl.trim(),
        thumbnailUrl: input.thumbnailUrl?.trim() || null,
        instagramUrl: input.instagramUrl?.trim() || null,
        turnaround: input.turnaround.trim(),
        estimatedPrice: input.estimatedPrice?.trim() || null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        createdByUserId: actorUserId,
      },
    });
    ResponseCache.invalidatePrefix('samples:');
    return created;
  },

  async updateSample(id: string, input: UpdateCustomSampleInput) {
    const existing = await prisma.customSampleGallery.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Studio sample not found', 404, ErrorCodes.NOT_FOUND);
    }

    const updated = await prisma.customSampleGallery.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.subtitle !== undefined ? { subtitle: input.subtitle.trim() } : {}),
        ...(input.mediaType !== undefined ? { mediaType: input.mediaType } : {}),
        ...(input.mediaUrl !== undefined ? { mediaUrl: input.mediaUrl.trim() } : {}),
        ...(input.thumbnailUrl !== undefined
          ? { thumbnailUrl: input.thumbnailUrl?.trim() || null }
          : {}),
        ...(input.instagramUrl !== undefined
          ? { instagramUrl: input.instagramUrl?.trim() || null }
          : {}),
        ...(input.turnaround !== undefined ? { turnaround: input.turnaround.trim() } : {}),
        ...(input.estimatedPrice !== undefined
          ? { estimatedPrice: input.estimatedPrice?.trim() || null }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    ResponseCache.invalidatePrefix('samples:');
    return updated;
  },

  async deleteSample(id: string) {
    const existing = await prisma.customSampleGallery.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Studio sample not found', 404, ErrorCodes.NOT_FOUND);
    }

    await prisma.customSampleGallery.delete({ where: { id } });
    ResponseCache.invalidatePrefix('samples:');
    await MediaStorageService.deleteLocalSampleFile(existing.mediaUrl);
    await MediaStorageService.deleteLocalSampleFile(existing.thumbnailUrl);
    return { id: existing.id, deleted: true };
  },
};
