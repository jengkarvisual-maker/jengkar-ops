import {
  BarChart3,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Megaphone,
  Settings2,
  Target,
  Users,
} from "lucide-react";
import Link from "next/link";

import {
  createActivityAction,
  createBrandAction,
  createCampaignAction,
  createCampaignSpendAction,
  createOpportunityAction,
  createTargetAction,
  completeFollowUpAction,
  scheduleFollowUpAction,
  transferOpportunityAction,
  updateOpportunityStageAction,
  assignBrandAction,
} from "@/app/sales/actions";
import { SignOutButton } from "@/components/sign-out-button";
import { RupiahInput } from "@/components/rupiah-input";
import { SalesServiceFields } from "@/components/sales-service-fields";
import {
  SalesPortalActivityCategory,
  SalesPortalCampaignStatus,
  SalesPortalChannel,
  SalesPortalContactType,
  SalesPortalLeadDirection,
  SalesPortalLeadSource,
  SalesPortalLostReason,
  SalesPortalRole,
  SalesPortalTargetMetric,
} from "@prisma/client";
import { getSalesPortalData, SALES_STAGE_LABELS, SALES_STAGE_ORDER } from "@/lib/sales-portal";
import { formatRupiah } from "@/lib/currency";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type SalesView = "overview" | "pipeline" | "activity" | "campaign" | "reports" | "settings";

const viewItems: Array<{ id: SalesView; label: string; icon: typeof BarChart3 }> = [
  { id: "overview", label: "Dashboard", icon: BarChart3 },
  { id: "pipeline", label: "Calon Klien", icon: Users },
  { id: "activity", label: "Aktivitas", icon: CheckCircle2 },
  { id: "campaign", label: "Campaign", icon: Megaphone },
  { id: "reports", label: "Laporan", icon: BriefcaseBusiness },
  { id: "settings", label: "Pengaturan", icon: Settings2 },
];

const metricLabels: Record<SalesPortalTargetMetric, string> = {
  INSTAGRAM_POST: "Instagram post",
  THREADS_POST: "Threads post",
  INSTAGRAM_COMMENT: "Komentar Instagram",
  THREADS_COMMENT: "Komentar Threads",
  REPLY: "Balas komentar",
  INSTAGRAM_STORY_REPOST: "Repost story",
  APPROACHING: "Approaching",
  FOLLOW_UP: "Follow-up",
};

const contactTypeLabels: Record<SalesPortalContactType, string> = {
  PHONE: "Nomor telepon",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  INSTAGRAM: "Instagram",
  OTHER: "Kontak lainnya",
};

const directionLabels: Record<SalesPortalLeadDirection, string> = {
  INBOUND: "Inbound - calon klien menghubungi lebih dulu",
  OUTBOUND: "Outbound - tim menghubungi calon klien",
  UNKNOWN: "Belum diketahui",
};

const channelLabels: Record<SalesPortalChannel, string> = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  EMAIL: "Email",
  PHONE: "Telepon",
  OFFLINE: "Tatap muka / offline",
  OTHER: "Channel lainnya",
  UNKNOWN: "Belum diketahui",
};

function inputClass() {
  return "sales-input";
}

function textareaClass() {
  return "sales-textarea";
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(value);
}

function readView(value?: string): SalesView {
  return viewItems.some((item) => item.id === value) ? (value as SalesView) : "overview";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="sales-field"><span>{label}</span>{children}</label>;
}

function SubmitButton({ children }: { children: React.ReactNode }) {
  return <button className="sales-button-primary" type="submit">{children}</button>;
}

