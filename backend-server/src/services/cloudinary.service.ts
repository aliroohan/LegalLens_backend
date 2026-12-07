import axios from 'axios';
import { Readable } from 'node:stream';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { ENV } from '../config/env.ts';
cloudinary.config({
  cloud_name: ENV.CLOUDINARY_CLOUD_NAME,
  api_key: ENV.CLOUDINARY_API_KEY,
  api_secret: ENV.CLOUDINARY_API_SECRET,
  secure: true
});

export type CloudinaryResourceType = 'image' | 'video' | 'raw';

export function assertCloudinaryConfigured(): void {
  if (!ENV.CLOUDINARY_CLOUD_NAME || !ENV.CLOUDINARY_API_KEY || !ENV.CLOUDINARY_API_SECRET) {
    const err = new Error(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
    (err as any).status = 500;
    (err as any).code = 'CLOUDINARY_NOT_CONFIGURED';
    throw err;
  }
}

export function isRemoteLocation(location: string): boolean {
  return /^https?:\/\//i.test(location);
}

export async function uploadBuffer(options: {
  buffer: Buffer;
  folder: string;
  publicId: string;
  resourceType: CloudinaryResourceType;
  mimeType?: string;
  format?: string;
}): Promise<UploadApiResponse> {
  assertCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: options.resourceType,
        overwrite: false,
        unique_filename: false,
        use_filename: false,
        type: 'upload',
        ...(options.format ? { format: options.format } : {})
      },
      (error, result) => {
        if (error || !result) {
          reject(error || new Error('Cloudinary upload returned no result.'));
          return;
        }
        resolve(result);
      }
    );
    Readable.from(options.buffer).pipe(stream);
  });
}

export async function readStoredBytes(location: string): Promise<Buffer> {
  if (isRemoteLocation(location)) {
    const response = await axios.get<ArrayBuffer>(location, {
      responseType: 'arraybuffer',
      timeout: 30000
    });
    return Buffer.from(response.data);
  }

  const fs = await import('node:fs/promises');
  return fs.readFile(location);
}

export async function destroyCloudinaryAsset(options: {
  publicId: string;
  resourceType: CloudinaryResourceType;
}): Promise<'ok' | 'not found'> {
  assertCloudinaryConfigured();

  const result = await cloudinary.uploader.destroy(options.publicId, {
    resource_type: options.resourceType,
    invalidate: true
  });

  if (result.result === 'ok' || result.result === 'not found') {
    return result.result;
  }

  throw new Error(`Cloudinary destroy failed for ${options.publicId}: ${result.result || 'unknown'}`);
}

function signedDeliveryUrl(location: string): string {
  try {
    const url = new URL(location);
    const parts = url.pathname.split('/').filter(Boolean);
    const resourceIndex = parts.findIndex((part) => part === 'image' || part === 'video' || part === 'raw');
    if (resourceIndex < 0) return location;

    const resourceType = parts[resourceIndex] as CloudinaryResourceType;
    const rest = parts.slice(resourceIndex + 1);
    const deliveryType = rest[0] === 'upload' || rest[0] === 'authenticated' || rest[0] === 'private' ? rest[0] : 'upload';
    const afterType = rest[0] === deliveryType ? rest.slice(1) : rest;
    const withoutVersion = afterType[0] && /^v\d+$/.test(afterType[0]) ? afterType.slice(1) : afterType;
    const lastSegment = withoutVersion[withoutVersion.length - 1] || '';
    const format = lastSegment.match(/\.([a-z0-9]+)$/i)?.[1];
    const publicId = withoutVersion.join('/').replace(/\.[a-z0-9]+$/i, '');
    if (!publicId) return location;

    return cloudinary.url(publicId, {
      resource_type: resourceType,
      type: deliveryType,
      secure: true,
      sign_url: true,
      ...(format ? { format } : {})
    });
  } catch {
    return location;
  }
}

function storageReadError(): Error {
  const err = new Error('The stored file could not be read.');
  (err as { status?: number; code?: string }).status = 502;
  (err as { status?: number; code?: string }).code = 'STORAGE_READ_FAILED';
  return err;
}

export async function openStoredStream(location: string): Promise<NodeJS.ReadableStream> {
  if (isRemoteLocation(location)) {
    const target = signedDeliveryUrl(location);
    try {
      const response = await axios.get(target, { responseType: 'stream', timeout: 30000 });
      return response.data as NodeJS.ReadableStream;
    } catch {
      if (target !== location) {
        try {
          const response = await axios.get(location, { responseType: 'stream', timeout: 30000 });
          return response.data as NodeJS.ReadableStream;
        } catch {
          throw storageReadError();
        }
      }
      throw storageReadError();
    }
  }

  try {
    const { createReadStream } = await import('node:fs');
    return createReadStream(location);
  } catch {
    throw storageReadError();
  }
}
