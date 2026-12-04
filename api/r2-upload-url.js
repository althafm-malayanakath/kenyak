import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicUrl = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');

  const missing = [];
  if (!accountId) missing.push('R2_ACCOUNT_ID');
  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
  if (!bucketName) missing.push('R2_BUCKET_NAME');
  if (!publicUrl) missing.push('R2_PUBLIC_URL');

  return {
    configured: missing.length === 0,
    missing,
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl
  };
}

export default async function handler(req, res) {
  const config = getR2Config();

  // GET: Health / Configuration check for Admin Dashboard
  if (req.method === 'GET') {
    return res.status(200).json({
      configured: config.configured,
      bucket: config.bucketName || null,
      publicUrl: config.publicUrl || null,
      missing: config.missing
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!config.configured) {
    return res.status(503).json({
      error: 'Cloudflare R2 is not configured yet.',
      missing: config.missing,
      configured: false
    });
  }

  try {
    const { filename, contentType, folder = 'uploads' } = req.body || {};

    if (!filename || !contentType) {
      return res.status(400).json({ error: 'filename and contentType are required.' });
    }

    const allowedPrefix = contentType.startsWith('image/') || contentType.startsWith('video/');
    if (!allowedPrefix) {
      return res.status(400).json({ error: 'Only image and video uploads are allowed.' });
    }

    const safeFolder = ['stickers', 'hero', 'uploads'].includes(folder) ? folder : 'uploads';
    const cleanName = filename
      .toLowerCase()
      .replace(/[^a-z0-9.\-_]/g, '-')
      .replace(/-+/g, '-');
    const objectKey = `${safeFolder}/${Date.now()}-${cleanName}`;

    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      }
    });

    const command = new PutObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
      ContentType: contentType
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    const publicUrl = `${config.publicUrl}/${objectKey}`;

    return res.status(200).json({
      configured: true,
      uploadUrl,
      publicUrl,
      key: objectKey
    });
  } catch (err) {
    console.error('R2 presign error:', err);
    return res.status(500).json({
      error: err.message || 'Failed to generate R2 upload URL.'
    });
  }
}
