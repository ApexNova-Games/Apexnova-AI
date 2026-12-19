import React from 'react';
import { motion } from 'framer-motion';

export const APEX_EASE = [0.16, 1, 0.3, 1] as const;

export const MOTION_MODAL_BACKDROP = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.24, ease: APEX_EASE },
} as const;

export const MOTION_MODAL_PANEL = {
  initial: { opacity: 0, scale: 0.92, y: 26 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.94, y: 18 },
  transition: { duration: 0.3, ease: APEX_EASE },
} as const;

export const MOTION_VIEW_TRANSITION = {
  initial: { opacity: 0, y: 18, scale: 0.99 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -14, scale: 0.99 },
  transition: { duration: 0.28, ease: APEX_EASE },
} as const;

export const MOTION_MESSAGE_ITEM = {
  initial: { opacity: 0, y: 22, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -12, scale: 0.98 },
  transition: { duration: 0.32, ease: APEX_EASE },
} as const;

export const MOTION_TOAST = {
  initial: { opacity: 0, y: 24, scale: 0.92 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 16, scale: 0.94 },
  transition: { duration: 0.24, ease: APEX_EASE },
} as const;

export const MotionFadeIn: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 24, scale: 0.98 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    viewport={{ once: true, amount: 0.12 }}
    transition={{ duration: 0.38, delay, ease: APEX_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);
