"use client";

import React from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";

export const ATELIER_EASE = [0.22, 1, 0.36, 1] as const;

export const draftingVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.52,
      delay,
      ease: ATELIER_EASE,
    },
  }),
};

export function DraftingReveal({
  children,
  className = "",
  delay = 0,
  immediate = false,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
  id?: string;
}) {
  if (immediate) {
    return (
      <motion.div
        id={id}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay, ease: ATELIER_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      id={id}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.52, delay, ease: ATELIER_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerDeck({
  children,
  className = "",
  stagger = 0.055,
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.44, ease: ATELIER_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function HighlightQuote({
  quote,
  className = "",
  accentColor = "#C47D0E",
  tintColor = "#FDF4E1",
}: {
  quote: string;
  className?: string;
  accentColor?: string;
  tintColor?: string;
}) {
  return (
    <motion.div
      key={quote}
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: ATELIER_EASE }}
      style={{
        backgroundColor: tintColor,
        borderLeft: `3px solid ${accentColor}`,
      }}
      className={`px-3.5 py-3 rounded-r-[5px] text-[#181613] text-xs leading-relaxed relative overflow-hidden ${className}`}
    >
      <motion.span
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.45, ease: ATELIER_EASE }}
        style={{ originX: 0, backgroundColor: accentColor }}
        className="absolute top-0 left-0 right-0 h-[1.5px] opacity-25"
      />
      &ldquo;{quote}&rdquo;
    </motion.div>
  );
}

export function RouteStage({
  routeKey,
  children,
}: {
  routeKey: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={routeKey}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.22, ease: ATELIER_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function TactileButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  title?: string;
}) {
  return (
    <motion.button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.14, ease: ATELIER_EASE }}
      className={className}
    >
      {children}
    </motion.button>
  );
}
