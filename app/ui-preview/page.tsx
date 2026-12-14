import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  ListChecks,
  ReceiptText,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";

import { PlannerCalendarPanel } from "@/components/planner-calendar-panel";
import type { PlannerCalendarDashboardItem } from "@/types/dashboard";

export const dynamic = "force-dynamic";

type PreviewPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const ownerStats = [
  { label: "Total tim", value: "12", detail: "Karyawan aktif", icon: UserRound },
  { label: "On time", value: "9", detail: "Masuk tepat waktu", icon: CheckCircle2 },
  { label: "Perlu review", value: "3", detail: "Lembur dan koreksi", icon: Clock3 },
  { label: "Progress", value: "28", detail: "Pekerjaan berjalan", icon: ListChecks },
];

const employeeStats = [
  { label: "Status hari ini", value: "On time", detail: "Check-in 08.43", icon: CheckCircle2 },
  { label: "Worklist", value: "6", detail: "Dapat dikerjakan hari ini", icon: ListChecks },
  { label: "Lembur", value: "3,5 jam", detail: "Disetujui bulan ini", icon: Clock3 },
];

function previewDate(dayOffset: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + dayOffset);
  return date;
}

const previewCalendarItems: PlannerCalendarDashboardItem[] = [
  {
    id: "preview-agenda-1",
    externalId: "preview-1",
    title: "Meeting evaluasi mingguan",
    brand: "Jengkar Media",
    brandColor: "#197f8f",
    eventDate: previewDate(0),
    startTime: "14.00",
    endTime: "15.00",
    location: "Ruang meeting Rumah Jengkar",
    preparationItems: null,
    status: "Aktif",
    opsBriefing: true,
    opsAssignable: true,
    isDeleted: false,
    isCancelled: false,
    sourceUpdatedAt: previewDate(0),
    progressCount: 1,
  },
  {
    id: "preview-agenda-2",
    externalId: "preview-2",
    title: "Produksi konten Bliss",
    brand: "Bliss by Puy",
    brandColor: "#6a667e",
    eventDate: previewDate(2),
    startTime: "09.00",
    endTime: "12.00",
    location: "Studio Rumah Jengkar",
    preparationItems: null,
    status: "Aktif",
    opsBriefing: true,
    opsAssignable: true,
    isDeleted: false,
    isCancelled: false,
    sourceUpdatedAt: previewDate(0),
    progressCount: 0,
  },
  {
    id: "preview-agenda-3",
    externalId: "preview-3",
    title: "Review hasil produksi",
    brand: "The Photoworks",
    brandColor: "#ba8b5e",
    eventDate: previewDate(5),
    startTime: "10.00",
    endTime: "11.00",
    location: "Online",
    preparationItems: null,
    status: "Aktif",
    opsBriefing: false,
    opsAssignable: true,
    isDeleted: false,
    isCancelled: false,
    sourceUpdatedAt: previewDate(0),
    progressCount: 0,
  },
];

