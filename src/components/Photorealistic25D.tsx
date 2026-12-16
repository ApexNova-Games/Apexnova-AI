import React, { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { AIModeId } from '../types/apex';
import { ApexLogo } from './ApexLogo';
import { APEX_EASE } from './MotionPrimitives';

/**
 * Interactive 2.5D Depth Stage Frame
 * Renders studio photography with subtle mouse-tracked 3D perspective tilt,
 * moving optical glass specular sheen, machined metallic edge rim, and optional
 * elevated 2.5D architectural caption plate (translateZ). Zero blur filters over imagery.
 */
export const DepthStageFrame: React.FC<{
  src: string;
  alt: string;
  aspectClass: string;
  priority?: boolean;
  caption?: string;
  specLabel?: string;
}> = ({ src, alt, aspectClass, priority = false, caption, specLabel }) => {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 25, active: false });
  const resolvedSrc =
    src && retry > 0 ? `${src}${src.includes('?') ? '&' : '?'}retry=${retry}` : src;

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width; // 0..1
    const ny = (e.clientY - rect.top) / rect.height; // 0..1
    const ry = (nx - 0.5) * 9.5; // crisp subtle 3D yaw
    const rx = (0.5 - ny) * 7.5; // crisp subtle 3D pitch
    setTilt({
      rx,
      ry,
      gx: Math.round(nx * 100),
      gy: Math.round(ny * 100),
      active: true,
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 22, active: false });
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.4, ease: APEX_EASE }}
      className="relative"
      style={{ perspective: '1250px' }}
    >
      <div
        ref={frameRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`group relative w-full ${aspectClass} rounded-2xl border border-slate-300/80 dark:border-[#243456] bg-[#060A12] shadow-[0_24px_64px_-18px_rgba(4,9,22,0.52)] dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.82)]`}
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transition: tilt.active
            ? 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
      >
        {/* Crisp clipped studio photograph container */}
        <div className="relative w-full h-full overflow-hidden rounded-2xl">
          {!resolvedSrc || failed ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#071024] via-[#0C1833] to-[#050914] p-8 text-center">
              <ApexLogo size={52} glow />
              <div className="mt-4 font-display text-sm font-semibold tracking-[0.22em] text-blue-300">
                ApexNova AI
              </div>
              <p className="mt-1 text-xs text-slate-400 max-w-xs">{alt}</p>
            </div>
          ) : (
            <img
              src={resolvedSrc}
              alt={alt}
              referrerPolicy="no-referrer"
              loading={priority ? 'eager' : 'lazy'}
              decoding={priority ? 'sync' : 'async'}
              onError={() => {
                if (retry < 2) {
                  window.setTimeout(() => setRetry((r) => r + 1), 350 * (retry + 1));
                } else {
                  setFailed(true);
                }
              }}
              className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          )}

          {/* Razor-crisp top machined metallic edge highlight */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent 4%, rgba(226,238,255,0.55) 35%, rgba(255,255,255,0.75) 50%, rgba(148,184,255,0.45) 70%, transparent 96%)',
            }}
            aria-hidden="true"
          />

          {/* Live pointer-tracked optical glass specular reflection (zero blur) */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: tilt.active ? 1 : 0.25,
              background: `radial-gradient(circle 420px at ${tilt.gx}% ${tilt.gy}%, rgba(220,236,255,0.16), rgba(98,132,255,0.05) 38%, transparent 72%)`,
            }}
            aria-hidden="true"
          />

          {/* Subtle bottom architectural vignette only when caption is provided */}
          {(caption || specLabel) && (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#04070E]/90 via-[#04070E]/40 to-transparent"
              aria-hidden="true"
            />
          )}
        </div>

        {/* Elevated 2.5D Floating Machined Spec Plate (true translateZ parallax depth!) */}
        {(caption || specLabel) && (
          <div
            className="pointer-events-none absolute left-3.5 right-3.5 bottom-3.5 flex items-end justify-between gap-3"
            style={{ transform: 'translateZ(28px)' }}
          >
            {caption && (
              <div className="rounded-lg border border-white/15 bg-[#070C17]/92 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-slate-100 shadow-lg">
                {caption}
              </div>
            )}
            {specLabel && (
              <div className="hidden sm:block rounded-lg border border-white/12 bg-[#070C17]/88 px-2.5 py-1.5 font-mono text-[10px] tracking-[0.14em] uppercase text-[#9AB8FF] shadow-lg">
                {specLabel}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};

interface ModeVisualSpec {
  accentHex: string;
  secondaryHex: string;
  waferLabel: string;
  layerSpread: number;
  ringRotation: number;
}

const MODE_SCULPTURE_SPECS: Record<AIModeId, ModeVisualSpec> = {
  instant: {
    accentHex: '#38BDF8',
    secondaryHex: '#2E7BFF',
    waferLabel: 'LOW-LATENCY STREAM CORE',
    layerSpread: 1.0,
    ringRotation: 0,
  },
  thinking: {
    accentHex: '#818CF8',
    secondaryHex: '#4F46E5',
    waferLabel: 'DEEP REASONING MATRIX',
    layerSpread: 1.32,
    ringRotation: 30,
  },
  research: {
    accentHex: '#22D3EE',
    secondaryHex: '#0EA5E9',
    waferLabel: 'GROUNDED SEARCH OPTICS',
    layerSpread: 1.18,
    ringRotation: 60,
  },
  coding: {
    accentHex: '#60A5FA',
    secondaryHex: '#6366F1',
    waferLabel: 'LIVE STUDIO COMPILER DIE',
    layerSpread: 1.25,
    ringRotation: 15,
  },
  study: {
    accentHex: '#34D399',
    secondaryHex: '#059669',
    waferLabel: 'ADAPTIVE TUTOR ENGINE',
    layerSpread: 1.12,
    ringRotation: 45,
  },
  creative: {
    accentHex: '#C084FC',
    secondaryHex: '#9333EA',
    waferLabel: 'SYNTHESIS ATELIER PRISM',
    layerSpread: 1.28,
    ringRotation: 75,
  },
  data: {
    accentHex: '#F59E0B',
    secondaryHex: '#D97706',
    waferLabel: 'STRUCTURED DATASET PARSER',
    layerSpread: 1.2,
    ringRotation: 90,
  },
};

/**
 * Interactive 2.5D Multi-Plane Optical Silicon Compute Stack
 * True 5-layer CSS-3D isometric hardware sculpture that physically separates layers,
 * rotates optical rings, and tracks cursor angle in 3D space across all 7 AI Modes.
 */
export const Interactive25DModeSculpture: React.FC<{
  modeId: AIModeId;
  modeLabel: string;
}> = ({ modeId, modeLabel }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 52, rz: -32, hover: false });
  const spec = MODE_SCULPTURE_SPECS[modeId];

  const handleMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: 52 - ny * 22,
      rz: -32 + nx * 36,
      hover: true,
    });
  }, []);

  const handleLeave = useCallback(() => {
    setTilt({ rx: 52, rz: -32, hover: false });
  }, []);

  const zMul = spec.layerSpread * (tilt.hover ? 1.38 : 1.0);

  return (
    <div
      ref={stageRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className="relative w-full h-[210px] sm:h-[228px] rounded-xl border border-slate-200/90 dark:border-[#1E2E52] bg-[#060A14] overflow-hidden select-none cursor-grab active:cursor-grabbing"
      style={{ perspective: '950px' }}
    >
      {/* Crisp architectural studio blueprint floor grid (sharp 1px hairlines, zero blur) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,176,225,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,176,225,0.14) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
        aria-hidden="true"
      />

      {/* Clean studio overhead key-light reflection strip */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background: `linear-gradient(90deg, transparent, ${spec.accentHex}, transparent)`,
        }}
        aria-hidden="true"
      />

      {/* Corner hardware calibration label */}
      <div className="pointer-events-none absolute top-3 left-3.5 right-3.5 flex items-center justify-between text-[10px] font-mono tracking-[0.16em] uppercase">
        <span className="text-slate-400">2.5D OPTICAL STACK</span>
        <span style={{ color: spec.accentHex }}>{spec.waferLabel}</span>
      </div>

      {/* 5-Layer Isometric 2.5D Hardware Sprite Assembly */}
      <div className="w-full h-full flex items-center justify-center pt-4">
        <div
          className="relative w-36 h-36 sm:w-40 sm:h-40"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${tilt.rx.toFixed(1)}deg) rotateZ(${tilt.rz.toFixed(1)}deg)`,
            transition: tilt.hover
              ? 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* LAYER 0: Grounded Dark Basalt Plinth + Cast Contact Shadow */}
          <div
            className="absolute inset-0 rounded-2xl border border-slate-700/70 bg-gradient-to-br from-[#121824] via-[#0A0E17] to-[#05070D]"
            style={{
              transform: 'translateZ(0px)',
              boxShadow: '18px 22px 34px rgba(0,0,0,0.85)',
            }}
          />

          {/* LAYER 1: CNC-Milled Brushed Titanium Heatsink Frame */}
          <div
            className="absolute inset-1.5 rounded-xl border border-slate-400/55 bg-gradient-to-br from-[#2B3548] via-[#171E2C] to-[#0D121C] transition-transform duration-300"
            style={{
              transform: `translateZ(${Math.round(14 * zMul)}px)`,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.32), 0 8px 18px rgba(0,0,0,0.55)',
            }}
          >
            {/* 4 Precision Corner Micro-Screws */}
            <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-slate-300/80" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-slate-300/80" />
            <span className="absolute bottom-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-slate-300/80" />
            <span className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-slate-300/80" />
          </div>

          {/* LAYER 2: Lithographed Neural Silicon Processor Die (Crisp SVG Bus Traces) */}
          <div
            className="absolute inset-3.5 rounded-lg border bg-[#070C17] flex items-center justify-center transition-transform duration-300"
            style={{
              borderColor: `${spec.accentHex}75`,
              transform: `translateZ(${Math.round(28 * zMul)}px)`,
              boxShadow: `0 6px 18px rgba(0,0,0,0.6), inset 0 0 14px ${spec.accentHex}24`,
            }}
          >
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full p-1.5"
              fill="none"
              aria-hidden="true"
            >
              {/* Crisp orthogonal semiconductor traces */}
              <rect x="10" y="10" width="80" height="80" rx="6" stroke={spec.accentHex} strokeOpacity="0.45" strokeWidth="1.2" />
              <rect x="24" y="24" width="52" height="52" rx="4" stroke={spec.accentHex} strokeOpacity="0.7" strokeWidth="1.4" />
              <path
                d="M50 10V24 M50 76V90 M10 50H24 M76 50H90 M32 10V24 M68 10V24 M32 76V90 M68 76V90 M10 32H24 M10 68H24 M76 32H90 M76 68H90"
                stroke={spec.accentHex}
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              <polygon
                points="50,31 66,40.5 66,59.5 50,69 34,59.5 34,40.5"
                fill={`${spec.secondaryHex}30`}
                stroke={spec.accentHex}
                strokeWidth="1.6"
              />
              <circle cx="50" cy="50" r="5" fill={spec.accentHex} />
            </svg>
          </div>

          {/* LAYER 3: Smoked Sapphire Optical Glass Prism Cover */}
          <div
            className="absolute inset-2.5 rounded-xl border border-white/30 transition-transform duration-300"
            style={{
              transform: `translateZ(${Math.round(42 * zMul)}px)`,
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(16,24,42,0.28) 42%, rgba(90,125,255,0.14) 100%)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.45)',
            }}
          />

          {/* LAYER 4: Elevated Floating Optical Hex Reticle (Rotates dynamically per AI mode) */}
          <div
            className="absolute inset-5 flex items-center justify-center transition-transform duration-500"
            style={{
              transform: `translateZ(${Math.round(56 * zMul)}px) rotateZ(${spec.ringRotation}deg)`,
            }}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
              <polygon
                points="50,6 88,28 88,72 50,94 12,72 12,28"
                stroke={spec.accentHex}
                strokeWidth="2.2"
                fill="none"
              />
              <polygon
                points="50,18 78,34 78,66 50,82 22,66 22,34"
                stroke="#E2ECFF"
                strokeOpacity="0.6"
                strokeWidth="1"
                fill="none"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Hint */}
      <div className="pointer-events-none absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between text-[10px] text-slate-400">
        <span className="font-semibold text-slate-200">{modeLabel}</span>
        <span>Move cursor to tilt 2.5D hardware layers</span>
      </div>
    </div>
  );
};

export type HardwareSpriteKind = 'pwa' | 'mobile' | 'silicon' | 'vault';

/**
 * Interactive 2.5D Sculptural Hardware Sprite Card
 * Used in the 4-column Platform Architecture grid so each platform card features
 * a crisp, multi-layered 2.5D hardware sprite instead of a flat icon box.
 */
export const Hardware25DSpriteCard: React.FC<{
  kind: HardwareSpriteKind;
  title: string;
  detail: string;
}> = ({ kind, title, detail }) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, active: false });

  const handleMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -ny * 10,
      ry: nx * 12,
      active: true,
    });
  }, []);

  const handleLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, active: false });
  }, []);

  return (
    <div style={{ perspective: '950px' }} className="h-full">
      <div
        ref={cardRef}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className="group h-full rounded-2xl border border-slate-200/90 dark:border-[#1D2C4F] bg-white dark:bg-[#091020] p-5 flex flex-col justify-between shadow-sm hover:border-[#2E7BFF]/60 hover:shadow-[0_18px_45px_-16px_rgba(30,64,175,0.28)]"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transition: tilt.active
            ? 'transform 90ms ease-out, border-color 200ms'
            : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), border-color 200ms',
        }}
      >
        {/* Sculpted 2.5D Hardware Sprite Stage */}
        <div
          className="relative h-28 w-full rounded-xl border border-slate-200/80 dark:border-[#1A2847] bg-gradient-to-br from-[#0A101E] via-[#0D162A] to-[#060912] overflow-hidden flex items-center justify-center mb-4"
          style={{ perspective: '600px' }}
        >
          {/* Subtle architectural studio grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(160,185,235,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(160,185,235,0.16) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
            aria-hidden="true"
          />

          {kind === 'pwa' && (
            <div
              className="relative w-28 h-16"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(22deg) rotateY(${tilt.active ? -12 + tilt.ry : -16}deg)`,
                transition: 'transform 220ms ease-out',
              }}
            >
              {/* Back brushed-aluminum display shell */}
              <div
                className="absolute inset-0 rounded-lg border border-slate-400/50 bg-gradient-to-br from-[#2B374E] to-[#0F1624] shadow-xl"
                style={{ transform: 'translateZ(0px)' }}
              />
              {/* Smoked OLED glass display plane */}
              <div
                className="absolute inset-1 rounded-md border border-blue-400/45 bg-gradient-to-br from-[#0B162C] via-[#102246] to-[#070E1D] p-1.5 flex flex-col justify-between"
                style={{ transform: 'translateZ(10px)' }}
              >
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400/80" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500/80" />
                  <span className="h-1 flex-1 rounded bg-blue-400/35 ml-1" />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <div className="col-span-2 h-6 rounded bg-blue-500/25 border border-blue-400/35" />
                  <div className="h-6 rounded bg-indigo-500/25 border border-indigo-400/35" />
                </div>
              </div>
              {/* Floating elevated 2.5D foreground lens bar */}
              <div
                className="absolute -right-2 -bottom-2 w-12 h-6 rounded-md border border-sky-300/60 bg-[#0D1A34]/95 shadow-lg flex items-center justify-center"
                style={{ transform: 'translateZ(24px)' }}
              >
                <span className="text-[8px] font-mono font-bold tracking-widest text-sky-300">PWA</span>
              </div>
            </div>
          )}

          {kind === 'mobile' && (
            <div
              className="relative w-14 h-22"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(24deg) rotateY(${tilt.active ? 14 + tilt.ry : 18}deg) rotateZ(-8deg)`,
                transition: 'transform 220ms ease-out',
              }}
            >
              {/* Machined Titanium Chassis */}
              <div
                className="absolute inset-0 rounded-[14px] border-2 border-slate-400/60 bg-gradient-to-b from-[#2A3346] to-[#0D121D] shadow-2xl"
                style={{ transform: 'translateZ(0px)' }}
              />
              {/* Obsidian Glass Screen */}
              <div
                className="absolute inset-1 rounded-[10px] border border-white/20 bg-gradient-to-br from-[#0F1B36] via-[#091122] to-[#050811] p-1.5 flex flex-col justify-between"
                style={{ transform: 'translateZ(8px)' }}
              >
                <div className="w-5 h-1 rounded-full bg-slate-400/50 mx-auto" />
                <div className="space-y-1">
                  <div className="h-3 rounded bg-indigo-500/35 border border-indigo-300/35" />
                  <div className="h-2 w-3/4 rounded bg-sky-400/30" />
                </div>
                <div className="w-6 h-0.5 rounded-full bg-white/40 mx-auto" />
              </div>
              {/* Floating Sapphire Optical Camera Ring */}
              <div
                className="absolute -left-4 bottom-2 w-7 h-7 rounded-full border border-slate-300/60 bg-gradient-to-br from-[#1E293B] to-[#070B14] flex items-center justify-center shadow-lg"
                style={{ transform: 'translateZ(20px)' }}
              >
                <div className="w-3.5 h-3.5 rounded-full border border-sky-300/70 bg-[#0B1730]" />
              </div>
            </div>
          )}

          {kind === 'silicon' && (
            <div
              className="relative w-20 h-20"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(48deg) rotateZ(${tilt.active ? -38 + tilt.ry * 1.4 : -38}deg)`,
                transition: 'transform 220ms ease-out',
              }}
            >
              {/* Substrate PCB Base */}
              <div
                className="absolute inset-0 rounded-lg border border-slate-500/55 bg-gradient-to-br from-[#1C2538] to-[#0B101B] shadow-2xl"
                style={{ transform: 'translateZ(0px)' }}
              />
              {/* Chamfered Brushed Titanium Heatspreader */}
              <div
                className="absolute inset-2 rounded-md border border-slate-300/70 bg-gradient-to-br from-[#3B475E] via-[#1C2434] to-[#0F1522]"
                style={{ transform: 'translateZ(10px)' }}
              />
              {/* Exposed Precision Silicon Die */}
              <div
                className="absolute inset-4 rounded border border-sky-400/80 bg-[#071024] flex items-center justify-center"
                style={{ transform: 'translateZ(19px)' }}
              >
                <div className="w-6 h-6 border border-sky-300/75 rotate-45 bg-sky-500/20" />
              </div>
            </div>
          )}

          {kind === 'vault' && (
            <div
              className="relative w-20 h-20"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(34deg) rotateY(${tilt.active ? -18 + tilt.ry : -18}deg)`,
                transition: 'transform 220ms ease-out',
              }}
            >
              {/* Armor Titanium Cube Base */}
              <div
                className="absolute inset-1 rounded-xl border border-slate-400/60 bg-gradient-to-br from-[#2C364B] via-[#141C2B] to-[#080D17] shadow-2xl"
                style={{ transform: 'translateZ(0px)' }}
              />
              {/* Recessed Optical Seal Ring */}
              <div
                className="absolute inset-3.5 rounded-full border-2 border-emerald-400/70 bg-[#07131D] flex items-center justify-center"
                style={{ transform: 'translateZ(12px)' }}
              >
                <div className="w-5 h-5 rounded-full border border-emerald-300/80 bg-emerald-500/25" />
              </div>
              {/* Elevated Hex Core Lock */}
              <div
                className="absolute inset-6 rounded-md border border-white/50 bg-gradient-to-br from-emerald-400/35 to-sky-500/25 rotate-45 shadow-lg"
                style={{ transform: 'translateZ(24px) rotate(45deg)' }}
              />
            </div>
          )}
        </div>

        {/* Crisp Typographic Content (Elevated subtly on Z-axis) */}
        <div style={{ transform: 'translateZ(12px)' }}>
          <h3 className="text-sm font-bold text-slate-950 dark:text-white tracking-tight">
            {title}
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-[#96A7C6] leading-relaxed">
            {detail}
          </p>
        </div>
      </div>
    </div>
  );
};
