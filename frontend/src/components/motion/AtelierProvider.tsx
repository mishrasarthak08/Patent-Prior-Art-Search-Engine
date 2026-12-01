"use client";

import React from "react";
import { MotionConfig } from "framer-motion";

export function AtelierProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
