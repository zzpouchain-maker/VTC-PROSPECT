import { useState } from 'react';
import { TrendingUp } from 'lucide-react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export function BrandMark({ size = 'md', showTagline = false, className = '' }: BrandMarkProps) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm' ? 'h-9 w-9 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-xl' : 'h-11 w-11 rounded-xl';

  return (
    <div className={`flex items-center gap-3 min-w-0 ${className}`}>
      {!imgError ? (
        <div className={`${dims} shrink-0 overflow-hidden bg-[#020B1C] ring-1 ring-cyan-400/35 shadow-[0_0_16px_rgba(0,212,255,0.16)]`}>
          <img
            src="/assets/aistudio/image_444f1be9.png"
            alt="Logo VTC-PROSPECT"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={() => setImgError(true)}
          />
        </div>
      ) : (
        <div className={`${dims} shrink-0 flex items-center justify-center growth-gradient-bg text-[#030A18] font-bold`}>
          <TrendingUp className="h-5 w-5" />
        </div>
      )}

      <div className="min-w-0 leading-tight">
        <div className="font-display font-extrabold tracking-tight text-[17px] whitespace-nowrap truncate">
          <span className="text-slate-100">VTC-</span>
          <span className="text-[#00D4FF]">PROSPECT</span>
        </div>
        {showTagline && (
          <div className="text-[11px] text-slate-400 whitespace-nowrap truncate mt-0.5">
            Trouver des clients professionnels
          </div>
        )}
      </div>
    </div>
  );
}
