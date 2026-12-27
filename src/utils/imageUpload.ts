import { DriverProfile } from '../types/prospect';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_SOURCE_BYTES = 5 * 1024 * 1024; // 5 Mo max avant redimensionnement
const MAX_DATA_URL_LENGTH = 320_000; // ~240 Ko en binaire pour rester confortable dans localStorage

export function isSafeImageDataUrl(value?: string): boolean {
  if (!value || typeof value !== 'string') return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function sanitizeDisplayWebsite(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function normalizeWebsiteUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return '';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export async function processBrandingImage(
  file: File,
  options: { maxWidth: number; maxHeight: number; preserveCrispEdges?: boolean },
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Format non pris en charge. Utilisez un fichier PNG, JPG ou WebP.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Image trop lourde (maximum 5 Mo).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(rawDataUrl);

  const srcWidth = image.naturalWidth || image.width;
  const srcHeight = image.naturalHeight || image.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Impossible de lire les dimensions de cette image.');
  }

  const ratio = Math.min(options.maxWidth / srcWidth, options.maxHeight / srcHeight, 1);
  const targetWidth = Math.max(1, Math.round(srcWidth * ratio));
  const targetHeight = Math.max(1, Math.round(srcHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Traitement d’image indisponible sur ce navigateur.');
  }

  if (options.preserveCrispEdges) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = false;
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

  // PNG préserve la transparence des logos et la netteté des QR codes
  let result = canvas.toDataURL('image/png');
  if (result.length > MAX_DATA_URL_LENGTH && !options.preserveCrispEdges) {
    const webp = canvas.toDataURL('image/webp', 0.86);
    if (webp.startsWith('data:image/webp;base64,')) {
      result = webp;
    }
  }
  if (result.length > MAX_DATA_URL_LENGTH) {
    // Dernier recours : JPEG sur fond blanc pour garantir la sauvegarde locale
    const jpgCanvas = document.createElement('canvas');
    jpgCanvas.width = targetWidth;
    jpgCanvas.height = targetHeight;
    const jpgCtx = jpgCanvas.getContext('2d');
    if (jpgCtx) {
      jpgCtx.fillStyle = '#FFFFFF';
      jpgCtx.fillRect(0, 0, targetWidth, targetHeight);
      jpgCtx.drawImage(canvas, 0, 0);
      result = jpgCanvas.toDataURL('image/jpeg', 0.85);
    }
  }

  if (!isSafeImageDataUrl(result)) {
    throw new Error('L’image convertie n’est pas valide.');
  }

  if (result.length > MAX_DATA_URL_LENGTH * 1.6) {
    throw new Error('L’image reste trop volumineuse après compression. Essayez un visuel plus simple.');
  }

  return result;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Lecture de fichier impossible.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur lors de la lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Ce fichier image semble corrompu ou invalide.'));
    img.src = src;
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildLetterheadHtml(params: {
  driver: DriverProfile;
  subject?: string;
  body: string;
  recipientCompany?: string;
  recipientName?: string;
  recipientCity?: string;
  includeBranding: boolean;
  includeRecipientBlock?: boolean;
}): string {
  const {
    driver,
    subject,
    body,
    recipientCompany,
    recipientName,
    recipientCity,
    includeBranding,
    includeRecipientBlock,
  } = params;

  const hasLogo = includeBranding && isSafeImageDataUrl(driver.logoDataUrl);
  const hasQr = includeBranding && isSafeImageDataUrl(driver.qrCodeDataUrl);
  const cleanWebsite = sanitizeDisplayWebsite(driver.website);
  const safeWebsiteHref = normalizeWebsiteUrl(driver.website);
  const websiteLinkHtml = cleanWebsite
    ? safeWebsiteHref
      ? `<a href="${escapeHtml(safeWebsiteHref)}" style="color:#0284c7;text-decoration:none;">${escapeHtml(cleanWebsite)}</a>`
      : escapeHtml(cleanWebsite)
    : '';

  const infoLines = [
    driver.fullName ? escapeHtml(driver.fullName) : '',
    [driver.phone, driver.email].filter(Boolean).map(escapeHtml).join(' · '),
    [driver.cityZone ? escapeHtml(driver.cityZone) : '', websiteLinkHtml].filter(Boolean).join(' · '),
    driver.siret ? `SIRET : ${escapeHtml(driver.siret)}` : '',
  ].filter(Boolean);

  const logoCell = hasLogo
    ? `<td style="vertical-align:middle;padding-right:14px;width:96px;"><img src="${driver.logoDataUrl}" alt="Logo" style="max-height:72px;max-width:96px;display:block;object-fit:contain;" /></td>`
    : '';

  const qrCell = hasQr
    ? `<td style="vertical-align:top;text-align:right;width:112px;padding-left:14px;">
        <div style="display:inline-block;padding:5px;border:1px solid #cbd5e1;border-radius:6px;background:#ffffff;text-align:center;">
          <img src="${driver.qrCodeDataUrl}" alt="QR Code" style="width:74px;height:74px;display:block;object-fit:contain;" />
        </div>
        ${
          driver.qrCodeLabel
            ? `<div style="font-size:10px;color:#475569;margin-top:4px;line-height:1.25;max-width:104px;margin-left:auto;">${escapeHtml(driver.qrCodeLabel)}</div>`
            : ''
        }
      </td>`
    : '';

  const headerHtml = includeBranding
    ? `<table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-family:Arial,Helvetica,sans-serif;">
        <tr>
          ${logoCell}
          <td style="vertical-align:middle;">
            <div style="font-size:17px;font-weight:700;color:#0f172a;line-height:1.2;">${escapeHtml(driver.companyName || driver.fullName || 'Chauffeur VTC')}</div>
            <div style="font-size:12px;color:#475569;line-height:1.5;margin-top:4px;">${infoLines.join('<br/>')}</div>
          </td>
          ${qrCell}
        </tr>
      </table>
      <div style="height:2px;background:linear-gradient(90deg,#00a6d6,#16a34a);margin-bottom:18px;"></div>`
    : '';

  const todayStr = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const recipientHtml =
    includeRecipientBlock && (recipientCompany || recipientName || recipientCity)
      ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-family:Arial,Helvetica,sans-serif;">
          <tr>
            <td style="vertical-align:top;font-size:12px;color:#475569;">${escapeHtml(todayStr)}</td>
            <td style="vertical-align:top;text-align:right;font-size:13px;color:#0f172a;line-height:1.45;">
              ${recipientCompany ? `<strong>${escapeHtml(recipientCompany)}</strong><br/>` : ''}
              ${recipientName ? `À l’attention de ${escapeHtml(recipientName)}<br/>` : ''}
              ${recipientCity ? `${escapeHtml(recipientCity)}` : ''}
            </td>
          </tr>
        </table>`
      : '';

  const subjectHtml = subject
    ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#0f172a;margin-bottom:16px;"><strong>Objet :</strong> ${escapeHtml(subject)}</div>`
    : '';

  const rawCtaLabel = (driver.websiteCtaLabel || 'Visiter mon site').trim();
  let bodyHtml = escapeHtml(body).replace(
    /(https?:\/\/[^\s<)"']+)/gi,
    (match) => {
      const clean = normalizeWebsiteUrl(match);
      if (!clean) return match;
      return `<a href="${escapeHtml(clean)}" style="color:#0284c7;text-decoration:underline;">${match}</a>`;
    },
  );
  if (safeWebsiteHref && rawCtaLabel) {
    const escapedLabel = escapeHtml(rawCtaLabel);
    const escapedUrl = escapeHtml(safeWebsiteHref);
    const literalPattern = `${escapedLabel} : <a href="${escapedUrl}" style="color:#0284c7;text-decoration:underline;">${escapedUrl}</a>`;
    const ctaAnchor = `<a href="${escapedUrl}" style="color:#0284c7;font-weight:700;text-decoration:underline;">${escapedLabel}</a> <span style="color:#64748b;font-size:12px;">(${escapedUrl})</span>`;
    bodyHtml = bodyHtml.replace(literalPattern, ctaAnchor);
  }
  bodyHtml = bodyHtml.replace(/\r?\n/g, '<br/>');

  return `<div style="max-width:680px;color:#1e293b;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;">
    ${headerHtml}
    ${recipientHtml}
    ${subjectHtml}
    <div>${bodyHtml}</div>
  </div>`;
}

export async function copyRichLetterhead(params: {
  driver: DriverProfile;
  subject?: string;
  body: string;
  recipientCompany?: string;
  recipientName?: string;
  recipientCity?: string;
  includeBranding: boolean;
  includeRecipientBlock?: boolean;
}): Promise<'rich' | 'plain'> {
  const plainText = params.subject ? `Objet : ${params.subject}\n\n${params.body}` : params.body;
  const htmlText = buildLetterheadHtml(params);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function') {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([htmlText], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return 'rich';
    } catch {
      // Fallback en texte brut si le navigateur restreint ClipboardItem
    }
  }

  await navigator.clipboard.writeText(plainText);
  return 'plain';
}
