import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { getAuthenticatedHome, getCurrentUserProfile, hasLocalSessionCookie } from "@/lib/auth";

import styles from "./login.module.css";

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
      redirect(getAuthenticatedHome(profile.role));
    }
  }

  return (
    <main className={styles.shell}>
      <h1 className="sr-only">Hari Ini Ngapain - Rumah Jengkar OPS</h1>
      <div aria-hidden="true" className={styles.background} />

      <div
        className={styles.formPlacement}
        style={{ gridTemplateColumns: "minmax(0, 48%) minmax(340px, 52%)" }}
      >
        <section
          aria-label="Login Rumah Jengkar OPS"
          className={styles.loginPanel}
          style={{ gridColumn: 2, justifySelf: "start" }}
        >
          <div className={styles.panelHeader}>
            <span className={styles.eyebrow}>RUMAH JENGKAR OPS</span>
            <p>Masuk untuk melanjutkan pekerjaan hari ini.</p>
          </div>
          <LoginForm />
        </section>
      </div>
    </main>
  );
}
