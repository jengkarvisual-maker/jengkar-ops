"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import { SignOutButton } from "@/components/sign-out-button";
import { APP_NAME } from "@/lib/constants";
import type { OwnerDashboardTab } from "@/types/dashboard";

type OwnerDashboardLayoutProps = {
  activeNavigationHref?: string;
  children: ReactNode;
  description: string;
  feedback?: {
    type: "success" | "error";
    message: string;
  } | null;
  ownerDashboardTab?: OwnerDashboardTab;
  title: string;
  user: {
    name: string;
    email: string;
  };
};

type OwnerNavItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: string;
  tab?: OwnerDashboardTab;
};

const dashboardItems: OwnerNavItem[] = [
  { href: "/dashboard?tab=daily", label: "Daily", shortLabel: "D", icon: "D", tab: "daily" },
  { href: "/dashboard?tab=addon", label: "Lembur", shortLabel: "L", icon: "L", tab: "addon" },
  { href: "/dashboard?tab=kpi", label: "KPI", shortLabel: "K", icon: "K", tab: "kpi" },
  { href: "/dashboard?tab=slip", label: "Slip Gaji", shortLabel: "S", icon: "S", tab: "slip" },
  { href: "/dashboard?tab=sales-marketing", label: "Sales & Marketing", shortLabel: "SM", icon: "SM", tab: "sales-marketing" },
];

const mainItems: OwnerNavItem[] = [
  { href: "/reimburst-addon", label: "Reimburst & Add On", shortLabel: "R", icon: "R" },
  { href: "/payments", label: "Pembayaran", shortLabel: "P", icon: "P" },
  { href: "/settings", label: "Pengaturan", shortLabel: "G", icon: "G" },
];

function isMainActive(item: OwnerNavItem, activeNavigationHref?: string) {
  return activeNavigationHref === item.href;
}

