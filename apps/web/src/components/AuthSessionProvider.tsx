"use client";

import { SessionProvider } from "next-auth/react";
import { MemorySyncBoundary } from "./MemorySyncBoundary";

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <MemorySyncBoundary />
      {children}
    </SessionProvider>
  );
}
