"use client";

export default function SalesError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#dce8ec] p-6">
      <section className="w-full max-w-xl rounded-xl bg-white p-8 text-center shadow-xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-700">Proses belum berhasil</p>
        <h1 className="mt-3 text-2xl font-extrabold">Data Sales belum dapat diproses.</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Periksa kembali data wajib dan coba ulang. Tidak ada perubahan sebagian yang disimpan.</p>
        <button className="mt-6 h-11 rounded-lg bg-slate-950 px-5 text-sm font-bold text-white" onClick={reset}>Coba lagi</button>
      </section>
    </main>
  );
}