function OwnerNavigationLink({
  collapsed,
  item,
  active,
  nested = false,
  onNavigate,
}: {
  active: boolean;
  collapsed: boolean;
  item: OwnerNavItem;
  nested?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      className={`button-press group flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition ${
        active
          ? "bg-foreground text-white shadow-[0_8px_18px_rgba(17,17,17,0.14)]"
          : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
      } ${nested && !collapsed ? "ml-3" : ""} ${collapsed ? "justify-center" : ""}`}
      href={item.href}
      onClick={onNavigate}
      style={active ? { color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" } : undefined}
      title={collapsed ? item.label : undefined}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
          active ? "bg-white/15 text-white" : "bg-surface text-foreground"
        }`}
        style={active ? { color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" } : undefined}
      >
        {item.icon}
      </span>
      {!collapsed ? (
        <span
          className={`min-w-0 truncate ${active ? "text-white" : ""}`}
          style={active ? { color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" } : undefined}
        >
          {item.label}
        </span>
      ) : null}
    </Link>
  );
}

function OwnerSidebar({
  activeNavigationHref,
  collapsed,
  mobile = false,
  onClose,
  ownerDashboardTab = "daily",
  setCollapsed,
  user,
}: {
  activeNavigationHref?: string;
  collapsed: boolean;
  mobile?: boolean;
  onClose?: () => void;
  ownerDashboardTab?: OwnerDashboardTab;
  setCollapsed?: (value: boolean) => void;
  user: OwnerDashboardLayoutProps["user"];
}) {
  const dashboardActive = activeNavigationHref === "/dashboard";

  return (
    <aside
      className={`flex h-full flex-col border-line bg-white ${
        mobile ? "w-[min(86vw,320px)] border-r" : `${collapsed ? "w-[88px]" : "w-[260px]"} border-r`
      }`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line p-4">
        <div className={`min-w-0 ${collapsed && !mobile ? "hidden" : ""}`}>
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted">
            {APP_NAME}
          </p>
          <p className="mt-1 truncate text-lg font-extrabold tracking-[-0.04em] text-foreground">
            Owner
          </p>
        </div>
        {mobile ? (
          <button
            className="button-press flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-lg font-semibold"
            onClick={onClose}
            type="button"
          >
            x
          </button>
        ) : (
          <button
            className="button-press hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-sm font-bold lg:flex"
            onClick={() => setCollapsed?.(!collapsed)}
            title={collapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
            type="button"
          >
            {collapsed ? ">" : "<"}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-2 overflow-y-auto p-3">
        <div>
          <OwnerNavigationLink
            active={dashboardActive}
            collapsed={collapsed && !mobile}
            item={{ href: "/dashboard?tab=daily", label: "Dashboard", shortLabel: "D", icon: "D" }}
            onNavigate={onClose}
          />
          {(!collapsed || mobile || dashboardActive) ? (
            <div className="mt-2 space-y-1">
              {dashboardItems.map((item) => (
                <OwnerNavigationLink
                  active={dashboardActive && ownerDashboardTab === item.tab}
                  collapsed={collapsed && !mobile}
                  item={item}
                  key={item.href}
                  nested
                  onNavigate={onClose}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-1 pt-2">
          {mainItems.map((item) => (
            <OwnerNavigationLink
              active={isMainActive(item, activeNavigationHref)}
              collapsed={collapsed && !mobile}
              item={item}
              key={item.href}
              onNavigate={onClose}
            />
          ))}
        </div>
      </nav>

      <div className="border-t border-line p-3">
        <div className={`rounded-3xl border border-line bg-surface p-3 ${collapsed && !mobile ? "text-center" : ""}`}>
          <div className={`${collapsed && !mobile ? "mx-auto" : ""} flex h-10 w-10 items-center justify-center rounded-2xl bg-foreground text-sm font-extrabold text-white`}>
            O
          </div>
          {(!collapsed || mobile) ? (
            <div className="mt-3 min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
              <p className="mt-1 truncate text-xs text-muted">{user.email}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="ui-pill px-3 py-1 text-[0.65rem] tracking-[0.12em]">Owner</span>
              </div>
              <SignOutButton
                className="button-press mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-full bg-foreground px-4 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          ) : (
            <div className="mt-3 flex justify-center">
              <SignOutButton
                className="button-press flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                label="K"
                pendingLabel="..."
              />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export function OwnerDashboardLayout({
  activeNavigationHref = "/dashboard",
  children,
  description,
  feedback,
  ownerDashboardTab = "daily",
  title,
  user,
}: OwnerDashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerTitle = useMemo(() => {
    if (activeNavigationHref !== "/dashboard") return title;
    const activeItem = dashboardItems.find((item) => item.tab === ownerDashboardTab);
    return activeItem ? `Dashboard ${activeItem.label}` : title;
  }, [activeNavigationHref, ownerDashboardTab, title]);

  return (
    <main className="min-h-screen bg-background">
      <div className="lg:grid lg:min-h-screen lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="sticky top-0 z-40 hidden h-screen lg:block">
          <OwnerSidebar
            activeNavigationHref={activeNavigationHref}
            collapsed={collapsed}
            ownerDashboardTab={ownerDashboardTab}
            setCollapsed={setCollapsed}
            user={user}
          />
        </div>

        {mobileOpen ? (
          <div className="fixed inset-0 z-[70] bg-black/35 lg:hidden" onClick={() => setMobileOpen(false)}>
            <div className="h-full" onClick={(event) => event.stopPropagation()}>
              <OwnerSidebar
                activeNavigationHref={activeNavigationHref}
                collapsed={false}
                mobile
                onClose={() => setMobileOpen(false)}
                ownerDashboardTab={ownerDashboardTab}
                user={user}
              />
            </div>
          </div>
        ) : null}

        <div className="min-w-0 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          <div className="mx-auto w-full max-w-[1800px] space-y-5">
            <header className="ui-panel p-4 md:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <button
                      className="button-press flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-xl font-semibold lg:hidden"
                      onClick={() => setMobileOpen(true)}
                      type="button"
                    >
                      =
                    </button>
                    <div>
                      <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                        Dashboard internal
                      </p>
                      <h1 className="mt-1 text-[2rem] font-extrabold tracking-[-0.04em] text-foreground md:text-[2.5rem]">
                        {headerTitle}
                      </h1>
                    </div>
                  </div>
                  <p className="mt-3 max-w-5xl text-sm leading-7 text-muted md:text-[0.96rem]">
                    {description}
                  </p>
                </div>
              </div>
            </header>

            {feedback ? (
              <section
                className={`ui-surface px-4 py-3 text-sm leading-7 ${
                  feedback.type === "success"
                    ? "border-success/15 bg-success/10 text-success"
                    : "border-warning/15 bg-warning/10 text-warning"
                }`}
              >
                {feedback.message}
              </section>
            ) : null}

            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
