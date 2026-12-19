export default function SalesLoading() {
  return <main className="min-h-screen bg-[#dce8ec] p-6"><div className="mx-auto max-w-5xl animate-pulse space-y-4"><div className="h-24 rounded-xl bg-white/70" /><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div className="h-32 rounded-xl bg-white/70" key={index} />)}</div></div></main>;
}
