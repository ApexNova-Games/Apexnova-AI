import React, { useState } from 'react';

interface ApexLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Official APEXNOVA AI main app icon (Neon Robot Chatbot emblem).
 * Uses the user's official Neon Robot logo with BASE_URL resolution and automatic
 * fallback to pwa-192x192.png across root Web/PWA, Capacitor, Electron, and itch.io builds.
 */
export const ApexLogo: React.FC<ApexLogoProps> = ({ size = 28, className = '', glow = false }) => {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const primarySrc = `${normalizedBase}assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png`;
  const fallbackSrc = `${normalizedBase}pwa-192x192.png`;
  const [imgSrc, setImgSrc] = useState(primarySrc);

  return (
    <img
      src={imgSrc}
      onError={() => {
        if (imgSrc !== fallbackSrc) setImgSrc(fallbackSrc);
      }}
      alt="APEXNOVA AI"
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      className={`inline-block shrink-0 rounded-[24%] object-cover select-none ${
        glow
          ? 'shadow-[0_0_24px_rgba(99,102,241,0.55),0_0_40px_rgba(236,72,153,0.36)] ring-1 ring-white/20'
          : 'ring-1 ring-white/10'
      } ${className}`}
      style={{ width: size, height: size }}
    />
  );
};
