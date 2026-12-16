import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { ExternalAssetId } from '../config/assetManifest';
import { getAssetDescriptor, resolveExternalAssetUrl } from '../lib/assetRegistry';

interface SmartExternalImageProps {
  assetId: ExternalAssetId | string;
  alt?: string;
  className?: string;
  eager?: boolean;
  onFallbackClick?: () => void;
}

export const SmartExternalImage: React.FC<SmartExternalImageProps> = ({
  assetId,
  alt,
  className = 'w-full h-full object-cover',
  eager,
}) => {
  const descriptor = getAssetDescriptor(assetId);
  const resolvedAlt = alt || descriptor?.alt || 'ApexNova AI visual asset';
  const [retryCount, setRetryCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const baseSrc = resolveExternalAssetUrl(assetId);
  const src =
    retryCount > 0 && baseSrc
      ? `${baseSrc}${baseSrc.includes('?') ? '&' : '?'}retry=${retryCount}`
      : baseSrc;

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    setRetryCount(0);
  }, [assetId]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={resolvedAlt}
        className={`flex flex-col items-center justify-center gap-1.5 text-center p-4 ${className}`}
        style={{
          background:
            descriptor?.fallbackGradient ||
            'linear-gradient(135deg, #0b1630 0%, #172554 55%, #060b16 100%)',
        }}
      >
        <ImageOff className="w-5 h-5 text-blue-300/80" />
        <span className="text-[11px] font-medium text-blue-100/85 max-w-[200px] leading-snug">
          {resolvedAlt}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse"
          style={{
            background:
              descriptor?.fallbackGradient ||
              'linear-gradient(135deg, #0b1630 0%, #172554 55%, #060b16 100%)',
          }}
        />
      )}
      <img
        src={src}
        alt={resolvedAlt}
        loading={eager || descriptor?.priority === 'eager' ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (retryCount < 2) {
            window.setTimeout(() => setRetryCount((c) => c + 1), 350 * (retryCount + 1));
          } else {
            setFailed(true);
          }
        }}
        className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
};