function PreviewStat({ item }: { item: (typeof ownerStats)[number] }) {
  const Icon = item.icon;

  return (
    <article className="ui-card min-h-[150px] p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="rounded-full border border-line bg-[#dce9ec] px-3 py-1 text-xs font-semibold text-[#285467]">
          {item.label}
        </p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d3e8e8] text-[#197f8f]">
          <Icon aria-hidden="true" size={18} />
        </span>
      </div>
      <p className="mt-4 text-3xl font-extrabold text-foreground">{item.value}</p>
      <p className="mt-1 text-sm text-muted">{item.detail}</p>
    </article>
  );
}

export default async function UiPreviewPage({ searchParams }: PreviewPageProps) {
  if (process.env.NODE_ENV === "production" && process.env.UI_PREVIEW_ENABLED !== "true") notFound();

  const params = searchParams ? await searchParams : undefined;
  const role = params?.role === "employee" ? "employee" : "owner";
  const isOwner = role === "owner";
  const stats = isOwner ? ownerStats : employeeStats;

  return (
    <main className="ui-dashboard-canvas min-h-screen pb-20 lg:pb-0">
      <div className="lg:grid lg:min-h-screen lg:grid-cols-[236px_minmax(0,1fr)]">
        <aside className="ui-sidebar hidden h-screen flex-col p-4 lg:sticky lg:top-0 lg:flex">
          <div className="border-b border-white/10 pb-5">
            <p className="font-mono text-xs uppercase text-[#aac0ca]">Jengkar KPI</p>
            <p className="mt-2 text-xl font-extrabold text-white">{isOwner ? "Owner" : "Karyawan"}</p>
          </div>
          <nav className="mt-5 flex-1 space-y-2">
            {[
              { label: "Dashboard", icon: LayoutDashboard, active: true },
              { label: "Daily", icon: CalendarDays },
              { label: "Lembur", icon: Clock3 },
              { label: "KPI", icon: BarChart3 },
              { label: "Slip Gaji", icon: ReceiptText },
              { label: "Pengaturan", icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${item.active ? "bg-[#d8e8ec] text-[#17394d]" : "text-[#c5d7de]"}`} key={item.label}>
                  <Icon aria-hidden="true" size={17} />
                  {item.label}
                </div>
              );
            })}
          </nav>
          <div className="rounded-2xl border border-white/10 bg-white/7 p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d8e8ec] font-extrabold text-[#17394d]">
              {isOwner ? "OR" : "IL"}
            </div>
            <p className="mt-3 text-sm font-semibold text-white">{isOwner ? "Owner Rumah Jengkar" : "Ilham Nasrudin"}</p>
            <p className="mt-1 text-xs text-[#aac0ca]">Preview lokal</p>
          </div>
        </aside>

        <div className="min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            <header className="ui-dashboard-hero rounded-[20px] p-5 md:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs uppercase text-muted">Preview redesign lokal</p>
                  <h1 className="mt-2 text-3xl font-extrabold text-foreground md:text-4xl">
                    Selamat datang, {isOwner ? "Owner" : "Ilham"}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                    Ringkasan operasional Rumah Jengkar yang lebih padat, tenang, dan mudah dipindai.
                  </p>
                </div>
                <div className="flex gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-[#f8fbfc] text-foreground">
                    <Bell aria-hidden="true" size={19} />
                  </span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#18394d] text-white">
                    <UserRound aria-hidden="true" size={19} />
                  </span>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link className={`rounded-xl px-4 py-2 text-sm font-semibold ${isOwner ? "bg-[#18394d] text-white" : "bg-[#f8fbfc] text-foreground"}`} href="/ui-preview">
                  Owner
                </Link>
                <Link className={`rounded-xl px-4 py-2 text-sm font-semibold ${!isOwner ? "bg-[#18394d] text-white" : "bg-[#f8fbfc] text-foreground"}`} href="/ui-preview?role=employee">
                  Karyawan
                </Link>
              </div>
            </header>

            <section className={`grid gap-4 sm:grid-cols-2 ${isOwner ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
              {stats.map((item) => <PreviewStat item={item} key={item.label} />)}
            </section>

            <PlannerCalendarPanel
              description="Preview kalender operasional yang ringkas dan ramah layar handphone."
              items={previewCalendarItems}
              liveSync={false}
            />

            <section className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
              <article className="ui-panel p-5">
                <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-foreground">{isOwner ? "Aktivitas tim hari ini" : "Worklist hari ini"}</h2>
                    <p className="mt-1 text-sm text-muted">Informasi utama tanpa membuka panel panjang.</p>
                  </div>
                  <span className="ui-pill">Lihat semua</span>
                </div>
                <div className="mt-4 space-y-3">
                  {["Finalisasi konten Bliss", "Review hasil produksi", "Persiapan agenda besok"].map((label, index) => (
                    <div className="flex items-center gap-3 rounded-xl border border-line bg-[#f8fbfc] p-3" key={label}>
                      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${index === 0 ? "bg-[#d3e8e8] text-[#197f8f]" : "bg-[#e1e0ec] text-[#6a667e]"}`}>
                        {index === 0 ? <CheckCircle2 aria-hidden="true" size={18} /> : <Clock3 aria-hidden="true" size={18} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{label}</p>
                        <p className="mt-1 text-xs text-muted">Jengkar Media - Hari ini</p>
                      </div>
                      <span className="text-xs font-semibold text-muted">{index === 0 ? "Selesai" : "Berjalan"}</span>
                    </div>
                  ))}
                </div>
              </article>

              <article className="ui-panel p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d3e8e8] text-[#197f8f]">
                    <Sparkles aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <h2 className="text-xl font-extrabold text-foreground">Fokus hari ini</h2>
                    <p className="mt-1 text-sm text-muted">Agenda terdekat dan status penting.</p>
                  </div>
                </div>
                <div className="mt-5 rounded-2xl bg-[#18394d] p-5 text-white">
                  <p className="text-xs font-semibold uppercase text-[#aac0ca]">Agenda berikutnya</p>
                  <p className="mt-3 text-lg font-bold">Meeting evaluasi mingguan</p>
                  <p className="mt-2 text-sm text-[#c5d7de]">14.00 - Ruang meeting Rumah Jengkar</p>
                </div>
              </article>
            </section>
          </div>
        </div>
      </div>

      <nav className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-4 rounded-2xl bg-[#18394d] p-1.5 shadow-[0_14px_36px_rgba(24,57,77,0.3)] lg:hidden">
        {[LayoutDashboard, CalendarDays, ListChecks, Settings].map((Icon, index) => (
          <span className={`flex min-h-12 items-center justify-center rounded-xl ${index === 0 ? "bg-[#d8e8ec] text-[#17394d]" : "text-[#c5d7de]"}`} key={index}>
            <Icon aria-hidden="true" size={18} />
          </span>
        ))}
      </nav>
    </main>
  );
}
