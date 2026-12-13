import Image from "next/image";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { getCurrentUserProfile, hasLocalSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function LoginPage() {
  if (await hasLocalSessionCookie()) {
    let profile = null;

    try {
      profile = await getCurrentUserProfile();
    } catch (error) {
      console.error("[ops-login] failed to resolve current user profile", error);
    }

    if (profile) {
      redirect("/dashboard");
    }
  }

  return (
    <main className="ui-page-shell relative isolate z-[60] flex items-center justify-center">
      <section className="ui-panel relative z-[60] w-full max-w-4xl p-6 md:p-8">
        <div className="flex flex-col items-center text-center">
          <Image
            alt="Logo Rumah Jengkar"
            className="h-[88px] w-[88px] object-contain md:h-[96px] md:w-[96px]"
            height={100}
            src="/rumah-jengkar-logo.png"
            width={100}
          />
          <div className="ui-pill mt-6">Jengkar KPI</div>
          <h1 className="mt-5 max-w-[14ch] text-3xl font-extrabold leading-[1.02] tracking-[-0.04em] text-foreground sm:max-w-[15ch] sm:text-4xl md:max-w-[16ch] md:text-5xl lg:text-6xl">
            Thinkless Feelmore
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted md:text-base">
            Masuk ke dashboard operasional Rumah Jengkar untuk absensi, progress kerja, KPI, dan bonus tim.
          </p>
        </div>

        <div className="relative z-[70] mx-auto mt-8 max-w-3xl pointer-events-auto">
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
