"use client";

import * as React from "react";
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { TopBar, MobileNav } from "./mobile-nav";
import { EmergencyButton } from "../emergency-button";
import { OutboxSync } from "../outbox-sync";
import { SpaceShip } from "../space-ship";
import { deviceDb } from "@/lib/db";
import { cn } from "@/lib/utils";
import { getSession, touchActivity } from "@/lib/session";
import { useActiveCrew } from "@/lib/use-active-crew";
import { CrewErrorBoundary } from "@/components/crew-error-boundary";
import { OSD_575_URL } from "@/lib/osd575";

function useSetting(key: string, fallback: string): string {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    deviceDb()
      .then((db) => db.get("settings", key))
      .then((row) => {
        if (row) setValue(row.value);
      })
      .catch(() => undefined);
  }, [key]);
  return value;
}

function DemoAccountBanner() {
  const { crewId, ready: crewReady } = useActiveCrew();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!crewReady) return;
      const session = crewId ? await getSession(crewId).catch(() => null) : null;
      if (!cancelled) setShow(session?.demo ?? false);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [crewId, crewReady]);
  if (!show) return null;
  return <DemoBannerStrip />;
}

export { OSD_575_URL };

/**
 * The demo strip: the fixed "Demo: synthetic crew data" banner (its text is part of the
 * browser-test contract, so it stays alone in its element), followed by the NASA OSDR
 * dataset the synthetic glucose ranges were checked against.
 */
export function DemoBannerStrip() {
  return (
    <div className="border-b border-border px-4 py-1 text-center text-[11px] font-medium text-muted">
      <span role="status" data-testid="demo-banner">
        Demo: synthetic crew data
      </span>
      <span data-testid="osdr-reference">
        {" · Glucose ranges checked against "}
        <a href={OSD_575_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          NASA OSDR OSD-575
        </a>
        {" (Inspiration4 crew)"}
      </span>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  const pathname = usePathname() ?? "";
  const bare = pathname === "/login";
  const [updated, setUpdated] = useState(false);
  const setting = useSetting("setting", "iss");
  const phase = useSetting("phase", "inflight");

  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const db = await deviceDb();
      if (params.get("demo") === "1") {
        await db.put("settings", { key: "demo_mode", value: "true" });
      } else {
        await db.get("settings", "demo_mode");
      }
    })().catch(() => undefined);
  }, []);

  useEffect(() => {
    let last = 0;
    const touch = () => {
      const now = Date.now();
      if (now - last < 60_000) return;
      last = now;
      touchActivity().catch(() => undefined);
    };
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // On a first visit the new service worker claims the page (clientsClaim),
    // which also fires controllerchange. Only a page that was already
    // controlled has really been updated.
    if (!navigator.serviceWorker.controller) return;
    const onController = () => setUpdated(true);
    navigator.serviceWorker.addEventListener("controllerchange", onController);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onController);
    };
  }, []);

  return (
    <div className="min-h-full">
      <OutboxSync />
      <Suspense>
        <SpaceShip />
      </Suspense>
      <div className={cn("relative z-10 flex min-h-full flex-col", !bare && "lg:pl-[264px]")}>
        {updated && (
          <p
            role="status"
            className="fixed inset-x-0 bottom-0 z-[60] pb-[max(0.375rem,env(safe-area-inset-bottom))] bg-accent px-4 pt-1.5 text-center text-xs font-semibold text-accent-foreground shadow-card"
          >
            Updated.{" "}
            <button type="button" onClick={() => window.location.reload()} className="underline">
              Reload
            </button>
          </p>
        )}
        {!bare && (
          <TopBar
            isOpen={isOpen}
            onToggle={() => setIsOpen((prev) => !prev)}
            trailing={<EmergencyButton />}
            bare={bare}
          />
        )}
        {bare && (
          <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-end p-4">
            <span className="pointer-events-auto">
              <EmergencyButton />
            </span>
          </div>
        )}
        <Suspense>
          <DemoAccountBanner />
        </Suspense>
        {!bare && <MobileNav isOpen={isOpen} onClose={close} context={`${setting} · ${phase}`} />}
        <main className="flex-1 overflow-x-hidden">
          <CrewErrorBoundary>{children}</CrewErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
