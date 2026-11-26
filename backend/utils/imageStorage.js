const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const AppError = require('./AppError');

const uploadsDirectory = path.join(__dirname, '..', 'uploads');
const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function cloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

async function uploadImage(buffer, folder) {
  const { fileTypeFromBuffer } = await import('file-type');
  const detected = await fileTypeFromBuffer(buffer);
  const extension = detected && allowedTypes.get(detected.mime);
  if (!extension) {
    throw new AppError('Only JPEG, PNG, and WebP image files are allowed', 400);
  }

  if (cloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });

    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `dineflow/${folder}`, resource_type: 'image', allowed_formats: ['jpg', 'png', 'webp'] },
        (error, uploaded) => error ? reject(error) : resolve(uploaded)
      );
      stream.end(buffer);
    });

    return { imageUrl: result.secure_url, imagePublicId: `cloudinary:${result.public_id}` };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new AppError('Cloudinary must be configured for production image uploads', 503);
  }

  const fileId = `${crypto.randomUUID()}.${extension}`;
  const directory = path.join(uploadsDirectory, folder);
  await fs.promises.mkdir(directory, { recursive: true });
  await fs.promises.writeFile(path.join(directory, fileId), buffer, { flag: 'wx' });
  return { imageUrl: `/uploads/${folder}/${fileId}`, imagePublicId: `local:${folder}/${fileId}` };
}

async function deleteImage(imagePublicId) {
  if (!imagePublicId) return;

  if (imagePublicId.startsWith('cloudinary:')) {
    if (!cloudinaryConfigured()) throw new AppError('Cloudinary is not configured for image cleanup', 503);
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    const publicId = imagePublicId.slice('cloudinary:'.length);
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new AppError('Cloudinary image cleanup failed', 502);
    }
    return;
  }

  if (imagePublicId.startsWith('local:')) {
    const relativePath = imagePublicId.slice('local:'.length);
    const safePath = path.resolve(uploadsDirectory, relativePath);
    if (!safePath.startsWith(`${uploadsDirectory}${path.sep}`)) {
      throw new AppError('Invalid local image identifier', 400);
    }
    await fs.promises.rm(safePath, { force: true });
  }
}

module.exports = { uploadImage, deleteImage, uploadsDirectory };
