/**
 * Media upload helper:
 * 1. Tries Cloudflare R2 via /api/r2-upload-url (presigned PUT directly to R2)
 * 2. Falls back cleanly for images using Canvas compression (Data URL) if R2 keys aren't wired in Vercel yet
 */

export async function checkR2Status() {
  try {
    const res = await fetch('/api/r2-upload-url', { method: 'GET' });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { configured: false, reason: 'Vercel API route not active in local Vite dev' };
    }
    const data = await res.json();
    return {
      configured: Boolean(data.configured),
      bucket: data.bucket || null,
      publicUrl: data.publicUrl || null,
      missing: data.missing || []
    };
  } catch {
    return { configured: false, reason: 'Could not reach /api/r2-upload-url' };
  }
}

export function compressImageToDataUrl(file, maxDim = 900) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const isPng = file.type === 'image/png';
        resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.85));
      };
      img.onerror = () => resolve(reader.result);
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadMediaAsset(file, folder = 'stickers', onProgress) {
  if (!file) throw new Error('No file selected.');
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');

  if (!isVideo && !isImage) {
    throw new Error('Please upload an image (PNG/JPG/WebP) or video (MP4/WebM).');
  }

  onProgress?.(15);

  // Attempt presigned Cloudflare R2 upload first
  try {
    const presignRes = await fetch('/api/r2-upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type,
        folder
      })
    });

    const contentType = presignRes.headers.get('content-type') || '';
    if (presignRes.ok && contentType.includes('application/json')) {
      const { uploadUrl, publicUrl } = await presignRes.json();
      onProgress?.(45);

      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file
      });

      if (!putRes.ok) {
        throw new Error(`R2 upload failed (${putRes.status}). Check your R2 CORS policy.`);
      }

      onProgress?.(100);
      return {
        url: publicUrl,
        storage: 'r2',
        message: 'Uploaded cleanly to Cloudflare R2!'
      };
    }
  } catch (err) {
    // Only surface actual R2 CORS/network failure if R2 was reached; otherwise fall through for fallback
    if (err.message && err.message.includes('R2 CORS')) {
      throw err;
    }
  }

  // Fallback when R2 keys aren't configured yet
  if (isVideo) {
    throw new Error(
      'Video uploads require Cloudflare R2 keys in Vercel (videos exceed Firestore’s 1 MB limit). Add R2 env vars or paste a hosted MP4 URL.'
    );
  }

  onProgress?.(60);
  const dataUrl = await compressImageToDataUrl(file, folder === 'hero' ? 1400 : 800);
  onProgress?.(100);

  return {
    url: dataUrl,
    storage: 'fallback',
    message: 'R2 not configured yet — compressed image saved directly in DB.'
  };
}
