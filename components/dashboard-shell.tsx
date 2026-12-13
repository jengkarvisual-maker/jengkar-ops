import Link from "next/link";
import type { ReactNode } from "react";
import type { EmployeePersonalityType, UserRole } from "@prisma/client";

import { SignOutButton } from "@/components/sign-out-button";
import { OwnerDashboardLayout } from "@/components/owner-dashboard-layout";
import { ScrollPositionKeeper } from "@/components/scroll-position-keeper";
import { APP_INTERNAL_NAVIGATION, APP_NAME, EMPLOYEE_INTERNAL_NAVIGATION } from "@/lib/constants";
import { resolveEmployeeQuoteProfile } from "@/lib/human-design";
import { getRoleLabel } from "@/lib/utils";
import type { OwnerDashboardTab } from "@/types/dashboard";

type DashboardShellProps = {
  activeNavigationHref?: string;
  auxiliaryLink?: {
    href: string;
    label: string;
  } | null;
  children: ReactNode;
  description: string;
  feedback?: {
    type: "success" | "error";
    message: string;
  } | null;
  employeeSalesMarketingEnabled?: boolean;
  ownerDashboardTab?: OwnerDashboardTab;
  title: string;
  user: {
    name: string;
    email: string;
    role: UserRole;
    employeeQuote?: string | null;
    employeePersonalityType?: EmployeePersonalityType | null;
  };
};

export function DashboardShell({
  activeNavigationHref,
  auxiliaryLink,
  children,
  description,
  feedback,
  employeeSalesMarketingEnabled = false,
  ownerDashboardTab,
  title,
  user,
}: DashboardShellProps) {
  const isOwner = user.role === "OWNER";
  const isEmployee = user.role === "KARYAWAN";
  const isWorklistAdmin = user.role === "WORKLIST_ADMIN";
  const navigationItems = isEmployee
    ? [
        ...EMPLOYEE_INTERNAL_NAVIGATION,
        ...(employeeSalesMarketingEnabled
          ? [{ href: "/dashboard?employeeTab=sales-marketing", label: "Sales & Marketing" }]
          : []),
      ]
    : isWorklistAdmin
      ? [{ href: "/dashboard", label: "Dashboard" }]
    : APP_INTERNAL_NAVIGATION;
  const humanDesignProfile = isEmployee
    ? resolveEmployeeQuoteProfile({
        email: user.email,
        name: user.name,
        personalityType: user.employeePersonalityType,
        quote: user.employeeQuote,
      })
    : null;
  const profileActionLink =
    auxiliaryLink ??
    (isEmployee && activeNavigationHref !== "/settings"
      ? {
          href: "/settings",
          label: "Pengaturan",
        }
      : null);

  if (isOwner) {
    return (
      <OwnerDashboardLayout
        activeNavigationHref={activeNavigationHref}
        description={description}
        feedback={feedback}
        ownerDashboardTab={ownerDashboardTab}
        title={title}
        user={user}
      >
        <ScrollPositionKeeper />
        {children}
      </OwnerDashboardLayout>
    );
  }

  return (
    <main className="ui-page-shell">
      <ScrollPositionKeeper />
      <div
        className={`ui-page-container space-y-4 ${isOwner ? "xl:max-w-[1480px] 2xl:max-w-[1600px]" : ""}`}
      >
        <header className={`ui-panel ${isOwner ? "p-4 md:p-5" : "p-5 md:p-6"}`}>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <div className="ui-pill">
                {APP_NAME}
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  Dashboard internal
                </p>
                <h1 className="mt-2 text-[2.2rem] font-extrabold tracking-[-0.04em] text-foreground md:text-[3rem]">
                  {title}
                </h1>
                <p className={`mt-3 text-sm leading-7 text-muted md:text-[0.96rem] ${isOwner ? "max-w-4xl" : "max-w-3xl"}`}>
                  {description}
                </p>
              </div>
            </div>

            <div className="ui-surface p-4 lg:min-w-[300px]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">{user.name}</p>
                  <p className="mt-1 text-sm text-muted">{user.email}</p>
                </div>
                <div className="ui-pill px-3 py-1 text-[0.68rem] tracking-[0.12em]">
                  {getRoleLabel(user.role)}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {profileActionLink ? (
                  <Link
                    className="button-press ui-button-secondary"
                    href={profileActionLink.href}
                  >
                    {profileActionLink.label}
                  </Link>
                ) : null}
                <SignOutButton />
              </div>
            </div>
          </div>
        </header>

        {humanDesignProfile ? (
          <section className="ui-panel px-5 py-5 text-center md:px-8 md:py-6">
            <p className="mx-auto max-w-4xl font-[var(--font-human-design)] text-[1.05rem] font-light italic leading-8 text-foreground/80 sm:text-[1.14rem] md:text-[1.26rem] md:leading-9">
              {humanDesignProfile.quote}
            </p>
          </section>
        ) : null}

        <section className="ui-panel p-4 md:p-5">
          <div className="w-full overflow-hidden">
            <div
              className={
                isEmployee
                  ? "grid w-full grid-cols-2 gap-1 rounded-[24px] border border-line bg-[#f7f7f8] p-1 sm:grid-cols-5"
                  : "grid w-full grid-cols-2 gap-1 rounded-[24px] border border-line bg-[#f7f7f8] p-1 md:grid-cols-4"
              }
            >
              {navigationItems.map((item) => {
                const isActive = item.href === activeNavigationHref;

                return (
                  <Link
                    className={`button-press inline-flex min-h-11 w-full items-center justify-center rounded-full px-2 text-center font-semibold leading-tight transition sm:px-4 ${
                      isEmployee ? "text-[0.72rem] sm:text-sm" : "text-[0.78rem] sm:text-sm"
                    } ${
                      isActive
                        ? "bg-foreground text-white shadow-[0_8px_18px_rgba(17,17,17,0.14)]"
                        : "text-foreground/70 hover:text-foreground"
                    }`}
                    href={item.href}
                    key={item.href}
                    style={isActive ? { color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" } : undefined}
                  >
                    <span
                      className={isActive ? "text-white" : undefined}
                      style={isActive ? { color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" } : undefined}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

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
    </main>
  );
}
