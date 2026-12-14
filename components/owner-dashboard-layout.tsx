"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import {
  Banknote,
  BarChart3,
  BriefcaseBusiness,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  LayoutDashboard,
  Menu,
  ReceiptText,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";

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
  icon: LucideIcon;
  tab?: OwnerDashboardTab;
};

const dashboardItems: OwnerNavItem[] = [
  { href: "/dashboard?tab=daily", label: "Daily", shortLabel: "D", icon: CalendarCheck2, tab: "daily" },
  { href: "/dashboard?tab=addon", label: "Lembur", shortLabel: "L", icon: Clock3, tab: "addon" },
  { href: "/dashboard?tab=kpi", label: "KPI", shortLabel: "K", icon: BarChart3, tab: "kpi" },
  { href: "/dashboard?tab=slip", label: "Slip Gaji", shortLabel: "S", icon: ReceiptText, tab: "slip" },
  { href: "/dashboard?tab=sales-marketing", label: "Sales & Marketing", shortLabel: "SM", icon: BriefcaseBusiness, tab: "sales-marketing" },
];

const mainItems: OwnerNavItem[] = [
  { href: "/reimburst-addon", label: "Reimburst & Add On", shortLabel: "R", icon: CircleDollarSign },
  { href: "/payments", label: "Pembayaran", shortLabel: "P", icon: Banknote },
  { href: "/settings", label: "Pengaturan", shortLabel: "G", icon: Settings },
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
  const Icon = item.icon;

  return (
    <Link
      className={`button-press group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${
        active
          ? "bg-[#d8e8ec] text-[#17394d] shadow-[7px_7px_16px_rgba(3,24,36,0.28),inset_0_1px_0_rgba(255,255,255,0.75)]"
          : "text-[#c5d7de] hover:bg-white/8 hover:text-white"
      } ${nested && !collapsed ? "ml-3" : ""} ${collapsed ? "justify-center" : ""}`}
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          active ? "bg-white/55 text-[#17394d]" : "bg-white/8 text-[#d7e7ec]"
        }`}
      >
        <Icon aria-hidden="true" size={17} strokeWidth={2} />
      </span>
      {!collapsed ? (
        <span className="min-w-0 truncate">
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
      className={`ui-sidebar flex h-full flex-col ${
        mobile ? "w-[min(86vw,320px)]" : collapsed ? "w-[88px]" : "w-[252px]"
      } ${mobile ? "rounded-r-3xl" : "rounded-3xl"}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
        <div className={`min-w-0 ${collapsed && !mobile ? "hidden" : ""}`}>
          <p className="font-mono text-[0.7rem] font-semibold uppercase text-[#aac0ca]">
            {APP_NAME}
          </p>
          <p className="mt-1 truncate text-lg font-extrabold text-white">
            Owner
          </p>
        </div>
        {mobile ? (
          <button
            className="button-press flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        ) : (
          <button
            className="button-press hidden h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white lg:flex"
            onClick={() => setCollapsed?.(!collapsed)}
            title={collapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
            type="button"
          >
            {collapsed ? <ChevronRight aria-hidden="true" size={18} /> : <ChevronLeft aria-hidden="true" size={18} />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-2 overflow-y-auto p-3">
        <div>
          <OwnerNavigationLink
            active={dashboardActive}
            collapsed={collapsed && !mobile}
            item={{ href: "/dashboard?tab=daily", label: "Dashboard", shortLabel: "D", icon: LayoutDashboard }}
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

      <div className="border-t border-white/10 p-3">
        <div className={`rounded-2xl border border-white/10 bg-white/7 p-3 ${collapsed && !mobile ? "text-center" : ""}`}>
          <div className={`${collapsed && !mobile ? "mx-auto" : ""} flex h-10 w-10 items-center justify-center rounded-xl bg-[#d8e8ec] text-sm font-extrabold text-[#17394d]`}>
            O
          </div>
          {(!collapsed || mobile) ? (
            <div className="mt-3 min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="mt-1 truncate text-xs text-[#aac0ca]">{user.email}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/10 px-3 py-1 text-[0.65rem] font-bold uppercase text-[#d7e7ec]">Owner</span>
              </div>
              <SignOutButton
                className="button-press mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[#d8e8ec] px-4 text-sm font-semibold text-[#17394d] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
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
    <main className="ui-dashboard-canvas min-h-screen pb-20 lg:pb-0">
      <div className="lg:grid lg:min-h-screen lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="sticky top-0 z-40 hidden h-screen p-3 pr-0 lg:block">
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

        <div className="min-w-0 px-3 py-3 sm:px-5 lg:px-7 lg:py-5">
          <div className="mx-auto w-full max-w-[1800px] space-y-5">
            <header className="ui-panel ui-workspace-header p-4 md:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <button
                      aria-label="Buka navigasi"
                      className="button-press flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-[#f8fbfc] text-xl font-semibold text-foreground lg:hidden"
                      onClick={() => setMobileOpen(true)}
                      type="button"
                    >
                      <Menu aria-hidden="true" size={20} />
                    </button>
                    <span className="ui-icon-tile hidden h-12 w-12 sm:inline-flex">
                      <LayoutDashboard aria-hidden="true" size={21} strokeWidth={2} />
                    </span>
                    <div>
                      <p className="font-mono text-xs uppercase text-muted">
                        Ruang kerja owner
                      </p>
                      <h1 className="mt-1 text-[1.75rem] font-extrabold text-foreground md:text-[2.1rem]">
                        {headerTitle}
                      </h1>
                    </div>
                  </div>
                  <p className="mt-3 max-w-5xl text-sm leading-6 text-muted md:text-[0.94rem]">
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

      <nav className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-4 rounded-2xl border border-white/10 bg-[#18394d] p-1.5 shadow-[0_14px_36px_rgba(24,57,77,0.3)] lg:hidden">
        {[
          { href: "/dashboard?tab=daily", label: "Daily", icon: CalendarCheck2 },
          { href: "/dashboard?tab=addon", label: "Lembur", icon: Clock3 },
          { href: "/payments", label: "Bayar", icon: Banknote },
          { href: "/settings", label: "Atur", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeNavigationHref === item.href || (activeNavigationHref === "/dashboard" && item.href.includes(`tab=${ownerDashboardTab}`));
          return (
            <Link className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[0.65rem] font-semibold ${active ? "bg-[#d8e8ec] text-[#17394d]" : "text-[#c5d7de]"}`} href={item.href} key={item.href}>
              <Icon aria-hidden="true" size={17} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </main>
  );
}