export default async function SalesPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const params = searchParams ? await searchParams : {};
  const view = readView(typeof params.view === "string" ? params.view : undefined);
  const month = typeof params.month === "string" ? params.month : undefined;
  const data = await getSalesPortalData(month);
  const isAdmin = data.membership.role === SalesPortalRole.ADMIN;
  const activityByMetric = new Map<SalesPortalTargetMetric, number>();
  for (const activity of data.activities) {
    if (activity.metric) activityByMetric.set(activity.metric, (activityByMetric.get(activity.metric) ?? 0) + activity.count);
  }

  return (
    <main className="sales-page">
      <div className="sales-layout">
        <aside className="sales-sidebar">
          <div className="sales-identity">
            <div>
              <p className="sales-kicker">Rumah Jengkar</p>
              <h1>Sales Portal</h1>
              <p>{data.user.name}</p>
            </div>
            <span className="sales-role">
              {isAdmin ? "Admin operasional" : "Owner - hanya lihat"}
            </span>
          </div>
          <nav className="sales-nav">
            {viewItems.map((item) => {
              const Icon = item.icon;
              return <Link key={item.id} href={`/sales?view=${item.id}&month=${data.range.monthKey}`} className={`sales-nav-link ${view === item.id ? "is-active" : ""}`}><Icon size={17} /><span>{item.label}</span></Link>;
            })}
          </nav>
          <SignOutButton className="sales-signout" label="Keluar" pendingLabel="Keluar..." />
        </aside>

        <section className="sales-content">
          <header className="sales-header">
            <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-800">{viewItems.find((item) => item.id === view)?.label}</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight md:text-3xl">Sales & Marketing 2027</h2></div>
            <div className="sales-header-actions"><form className="sales-period-form" method="get"><input name="view" type="hidden" value={view} /><input className={inputClass()} name="month" type="month" defaultValue={data.range.monthKey} /><button className="sales-button-secondary" type="submit">Tampilkan</button></form>{view === "reports" ? <a className="sales-button-primary" href={`/api/sales/export?month=${data.range.monthKey}`}>Export CSV</a> : null}</div>
          </header>

          {view === "overview" ? <>
            <div className="sales-metric-grid">
              {[
                ["Pipeline aktif", data.summary.activePipeline, Users],
                ["Follow-up terlambat", data.summary.overdueFollowUps, CalendarClock],
                ["Closing bulan ini", data.summary.wonCount, Target],
                ["Omzet won", formatRupiah(data.summary.wonRevenue), CircleDollarSign],
              ].map(([label, value, icon]) => { const Icon = icon as typeof Users; return <article className="rounded-xl border border-white/80 bg-white/75 p-5 shadow-sm" key={String(label)}><Icon className="text-cyan-800" size={22} /><p className="mt-5 text-sm text-slate-500">{String(label)}</p><strong className="mt-1 block text-2xl">{String(value)}</strong></article>; })}
            </div>
            <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
              <article className="rounded-xl bg-white/75 p-5 shadow-sm"><h3 className="text-lg font-bold">Funnel keseluruhan</h3><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{SALES_STAGE_ORDER.map((stage) => { const group = data.stageGroups.find((item) => item.stage === stage); return <div className="rounded-lg bg-slate-100 p-4" key={stage}><span className="text-xs font-semibold text-slate-500">{SALES_STAGE_LABELS[stage]}</span><strong className="mt-2 block text-2xl">{group?._count._all ?? 0}</strong><small className="text-slate-500">{formatRupiah(group?._sum.finalValue ?? group?._sum.estimatedValue ?? 0)}</small></div>; })}</div></article>
              <article className="sales-dark-card rounded-xl bg-[#17384b] p-5 text-white shadow-sm"><h3 className="text-lg font-bold">Follow-up terdekat</h3><div className="mt-4 space-y-3">{data.followUps.slice(0, 5).map((item) => <div className="rounded-lg bg-white/10 p-3" key={item.id}><strong className="block text-sm">{item.opportunity.customer.name}</strong><span className="text-xs text-slate-300">{item.opportunity.brand.name} · {formatDate(item.dueAt)}</span></div>)}{data.followUps.length === 0 ? <p className="text-sm text-slate-300">Tidak ada follow-up tertunda.</p> : null}</div></article>
            </div>
          </> : null}

          {view === "pipeline" ? <>
            {isAdmin ? <details className="sales-card sales-form-panel" open><summary className="cursor-pointer text-lg font-bold">Tambah calon klien</summary><form action={createOpportunityAction} className="sales-form-grid">
              <Field label="Nama calon klien"><input className={inputClass()} name="customerName" required /></Field><Field label="Perusahaan"><input className={inputClass()} name="company" /></Field>
              <Field label="Jenis kontak"><select className={inputClass()} name="contactType">{Object.values(SalesPortalContactType).map((value) => <option value={value} key={value}>{contactTypeLabels[value]}</option>)}</select></Field><Field label="Nomor / akun kontak"><input className={inputClass()} name="contactValue" required /></Field>
              <SalesServiceFields brands={data.brands.map((item) => ({ id: item.id, name: item.name, slug: item.slug }))} />
              <Field label="Arah lead"><select className={inputClass()} name="direction">{Object.values(SalesPortalLeadDirection).map((value) => <option value={value} key={value}>{directionLabels[value]}</option>)}</select></Field><Field label="Sumber awal"><select className={inputClass()} name="firstSource">{Object.values(SalesPortalLeadSource).map((value) => <option key={value}>{value}</option>)}</select></Field>
              <Field label="Channel komunikasi"><select className={inputClass()} name="channel">{Object.values(SalesPortalChannel).map((value) => <option value={value} key={value}>{channelLabels[value]}</option>)}</select></Field><Field label="PIC"><select className={inputClass()} name="picUserId">{data.staff.filter((item) => item.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((item) => <option value={item.id} key={item.id}>{item.username}</option>)}</select></Field>
              <Field label="Estimasi nilai"><RupiahInput className={inputClass()} name="estimatedValue" defaultValue="0" /></Field><Field label="Follow-up awal"><input className={inputClass()} name="followUpAt" type="datetime-local" /></Field>
              <Field label="Tanggal kebutuhan"><input className={inputClass()} name="neededAt" type="datetime-local" /></Field><Field label="Campaign utama"><select className={inputClass()} name="primaryCampaignId"><option value="">Tanpa campaign</option>{data.campaigns.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field>
              <div className="sales-field-wide"><Field label="Catatan"><textarea className={textareaClass()} name="notes" /></Field></div><SubmitButton>Simpan calon klien</SubmitButton>
            </form></details> : null}
            <div className="overflow-x-auto pb-2"><div className="grid min-w-[1380px] grid-cols-7 gap-3">{SALES_STAGE_ORDER.map((stage) => <section className="rounded-xl bg-white/60 p-3" key={stage}><div className="flex items-center justify-between"><h3 className="text-sm font-bold">{SALES_STAGE_LABELS[stage]}</h3><span className="rounded-full bg-white px-2 py-1 text-xs">{data.opportunities.filter((item) => item.stage === stage).length}</span></div><div className="mt-3 space-y-3">{data.opportunities.filter((item) => item.stage === stage).map((item) => <article className="rounded-lg border border-black/5 bg-white p-3 shadow-sm" key={item.id}><strong className="block text-sm">{item.customer.name}</strong><span className="mt-1 block text-xs text-slate-500">{item.brand.name} · {item.serviceName}</span><span className="mt-2 block text-sm font-bold">{formatRupiah(item.finalValue ?? item.estimatedValue)}</span><small className="mt-1 block text-slate-500">PIC {item.currentPic.username}</small>{item.followUps[0] ? <small className={`${item.followUps[0].dueAt < data.now ? "text-red-700" : "text-cyan-800"} mt-2 block font-semibold`}>FU {formatDate(item.followUps[0].dueAt)}</small> : null}{isAdmin ? <details className="mt-3 border-t pt-2"><summary className="cursor-pointer text-xs font-bold">Kelola</summary><div className="mt-3 space-y-3"><form action={updateOpportunityStageAction} className="grid gap-2"><input name="opportunityId" type="hidden" value={item.id} /><select className={inputClass()} name="stage" defaultValue={item.stage}>{SALES_STAGE_ORDER.map((value) => <option value={value} key={value}>{SALES_STAGE_LABELS[value]}</option>)}</select><RupiahInput className={inputClass()} name="finalValue" placeholder="Rp 0" /><select className={inputClass()} name="lostReason" defaultValue="OTHER">{Object.values(SalesPortalLostReason).map((value) => <option key={value}>{value}</option>)}</select><button className="rounded-lg bg-slate-950 py-2 text-xs font-bold text-white">Ubah tahap</button></form><form action={transferOpportunityAction} className="grid gap-2"><input name="opportunityId" type="hidden" value={item.id} /><select className={inputClass()} name="picUserId" defaultValue={item.currentPicUserId}>{data.staff.filter((staff) => staff.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((staff) => <option value={staff.id} key={staff.id}>{staff.username}</option>)}</select><button className="rounded-lg border py-2 text-xs font-bold">Pindah PIC</button></form><form action={scheduleFollowUpAction} className="grid gap-2"><input name="opportunityId" type="hidden" value={item.id} /><input name="assignedToUserId" type="hidden" value={item.currentPicUserId} /><input className={inputClass()} name="dueAt" type="datetime-local" required /><button className="rounded-lg border py-2 text-xs font-bold">Jadwalkan FU</button></form></div></details> : null}</article>)}</div></section>)}</div></div>
          </> : null}

          {view === "activity" ? <div className="grid gap-4 xl:grid-cols-[.85fr_1.15fr]">
            {isAdmin ? <article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Catat aktivitas</h3><form action={createActivityAction} className="mt-4 grid gap-3"><Field label="Pelaksana"><select className={inputClass()} name="userId">{data.staff.filter((item) => item.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((item) => <option value={item.id} key={item.id}>{item.username}</option>)}</select></Field><Field label="Brand"><select className={inputClass()} name="brandId">{data.brands.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><Field label="Kategori"><select className={inputClass()} name="category">{Object.values(SalesPortalActivityCategory).map((value) => <option key={value}>{value}</option>)}</select></Field><Field label="Jenis aktivitas"><input className={inputClass()} name="activityType" required /></Field><Field label="Metrik target"><select className={inputClass()} name="metric"><option value="">Tidak terkait target</option>{Object.values(SalesPortalTargetMetric).map((value) => <option value={value} key={value}>{metricLabels[value]}</option>)}</select></Field><div className="grid grid-cols-2 gap-3"><Field label="Tanggal"><input className={inputClass()} name="activityDate" type="date" required /></Field><Field label="Jumlah"><input className={inputClass()} name="count" type="number" min="1" defaultValue="1" /></Field></div><Field label="Bukti (opsional)"><input accept="image/*,application/pdf" className={inputClass()} name="evidenceFile" type="file" /></Field><Field label="Catatan"><textarea className={textareaClass()} name="notes" /></Field><SubmitButton>Simpan aktivitas</SubmitButton></form></article> : null}
            <article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Aktivitas {data.range.monthKey}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{data.activities.map((item) => <div className="rounded-lg bg-slate-100 p-4" key={item.id}><div className="flex items-start justify-between gap-3"><strong className="text-sm">{item.activityType}</strong><span className="rounded-full bg-white px-2 py-1 text-xs font-bold">{item.count}</span></div><p className="mt-1 text-xs text-slate-500">{item.user.username} · {item.brand.name} · {item.activityDate.toLocaleDateString("id-ID")}</p>{item.notes ? <p className="mt-2 text-sm">{item.notes}</p> : null}{item.evidence[0] ? <a className="mt-2 inline-block text-xs font-bold text-cyan-800" href={item.evidence[0].driveUrl} target="_blank" rel="noreferrer">Buka bukti</a> : null}</div>)}{data.activities.length === 0 ? <p className="text-sm text-slate-500">Belum ada aktivitas pada bulan ini.</p> : null}</div></article>
          </div> : null}

          {view === "campaign" ? <div className="space-y-4">{isAdmin ? <div className="grid gap-4 xl:grid-cols-2"><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Campaign baru</h3><form action={createCampaignAction} className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="Nama"><input className={inputClass()} name="name" required /></Field><Field label="Platform"><input className={inputClass()} name="platform" required /></Field><Field label="Brand"><select className={inputClass()} name="brandId">{data.brands.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><Field label="PIC"><select className={inputClass()} name="picUserId"><option value="">Belum ditentukan</option>{data.staff.filter((item) => item.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((item) => <option value={item.id} key={item.id}>{item.username}</option>)}</select></Field><Field label="Mulai"><input className={inputClass()} name="startsAt" type="date" required /></Field><Field label="Selesai"><input className={inputClass()} name="endsAt" type="date" /></Field><Field label="Budget"><RupiahInput className={inputClass()} name="budget" defaultValue="0" /></Field><Field label="Status"><select className={inputClass()} name="status">{Object.values(SalesPortalCampaignStatus).map((value) => <option key={value}>{value}</option>)}</select></Field><div className="sm:col-span-2"><Field label="Tujuan"><textarea className={textareaClass()} name="objective" /></Field></div><SubmitButton>Simpan campaign</SubmitButton></form></article><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Catat biaya campaign</h3><form action={createCampaignSpendAction} className="mt-4 grid gap-3"><Field label="Campaign"><select className={inputClass()} name="campaignId">{data.campaigns.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><Field label="Tanggal"><input className={inputClass()} name="spendDate" type="date" required /></Field><Field label="Nominal"><RupiahInput className={inputClass()} name="amount" required /></Field><Field label="Catatan"><textarea className={textareaClass()} name="note" /></Field><SubmitButton>Simpan biaya</SubmitButton></form></article></div> : null}<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.campaigns.map((item) => { const spend = item.spends.reduce((sum, row) => sum + row.amount, 0); const won = item.opportunities.filter((row) => row.stage === "CLOSING_WON").reduce((sum, row) => sum + (row.finalValue ?? 0), 0); return <article className="rounded-xl bg-white/80 p-5 shadow-sm" key={item.id}><span className="rounded-full bg-cyan-100 px-3 py-1 text-xs font-bold text-cyan-900">{item.status}</span><h3 className="mt-4 text-lg font-bold">{item.name}</h3><p className="text-sm text-slate-500">{item.brand.name} · {item.platform}</p><dl className="mt-5 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-slate-500">Budget</dt><dd className="font-bold">{formatRupiah(item.budget)}</dd></div><div><dt className="text-slate-500">Biaya bulan</dt><dd className="font-bold">{formatRupiah(spend)}</dd></div><div><dt className="text-slate-500">Lead</dt><dd className="font-bold">{item.opportunities.length}</dd></div><div><dt className="text-slate-500">Revenue won</dt><dd className="font-bold">{formatRupiah(won)}</dd></div></dl></article>; })}</div></div> : null}

          {view === "reports" ? <div className="grid gap-4 xl:grid-cols-2"><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Kinerja target</h3><div className="mt-4 space-y-3">{data.targets.map((target) => { const actual = activityByMetric.get(target.metric) ?? 0; const progress = Math.min(100, Math.round((actual / target.targetValue) * 100)); return <div key={target.id}><div className="flex justify-between gap-3 text-sm"><span>{target.user.username} · {metricLabels[target.metric]} · {target.brand.name}</span><strong>{actual}/{target.targetValue}</strong></div><div className="mt-2 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-cyan-700" style={{ width: `${progress}%` }} /></div></div>; })}{data.targets.length === 0 ? <p className="text-sm text-slate-500">Belum ada target aktif.</p> : null}</div></article><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Ringkasan pipeline</h3><div className="mt-4 space-y-3">{data.stageGroups.map((item) => <div className="flex items-center justify-between rounded-lg bg-slate-100 p-4" key={item.stage}><span className="text-sm">{SALES_STAGE_LABELS[item.stage]}</span><strong>{item._count._all} · {formatRupiah(item._sum.finalValue ?? item._sum.estimatedValue ?? 0)}</strong></div>)}</div></article></div> : null}

          {view === "settings" ? <div className="grid gap-4 xl:grid-cols-3">{isAdmin ? <><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Tambah brand</h3><form action={createBrandAction} className="mt-4 grid gap-3"><Field label="Nama brand"><input className={inputClass()} name="name" required /></Field><SubmitButton>Simpan brand</SubmitButton></form></article><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Akses brand admin</h3><form action={assignBrandAction} className="mt-4 grid gap-3"><Field label="Admin"><select className={inputClass()} name="userId">{data.staff.filter((item) => item.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((item) => <option value={item.id} key={item.id}>{item.username}</option>)}</select></Field><Field label="Brand"><select className={inputClass()} name="brandId">{data.brands.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><SubmitButton>Berikan akses</SubmitButton></form></article><article className="rounded-xl bg-white/80 p-5 shadow-sm"><h3 className="text-lg font-bold">Target kombinasi admin + brand</h3><form action={createTargetAction} className="mt-4 grid gap-3"><Field label="Admin"><select className={inputClass()} name="userId">{data.staff.filter((item) => item.salesPortalMembership?.role === SalesPortalRole.ADMIN).map((item) => <option value={item.id} key={item.id}>{item.username}</option>)}</select></Field><Field label="Brand"><select className={inputClass()} name="brandId">{data.brands.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><Field label="Metrik"><select className={inputClass()} name="metric">{Object.values(SalesPortalTargetMetric).map((value) => <option value={value} key={value}>{metricLabels[value]}</option>)}</select></Field><Field label="Target"><input className={inputClass()} name="targetValue" type="number" min="1" required /></Field><Field label="Berlaku mulai"><input className={inputClass()} name="effectiveFrom" type="date" required /></Field><Field label="Berlaku sampai"><input className={inputClass()} name="effectiveUntil" type="date" /></Field><SubmitButton>Simpan target</SubmitButton></form></article></> : <article className="rounded-xl bg-white/80 p-5 shadow-sm xl:col-span-3"><h3 className="text-lg font-bold">Akun read-only</h3><p className="mt-2 text-sm text-slate-600">Owner dapat membaca seluruh dashboard, pipeline, campaign, aktivitas, dan laporan tanpa hak mengubah data.</p></article>}</div> : null}

          {view === "overview" && isAdmin ? <article className="rounded-xl bg-white/75 p-5 shadow-sm"><h3 className="text-lg font-bold">Tindak lanjut hari ini</h3><div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.followUps.slice(0, 9).map((item) => <div className="rounded-lg border border-black/5 bg-white p-4" key={item.id}><strong className="block">{item.opportunity.customer.name}</strong><span className="text-sm text-slate-500">{item.opportunity.brand.name} · {item.assignedTo.username}</span><p className={`mt-2 text-sm font-semibold ${item.dueAt < data.now ? "text-red-700" : "text-cyan-800"}`}>{formatDate(item.dueAt)}</p><form action={completeFollowUpAction} className="mt-3"><input name="followUpId" type="hidden" value={item.id} /><button className="w-full rounded-lg bg-slate-950 py-2 text-xs font-bold text-white">Tandai selesai</button></form></div>)}</div></article> : null}
        </section>
      </div>
    </main>
  );
}
