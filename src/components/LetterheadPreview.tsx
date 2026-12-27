import { Globe, Mail, MapPin, Phone, QrCode, Image as ImageIcon } from 'lucide-react';
import { DriverProfile } from '../types/prospect';
import {
  isSafeImageDataUrl,
  normalizeWebsiteUrl,
  sanitizeDisplayWebsite,
} from '../utils/imageUpload';

interface LetterheadPreviewProps {
  driver: DriverProfile;
  subject?: string;
  body?: string;
  recipientCompany?: string;
  recipientName?: string;
  recipientCity?: string;
  showRecipient?: boolean;
  showPlaceholders?: boolean;
  compact?: boolean;
  className?: string;
}

export function LetterheadPreview({
  driver,
  subject,
  body,
  recipientCompany,
  recipientName,
  recipientCity,
  showRecipient = false,
  showPlaceholders = false,
  compact = false,
  className = '',
}: LetterheadPreviewProps) {
  const hasLogo = isSafeImageDataUrl(driver.logoDataUrl);
  const hasQr = isSafeImageDataUrl(driver.qrCodeDataUrl);
  const cleanWebsite = sanitizeDisplayWebsite(driver.website);
  const safeWebsiteUrl = normalizeWebsiteUrl(driver.website);
  const ctaLabel = (driver.websiteCtaLabel || 'Visiter mon site').trim() || 'Visiter mon site';

  const renderBodyLine = (line: string, idx: number) => {
    const exactCtaLine = safeWebsiteUrl ? `${ctaLabel} : ${safeWebsiteUrl}` : '';
    if (exactCtaLine && line.trim() === exactCtaLine) {
      return (
        <span key={idx}>
          <a
            href={safeWebsiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-sky-700 underline hover:text-sky-900"
          >
            {ctaLabel}
          </a>{' '}
          <span className="text-xs text-slate-500">({safeWebsiteUrl})</span>
        </span>
      );
    }

    const parts = line.split(/(https?:\/\/[^\s<)"']+)/gi);
    return (
      <span key={idx}>
        {parts.map((part, pIdx) => {
          if (/^https?:\/\//i.test(part)) {
            const href = normalizeWebsiteUrl(part);
            if (href) {
              return (
                <a
                  key={pIdx}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-700 underline hover:text-sky-900 break-all"
                >
                  {part}
                </a>
              );
            }
          }
          return part;
        })}
      </span>
    );
  };

  const todayLong = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const hasAnyRecipient = Boolean(recipientCompany || recipientName || recipientCity);

  return (
    <div
      className={`rounded-xl bg-white text-slate-900 border border-slate-200 shadow-lg overflow-hidden ${className}`}
    >
      {/* Top thin executive accent bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A]" />

      <div className={compact ? 'p-4 sm:p-5' : 'p-6 sm:p-8'}>
        {/* Letterhead header row */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200">
          {/* Left: Logo + company coordinates */}
          <div className="flex items-start gap-4 min-w-0 flex-1">
            {hasLogo ? (
              <img
                src={driver.logoDataUrl}
                alt={`Logo ${driver.companyName || driver.fullName}`}
                className={`${
                  compact ? 'max-h-14 max-w-[92px]' : 'max-h-[74px] max-w-[120px]'
                } w-auto object-contain shrink-0 rounded`}
              />
            ) : showPlaceholders ? (
              <div
                className={`${
                  compact ? 'h-14 w-20' : 'h-[70px] w-24'
                } shrink-0 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-[10px] font-medium gap-1`}
              >
                <ImageIcon className="h-4 w-4" />
                <span>Votre logo</span>
              </div>
            ) : null}

            <div className="min-w-0">
              <div className={`${compact ? 'text-base' : 'text-lg'} font-bold text-slate-950 leading-tight`}>
                {driver.companyName || driver.fullName || 'Votre société VTC'}
              </div>
              {driver.companyName && driver.fullName && (
                <div className="text-xs font-medium text-slate-700 mt-0.5">
                  {driver.fullName}
                  <span className="text-slate-400"> · Chauffeur privé VTC</span>
                </div>
              )}

              <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-slate-600">
                {driver.phone && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="h-3 w-3 text-sky-600 shrink-0" />
                    {driver.phone}
                  </span>
                )}
                {driver.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3 w-3 text-sky-600 shrink-0" />
                    {driver.email}
                  </span>
                )}
                {driver.cityZone && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-emerald-600 shrink-0" />
                    {driver.cityZone}
                  </span>
                )}
                {cleanWebsite && (
                  safeWebsiteUrl ? (
                    <a
                      href={safeWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                    >
                      <Globe className="h-3 w-3 text-sky-600 shrink-0" />
                      {cleanWebsite}
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Globe className="h-3 w-3 text-sky-600 shrink-0" />
                      {cleanWebsite}
                    </span>
                  )
                )}
              </div>

              {driver.siret && (
                <div className="mt-1 text-[10.5px] text-slate-400 font-mono tabular-nums">
                  SIRET : {driver.siret}
                </div>
              )}
            </div>
          </div>

          {/* Right: QR code block */}
          {hasQr ? (
            <div className="shrink-0 flex sm:flex-col items-center gap-2.5 sm:gap-1 self-start sm:self-auto">
              <div className="p-1.5 rounded-lg border border-slate-200 bg-white shadow-xs">
                <img
                  src={driver.qrCodeDataUrl}
                  alt="QR code de contact"
                  className={`${compact ? 'h-16 w-16' : 'h-[76px] w-[76px]'} object-contain block`}
                />
              </div>
              {driver.qrCodeLabel && (
                <div className="text-[10px] leading-tight text-slate-500 sm:text-center max-w-[104px]">
                  {driver.qrCodeLabel}
                </div>
              )}
            </div>
          ) : showPlaceholders ? (
            <div className="shrink-0 flex flex-col items-center gap-1">
              <div
                className={`${
                  compact ? 'h-16 w-16' : 'h-[76px] w-[76px]'
                } rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-[9.5px] font-medium gap-1`}
              >
                <QrCode className="h-4 w-4" />
                <span>QR code</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Optional recipient & date row */}
        {showRecipient && (
          <div className="mt-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
            <div className="text-slate-500">
              {driver.cityZone ? `${driver.cityZone.split('&')[0].trim()}, le ` : 'Le '}
              {todayLong}
            </div>
            {hasAnyRecipient && (
              <div className="sm:text-right text-slate-900 leading-relaxed">
                {recipientCompany && <div className="font-bold">{recipientCompany}</div>}
                {recipientName && <div>À l’attention de {recipientName}</div>}
                {recipientCity && <div className="text-slate-600">{recipientCity}</div>}
              </div>
            )}
          </div>
        )}

        {/* Subject line */}
        {subject && (
          <div className="mt-5 text-[13px] text-slate-900 bg-slate-50 border-l-3 border-sky-600 px-3 py-2 rounded-r">
            <span className="font-bold">Objet : </span>
            {subject}
          </div>
        )}

        {/* Letter body */}
        {body !== undefined && (
          <div className="mt-5 text-[13.5px] leading-[1.68] text-slate-800 whitespace-pre-wrap break-words">
            {body.split('\n').map((line, idx, arr) => (
              <span key={idx}>
                {renderBodyLine(line, idx)}
                {idx < arr.length - 1 ? '\n' : null}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
