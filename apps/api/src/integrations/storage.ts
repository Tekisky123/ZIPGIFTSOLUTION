import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AppError, ErrorCodes } from '@gso/shared';
import { env } from '../config/env.js';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ATTACHMENT_MIME_EXT_MAP: Record<string, string> = {
  ...MIME_EXT_MAP,
  'application/pdf': 'pdf',
};

const SAMPLE_IMAGE_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SAMPLE_VIDEO_MIME_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const MAX_SAMPLE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_SAMPLE_VIDEO_BYTES = 30 * 1024 * 1024;

export interface SignedUploadParams {
  provider: 'cloudinary' | 's3';
  uploadUrl: string;
  folder: string;
  timestamp: number;
  signature: string;
  apiKey: string;
  cloudName: string;
}

function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.STORAGE_PROVIDER === 'cloudinary' &&
      env.CLOUDINARY_CLOUD_NAME &&
      env.CLOUDINARY_API_KEY &&
      env.CLOUDINARY_API_SECRET,
  );
}

async function uploadBufferToCloudinary(params: {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  folder: string;
  resourceType: 'image' | 'video' | 'auto';
}): Promise<{ url: string; publicId: string }> {
  const timestamp = Math.floor(Date.now() / 1000);
  const targetFolder = `giftsolutiononline/${params.folder}`;
  const toSign = `folder=${targetFolder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  form.append('file', blob, `${crypto.randomUUID()}.${params.ext}`);
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('timestamp', String(timestamp));
  form.append('folder', targetFolder);
  form.append('signature', signature);

  const res = (await fetch(
    `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${params.resourceType}/upload`,
    { method: 'POST', body: form },
  )) as unknown as {
    ok: boolean;
    json(): Promise<{
      secure_url?: string;
      public_id?: string;
      error?: { message?: string };
    }>;
  };

  const json = await res.json();

  if (!res.ok || !json.secure_url) {
    throw new AppError(
      json.error?.message ?? 'Cloudinary media upload failed',
      502,
      ErrorCodes.INTERNAL_ERROR,
    );
  }

  return {
    url: json.secure_url,
    publicId: json.public_id ?? '',
  };
}

async function writeLocalUploadFallback(
  buffer: Buffer,
  subfolder: string,
  ext: string,
  originUrl: string,
) {
  let baseDir = path.resolve(process.cwd(), 'uploads', subfolder);
  try {
    await fs.mkdir(baseDir, { recursive: true });
  } catch {
    baseDir = path.join(os.tmpdir(), 'gso-uploads', subfolder);
    await fs.mkdir(baseDir, { recursive: true });
  }

  const fileName = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(baseDir, fileName), buffer);
  const cleanOrigin = originUrl.replace(/\/+$/, '');
  return {
    url: `${cleanOrigin}/uploads/${subfolder}/${fileName}`,
    relativePath: `/uploads/${subfolder}/${fileName}`,
  };
}

export const MediaStorageService = {
  createSignedUpload(
    folder: 'products' | 'custom-gifts' | 'custom-quotes' | 'receipts' | 'samples',
  ): SignedUploadParams {
    const timestamp = Math.floor(Date.now() / 1000);
    const targetFolder = `giftsolutiononline/${folder}`;

    if (env.STORAGE_PROVIDER === 'cloudinary' && env.CLOUDINARY_API_SECRET) {
      const toSign = `folder=${targetFolder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
      const signature = crypto.createHash('sha1').update(toSign).digest('hex');
      return {
        provider: 'cloudinary',
        uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
        folder: targetFolder,
        timestamp,
        signature,
        apiKey: env.CLOUDINARY_API_KEY,
        cloudName: env.CLOUDINARY_CLOUD_NAME,
      };
    }

    // Unsigned dev placeholder when Cloudinary credentials are not yet configured
    return {
      provider: env.STORAGE_PROVIDER,
      uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME || 'demo'}/auto/upload`,
      folder: targetFolder,
      timestamp,
      signature: 'dev-unconfigured-signature',
      apiKey: env.CLOUDINARY_API_KEY || 'dev-key',
      cloudName: env.CLOUDINARY_CLOUD_NAME || 'demo',
    };
  },

  /** Validates and stores a base64 data-URL image to Cloudinary (when configured) or local uploads/. */
  async saveBase64Image(
    dataUrl: string,
    originUrl: string,
    subfolder: 'products' | 'custom-quotes' | 'receipts',
  ) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
      dataUrl.trim(),
    );
    if (!match) {
      throw new AppError(
        'Only JPG, PNG, or WebP images are supported for upload',
        400,
        ErrorCodes.VALIDATION_ERROR,
      );
    }

    const mime = match[1]!.toLowerCase();
    const ext = MIME_EXT_MAP[mime] ?? 'jpg';
    const buffer = Buffer.from(match[2]!, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError('Each uploaded image must be under 4 MB', 400, ErrorCodes.VALIDATION_ERROR);
    }

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadBufferToCloudinary({
        buffer,
        mimeType: mime,
        ext,
        folder: subfolder,
        resourceType: 'image',
      });
      return {
        url: uploaded.url,
        relativePath: uploaded.url,
        publicId: uploaded.publicId,
        sizeBytes: buffer.length,
      };
    }

    const local = await writeLocalUploadFallback(buffer, subfolder, ext, originUrl);
    return {
      url: local.url,
      relativePath: local.relativePath,
      sizeBytes: buffer.length,
    };
  },

  /** Validates and stores an image or PDF grievance attachment. */
  async saveBase64Attachment(dataUrl: string, originUrl: string) {
    const match =
      /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i.exec(
        dataUrl.trim(),
      );
    if (!match) {
      throw new AppError(
        'Only JPG, PNG, WebP images or PDF files are supported for grievance attachments',
        400,
        ErrorCodes.VALIDATION_ERROR,
      );
    }

    const mime = match[1]!.toLowerCase();
    const ext = ATTACHMENT_MIME_EXT_MAP[mime] ?? 'bin';
    const buffer = Buffer.from(match[2]!, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError('Attachment file size must be under 4 MB', 400, ErrorCodes.VALIDATION_ERROR);
    }

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadBufferToCloudinary({
        buffer,
        mimeType: mime,
        ext,
        folder: 'grievances',
        resourceType: 'auto',
      });
      return {
        url: uploaded.url,
        relativePath: uploaded.url,
        publicId: uploaded.publicId,
        sizeBytes: buffer.length,
        mimeType: mime,
      };
    }

    const local = await writeLocalUploadFallback(buffer, 'grievances', ext, originUrl);
    return {
      url: local.url,
      relativePath: local.relativePath,
      sizeBytes: buffer.length,
      mimeType: mime,
    };
  },

  /** Validates and stores an uploaded Admin studio sample image (<=8 MB) or video (<=30 MB). */
  async saveSampleMediaBuffer(buffer: Buffer, rawMimeType: string, originUrl: string) {
    const mime = rawMimeType.split(';')[0]!.trim().toLowerCase();
    const isImage = mime in SAMPLE_IMAGE_MIME_EXT;
    const isVideo = mime in SAMPLE_VIDEO_MIME_EXT;

    if (!isImage && !isVideo) {
      throw new AppError(
        'Supported formats: JPG, PNG, WebP images or MP4, WebM, MOV videos',
        400,
        ErrorCodes.VALIDATION_ERROR,
      );
    }

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new AppError('Uploaded sample file is empty', 400, ErrorCodes.VALIDATION_ERROR);
    }

    if (isImage && buffer.length > MAX_SAMPLE_IMAGE_BYTES) {
      throw new AppError('Sample image must be 8 MB or smaller', 400, ErrorCodes.VALIDATION_ERROR);
    }
    if (isVideo && buffer.length > MAX_SAMPLE_VIDEO_BYTES) {
      throw new AppError('Sample video must be 30 MB or smaller', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const ext = isImage ? SAMPLE_IMAGE_MIME_EXT[mime]! : SAMPLE_VIDEO_MIME_EXT[mime]!;

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadBufferToCloudinary({
        buffer,
        mimeType: mime,
        ext,
        folder: 'samples',
        resourceType: isVideo ? 'video' : 'image',
      });
      return {
        url: uploaded.url,
        relativePath: uploaded.url,
        publicId: uploaded.publicId,
        mediaType: isVideo ? ('VIDEO' as const) : ('IMAGE' as const),
        mimeType: mime,
        sizeBytes: buffer.length,
      };
    }

    const local = await writeLocalUploadFallback(buffer, 'samples', ext, originUrl);
    return {
      url: local.url,
      relativePath: local.relativePath,
      mediaType: isVideo ? ('VIDEO' as const) : ('IMAGE' as const),
      mimeType: mime,
      sizeBytes: buffer.length,
    };
  },

  /** Best-effort cleanup of local sample media inside uploads/samples when removed by Admin. */
  async deleteLocalSampleFile(mediaUrl: string | null | undefined) {
    if (!mediaUrl) return;
    const idx = mediaUrl.indexOf('/uploads/samples/');
    if (idx === -1) return;
    const fileName = path.basename(mediaUrl.slice(idx + '/uploads/samples/'.length));
    if (!fileName) return;
    const samplesDir = path.resolve(process.cwd(), 'uploads', 'samples');
    const target = path.resolve(samplesDir, fileName);
    if (!target.startsWith(samplesDir)) return;
    await fs.unlink(target).catch(() => undefined);
  },
};
