/* eslint-disable @next/next/no-location-assign-relative-destination -- private-route navigation refreshes documents and honors pending-save unload warnings. */
"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Search,
  Bike,
  ListChecks,
  BookOpen,
  AlertTriangle,
  Activity,
  MoreHorizontal,
  ScanLine,
  Warehouse,
  UserRound,
  BookText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";
import { DesktopSearch } from "@/components/search";
import { SearchOverlay } from "@/components/search";

const moreItems = [
  { name: "Motorcycle reference", href: "/bikes", icon: Bike },
  { name: "Fault codes", href: "/dtc", icon: ListChecks },
  { name: "Roadside check", href: "/roadside", icon: AlertTriangle },
  { name: "Electrical Fault Lab", href: "/bikes/honda-cb1000r-sc60/brake-light?mode=explore", icon: Activity },
  { name: "Glossary", href: "/glossary", icon: BookOpen },
  { name: "Recalls", href: "/recalls", icon: AlertTriangle },
  { name: "VIN Decoder", href: "/vin", icon: ScanLine },
  { name: "Your account", href: "/account?manage=1", icon: UserRound },
  { name: "About CrankDoc", href: "/", icon: BookText },
];

/** A route is active for its own path and any nested path (e.g. /bikes/123). */
function isActiveRoute(pathname: string, href: string) {
  const route=href.split("?")[0];
  if (route === "/") return pathname === "/";
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function Navigation({ accountsEnabled = true, vinEnabled = true }: { accountsEnabled?: boolean; vinEnabled?: boolean } = {}) {
  const visibleMoreItems=moreItems.filter(item=>(accountsEnabled||!item.href.startsWith("/account"))&&(vinEnabled||item.href!=="/vin"));
  const pathname = usePathname();
  const privateRoute = pathname.startsWith("/garage");
  const activeJob = pathname.startsWith("/garage/diagnose/");
  const diagnoseHref = privateRoute ? "/garage/diagnose" : "/workspace?start=diagnosis";
  const tabItems = [
    { name: "Home", href: "/workspace", icon: Home, active: pathname === "/workspace" || pathname === "/garage" || pathname === "/preview/workspace" },
    { name: "Diagnose", href: diagnoseHref, icon: Activity, active: pathname.startsWith("/diagnose") || pathname.startsWith("/garage/diagnose") },
    { name: "Bikes", href: "/bikes", icon: Bike, active: pathname.startsWith("/bikes") },
    { name: "Garage", href: accountsEnabled ? "/garage/bikes" : "/workspace#guest-garage", icon: Warehouse, active: pathname.startsWith("/garage/bikes") },
  ];
  const desktopItems = [...tabItems.map(({ name, href, active }) => ({ name, href, active })), { name: "Codes", href: "/dtc", active: pathname.startsWith("/dtc") }];
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const desktopMoreRef = useRef<HTMLDivElement>(null);

  function handleSearchOpen() {
    setMoreOpen(false);
    setSearchOpen(true);
  }

  // Close the More menu on click outside or Escape
  useEffect(() => {
    if (!moreOpen) return;

    function handleMouseDown(e: MouseEvent) {
      if (!moreRef.current?.contains(e.target as Node) && !desktopMoreRef.current?.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMoreOpen(false);
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen]);

  const moreActive = !tabItems.some(item => item.active) && visibleMoreItems.some((item) => isActiveRoute(pathname, item.href));

  if (pathname === "/") {
    return <header className="bg-background"><div className="mx-auto flex h-[60px] max-w-[1280px] items-center justify-between px-4 sm:px-7">
      <Link href="/" aria-label="CrankDoc home" className="flex min-h-11 items-center"><Logo /></Link>
      <nav aria-label="Public" className="flex items-center gap-4">
        {accountsEnabled ? <><Link href="/workspace" className="hidden min-h-11 items-center text-[14px] font-medium text-muted-foreground sm:inline-flex">Workspace</Link><Link href="/account" className="inline-flex min-h-11 items-center rounded-full border border-separator px-4 text-[14px] font-medium text-link">Sign in</Link></> : <Link href="/workspace" className="inline-flex min-h-11 items-center rounded-full border border-separator px-4 text-[14px] font-medium text-link">Open workspace</Link>}
      </nav>
    </div></header>
  }

  return (
    <>
      {/* Top bar: frosted glass, sticky. Mobile shows logo + search; desktop adds links. */}
      <header className="sticky top-0 z-40 border-b border-separator bg-nav-glass backdrop-blur-xl backdrop-saturate-[1.8]">
        <div className="mx-auto flex h-12 max-w-[1024px] items-center gap-6 px-4 md:h-[52px] md:px-[22px]">
          <Link href="/workspace" aria-label="CrankDoc home" onClick={privateRoute ? event => { event.preventDefault(); window.location.assign("/workspace") } : undefined} prefetch={false} className="flex min-h-[44px] items-center">
            <Logo />
          </Link>

          <nav aria-label="Primary" className="hidden flex-1 items-center justify-center gap-5 md:flex">
            {desktopItems.map((item) => {
              const isActive = item.active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={privateRoute ? event => { event.preventDefault(); window.location.assign(item.href) } : undefined}
                  prefetch={!privateRoute && !item.href.startsWith("/garage")}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "text-[13px] transition-colors",
                    isActive ? "font-semibold text-foreground" : "text-foreground/75 hover:text-foreground"
                  )}
                >
                  {item.name}
                </Link>
              );
            })}
            <div className="relative" ref={desktopMoreRef}>
              <button type="button" className={cn("text-[13px] min-h-11", moreActive ? "text-foreground font-semibold" : "text-muted-foreground")} aria-label="More tools" aria-expanded={moreOpen} onClick={() => setMoreOpen(prev => !prev)}>More</button>
              {moreOpen && <div className="absolute top-full right-0 w-52 rounded-[14px] bg-card shadow-float">
                {visibleMoreItems.filter(item => item.href !== "/bikes" && item.href !== "/dtc").map(item => <Link key={item.href} href={item.href} onClick={event => { setMoreOpen(false); if (privateRoute) { event.preventDefault(); window.location.assign(item.href) } }} prefetch={false} aria-current={isActiveRoute(pathname, item.href) ? 'page' : undefined} className="flex min-h-11 items-center gap-2 px-4 text-[15px] hover:bg-accent/60"><item.icon className="h-4 w-4" aria-hidden="true" />{item.name}</Link>)}
              </div>}
            </div>
          </nav>

          {!activeJob && <div className="ml-auto hidden md:block">
            <DesktopSearch />
          </div>}

          {!activeJob && <button
            type="button"
            onClick={handleSearchOpen}
            className="ml-auto flex h-11 w-11 items-center justify-center rounded-full text-foreground md:hidden"
            aria-label="Open search"
          >
            <Search className="h-5 w-5" />
          </button>}
        </div>
      </header>

      {/* Mobile tab bar: frosted glass, pinned to the bottom edge */}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-separator bg-nav-glass pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-[1.8] md:hidden"
      >
        <div className="grid h-[60px] grid-cols-4">
          {tabItems.filter(item => item.name !== "Bikes").map((item) => {
            const isActive = item.active;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={privateRoute ? event => { event.preventDefault(); window.location.assign(item.href) } : undefined}
                prefetch={!privateRoute && !item.href.startsWith("/garage")}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-6 w-6" strokeWidth={isActive ? 2.25 : 1.75} />
                <span>{item.name}</span>
              </Link>
            );
          })}

          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              className={cn(
                "flex h-full w-full min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                moreOpen || moreActive || pathname.startsWith("/bikes") ? "text-primary" : "text-muted-foreground"
              )}
              aria-label="More navigation"
              aria-expanded={moreOpen}
            >
              <MoreHorizontal className="h-6 w-6" strokeWidth={1.75} />
              <span>More</span>
            </button>

            {moreOpen && (
              <div className="absolute bottom-full right-2 mb-3 w-56 max-h-[calc(100dvh-135px-env(safe-area-inset-bottom))] overflow-y-auto rounded-[14px] bg-card shadow-float">
                {visibleMoreItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = isActiveRoute(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={event => { setMoreOpen(false); if (privateRoute) { event.preventDefault(); window.location.assign(item.href) } }}
                      prefetch={false}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex min-h-[48px] items-center justify-between gap-3 border-b border-separator px-4 text-[17px] last:border-b-0",
                        isActive ? "text-primary" : "text-foreground hover:bg-accent/60"
                      )}
                    >
                      <span>{item.name}</span>
                      <Icon className="h-5 w-5 text-muted-foreground" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </nav>

      <SearchOverlay open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
