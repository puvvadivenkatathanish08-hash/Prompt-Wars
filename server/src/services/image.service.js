import crypto from 'node:crypto';
import sharp from 'sharp';
import { getSupabaseClients } from '../config/supabase.js';
import { AppError, logger } from '../utils/logger.js';

const FORMAT_MAP = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
};

export function createImageService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;

  async function sanitizeAndResizeImage(buffer) {
    let meta;
    try {
      meta = await sharp(buffer).metadata();
    } catch {
      throw new AppError('Uploaded file is not a valid or supported image', 400, 'INVALID_IMAGE_DATA');
    }

    const formatInfo = FORMAT_MAP[meta.format];
    if (!formatInfo) {
      throw new AppError(
        'Unsupported image format. Please upload JPEG, PNG, or WebP.',
        400,
        'INVALID_IMAGE_FORMAT'
      );
    }

    // .rotate() honors orientation, omitting .withMetadata() strips all EXIF GPS & camera metadata
    let cleanedPipeline = sharp(buffer).rotate();
    if (meta.format === 'jpeg') {
      cleanedPipeline = cleanedPipeline.jpeg({ quality: 88, mozjpeg: true });
    } else if (meta.format === 'png') {
      cleanedPipeline = cleanedPipeline.png({ compressionLevel: 8 });
    } else {
      cleanedPipeline = cleanedPipeline.webp({ quality: 86 });
    }

    const cleanedBuffer = await cleanedPipeline.toBuffer();

    const thumbnailBuffer = await sharp(buffer)
      .rotate()
      .resize(420, 420, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();

    return {
      cleanedBuffer,
      thumbnailBuffer,
      mimeType: formatInfo.mime,
      ext: formatInfo.ext,
      sizeBytes: cleanedBuffer.length,
    };
  }

  async function processAndUploadImages({
    files = [],
    itemType,
    itemId,
    userId,
    isDemo = false,
  }) {
    if (!files || files.length === 0) {
      return [];
    }

    if (!supabaseAdmin) {
      throw new AppError('Supabase Storage is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }

    if (files.length > 5) {
      throw new AppError('Maximum 5 images allowed per report', 400, 'TOO_MANY_FILES');
    }

    const insertedRows = [];

    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      const processed = await sanitizeAndResizeImage(file.buffer);
      const imageUuid = crypto.randomUUID();
      const storagePath = `${userId}/${itemType}/${itemId}/${imageUuid}.${processed.ext}`;
      const thumbnailPath = `${userId}/${itemType}/${itemId}/thumb_${imageUuid}.webp`;

      const { error: uploadErr } = await supabaseAdmin.storage
        .from('item-images')
        .upload(storagePath, processed.cleanedBuffer, {
          contentType: processed.mimeType,
          upsert: false,
        });

      if (uploadErr) {
        throw new AppError(`Image upload failed: ${uploadErr.message}`, 500, 'STORAGE_UPLOAD_ERROR');
      }

      const { error: thumbErr } = await supabaseAdmin.storage
        .from('item-thumbnails')
        .upload(thumbnailPath, processed.thumbnailBuffer, {
          contentType: 'image/webp',
          upsert: false,
        });

      if (thumbErr) {
        logger.warn('Thumbnail upload warning', { thumbnailPath, error: thumbErr.message });
      }

      const recordPayload = {
        item_type: itemType,
        lost_item_id: itemType === 'lost' ? itemId : null,
        found_item_id: itemType === 'found' ? itemId : null,
        uploaded_by: userId,
        storage_bucket: 'item-images',
        storage_path: storagePath,
        thumbnail_path: thumbErr ? null : thumbnailPath,
        original_filename: file.originalname || `image-${idx + 1}.${processed.ext}`,
        mime_type: processed.mimeType,
        file_size_bytes: Math.min(processed.sizeBytes, 5242880),
        display_order: idx,
        is_primary: idx === 0,
        exif_stripped: true,
        is_demo: isDemo,
      };

      const { data: row, error: dbErr } = await supabaseAdmin
        .from('item_images')
        .insert(recordPayload)
        .select('*')
        .single();

      if (dbErr) {
        throw new AppError(`Failed to save image metadata: ${dbErr.message}`, 500, 'DB_ERROR');
      }

      insertedRows.push(row);
    }

    return insertedRows;
  }

  async function getSignedUrlForRecord(imageRow, variant = 'thumbnail', expiresInSeconds = 3600) {
    if (!imageRow) return null;

    const targetPath =
      variant === 'thumbnail' && imageRow.thumbnail_path
        ? imageRow.thumbnail_path
        : imageRow.storage_path;

    const targetBucket =
      variant === 'thumbnail' && imageRow.thumbnail_path
        ? 'item-thumbnails'
        : imageRow.storage_bucket || 'item-images';

    if (!targetPath) return null;

    if (targetPath.startsWith('demo://')) {
      const slug = targetPath.replace('demo://', '');
      return `/api/v1/items/demo-asset/${encodeURIComponent(slug)}`;
    }

    if (!supabaseAdmin) return null;

    const { data, error } = await supabaseAdmin.storage
      .from(targetBucket)
      .createSignedUrl(targetPath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return null;
    }

    return data.signedUrl;
  }

  return {
    sanitizeAndResizeImage,
    processAndUploadImages,
    getSignedUrlForRecord,
  };
}
