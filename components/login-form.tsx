"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useRouter } from "next/navigation";

import { loginAction, type LoginActionState } from "@/app/login/actions";

import styles from "./login-form.module.css";

const initialState: LoginActionState = {
  error: null,
  redirectTo: null,
};

type LoginFormProps = {
  submitDisabled?: boolean;
};

export function LoginForm({ submitDisabled = false }: LoginFormProps) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [isRedirecting, startTransition] = useTransition();
  const isSubmitLocked = submitDisabled || isPending || isRedirecting;

  useEffect(() => {
    if (!state.redirectTo) {
      return;
    }

    startTransition(() => {
      router.replace(state.redirectTo ?? "/dashboard");
    });
  }, [router, startTransition, state.redirectTo]);

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.field}>
        <label htmlFor="identifier">Username</label>
        <input
          autoComplete="username"
          className={styles.input}
          disabled={isPending}
          id="identifier"
          name="identifier"
          placeholder="Masukkan username atau email"
          type="text"
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="password">Password</label>
        <div className={styles.passwordField}>
          <input
            autoComplete="current-password"
            className={styles.input}
            disabled={isPending}
            id="password"
            name="password"
            placeholder="Masukkan password"
            type={showPassword ? "text" : "password"}
          />
          <button
            aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
            className={styles.passwordToggle}
            disabled={isPending}
            onClick={() => setShowPassword((current) => !current)}
            style={{ color: "#13243a" }}
            type="button"
          >
            {showPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
            <span>{showPassword ? "Tutup" : "Lihat"}</span>
          </button>
        </div>
      </div>

      {state.error ? (
        <div className={styles.error} role="alert">
          {state.error}
        </div>
      ) : null}

      <button
        className={styles.submitButton}
        disabled={isSubmitLocked}
        type="submit"
      >
        <LogIn aria-hidden="true" size={19} />
        {isPending || isRedirecting
          ? "Memproses..."
          : submitDisabled
            ? "Login belum aktif"
            : "Masuk ke aplikasi"}
      </button>
    </form>
  );
}
