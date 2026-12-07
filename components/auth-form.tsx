"use client";

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { resendConfirmation, signIn, signUp } from "@/app/auth/actions";
import type { AuthActionState } from "@/lib/auth/state";
import { Alert } from "@/components/ui/alert";
import { buttonClass, inputClass } from "@/components/ui/classes";
import { Field } from "@/components/ui/field";

const initialState: AuthActionState = {};

type AuthMode = "login" | "signup" | "resend";

function focusMessage(node: HTMLElement | null) {
  if (!node) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  node.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  node.focus();
}

function PasswordField({
  id,
  name,
  autoComplete,
}: {
  id: string;
  name: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  const hintId = `${id}-hint`;

  return (
    <Field hint="อย่างน้อย 8 ตัวอักษร" hintId={hintId} htmlFor={id} label="รหัสผ่าน">
      <div className="relative">
        <input
          aria-describedby={hintId}
          autoComplete={autoComplete}
          className={`${inputClass} pr-20`}
          id={id}
          minLength={8}
          name={name}
          required
          type={visible ? "text" : "password"}
        />
        <button
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-foreground"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? "ซ่อน" : "แสดง"}
        </button>
      </div>
    </Field>
  );
}

export function AuthForm({ showResend = false }: { showResend?: boolean }) {
  const [mode, setMode] = useState<AuthMode>(showResend ? "resend" : "login");
  const [seenResendPrompt, setSeenResendPrompt] = useState(showResend);
  const [email, setEmail] = useState("");
  const [loginState, loginAction, isLoggingIn] = useActionState(signIn, initialState);
  const [signupState, signupAction, isSigningUp] = useActionState(signUp, initialState);
  const [resendState, resendAction, isResending] = useActionState(resendConfirmation, initialState);
  const loginMessageRef = useRef<HTMLDivElement>(null);
  const signupMessageRef = useRef<HTMLDivElement>(null);
  const resendMessageRef = useRef<HTMLDivElement>(null);
  const loginTabRef = useRef<HTMLButtonElement>(null);
  const signupTabRef = useRef<HTMLButtonElement>(null);

  if (loginState.showResend && !seenResendPrompt) {
    setSeenResendPrompt(true);
    setMode("resend");
  }

  useEffect(() => {
    if (loginState.error || loginState.message) focusMessage(loginMessageRef.current);
  }, [loginState.error, loginState.message]);

  useEffect(() => {
    if (signupState.error || signupState.message) focusMessage(signupMessageRef.current);
  }, [signupState.error, signupState.message]);

  useEffect(() => {
    if (resendState.error || resendState.message) focusMessage(resendMessageRef.current);
  }, [resendState.error, resendState.message]);

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = mode === "login" ? "signup" : "login";
    setMode(next);
    (next === "login" ? loginTabRef : signupTabRef).current?.focus();
  }

  return (
    <div>
      {mode === "resend" ? (
        <div className="mb-5">
          <h2 className="text-lg font-semibold">ส่งลิงก์ยืนยันใหม่</h2>
          <button
            className="mt-2 text-sm font-medium text-foreground underline underline-offset-2"
            onClick={() => setMode("login")}
            type="button"
          >
            กลับไปเข้าสู่ระบบ
          </button>
        </div>
      ) : (
        <div className="mb-5">
          <div aria-label="เลือกแบบฟอร์ม" className="grid grid-cols-2 gap-1 rounded-lg bg-background p-1" role="tablist">
            <button
              aria-controls="auth-panel"
              aria-selected={mode === "login"}
              className={`min-h-11 rounded-md px-3 text-sm font-semibold ${mode === "login" ? "bg-accent-strong text-white" : "text-muted hover:text-foreground"}`}
              id="tab-login"
              onClick={() => setMode("login")}
              onKeyDown={onTabKey}
              ref={loginTabRef}
              role="tab"
              tabIndex={mode === "login" ? 0 : -1}
              type="button"
            >
              เข้าสู่ระบบ
            </button>
            <button
              aria-controls="auth-panel"
              aria-selected={mode === "signup"}
              className={`min-h-11 rounded-md px-3 text-sm font-semibold ${mode === "signup" ? "bg-accent-strong text-white" : "text-muted hover:text-foreground"}`}
              id="tab-signup"
              onClick={() => setMode("signup")}
              onKeyDown={onTabKey}
              ref={signupTabRef}
              role="tab"
              tabIndex={mode === "signup" ? 0 : -1}
              type="button"
            >
              สมัครสมาชิก
            </button>
          </div>
          <button
            className="mt-3 text-sm font-medium text-foreground underline underline-offset-2"
            onClick={() => setMode("resend")}
            type="button"
          >
            ยังไม่ได้รับอีเมลยืนยัน?
          </button>
        </div>
      )}

      <div aria-labelledby={mode === "resend" ? undefined : mode === "login" ? "tab-login" : "tab-signup"} id="auth-panel" role={mode === "resend" ? undefined : "tabpanel"}>
        {loginState.showResend && loginState.error ? (
          <div className="mb-4" ref={loginMessageRef} tabIndex={-1}>
            <Alert tone="warning">{loginState.error}</Alert>
          </div>
        ) : null}

        {mode === "login" ? (
          <form action={loginAction} className="grid gap-4">
            <Field htmlFor="login-email" label="อีเมล">
              <input
                autoComplete="email"
                className={inputClass}
                id="login-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                spellCheck={false}
                type="email"
                value={email}
              />
            </Field>
            <PasswordField autoComplete="current-password" id="login-password" name="password" />
            {loginState.error && !loginState.showResend ? (
              <div ref={loginMessageRef} tabIndex={-1}>
                <Alert tone="danger">{loginState.error}</Alert>
              </div>
            ) : null}
            <button aria-busy={isLoggingIn} className={buttonClass("primary", "w-full")} disabled={isLoggingIn} type="submit">
              {isLoggingIn ? "กำลังเข้าสู่ระบบ" : "เข้าสู่ระบบ"}
            </button>
          </form>
        ) : null}

        {mode === "signup" ? (
          <form action={signupAction} className="grid gap-4">
            <Field hint="2–40 ตัวอักษร" hintId="signup-display-hint" htmlFor="signup-display" label="ชื่อที่แสดง">
              <input
                aria-describedby="signup-display-hint"
                autoComplete="nickname"
                className={inputClass}
                id="signup-display"
                maxLength={40}
                minLength={2}
                name="displayName"
                required
              />
            </Field>
            <Field htmlFor="signup-email" label="อีเมล">
              <input
                autoComplete="email"
                className={inputClass}
                id="signup-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                spellCheck={false}
                type="email"
                value={email}
              />
            </Field>
            <PasswordField autoComplete="new-password" id="signup-password" name="password" />
            {signupState.error || signupState.message ? (
              <div ref={signupMessageRef} tabIndex={-1}>
                {signupState.error ? <Alert tone="danger">{signupState.error}</Alert> : null}
                {signupState.message ? <Alert tone="success">{signupState.message}</Alert> : null}
              </div>
            ) : null}
            <button aria-busy={isSigningUp} className={buttonClass("primary", "w-full")} disabled={isSigningUp} type="submit">
              {isSigningUp ? "กำลังสร้างบัญชี" : "สร้างบัญชีทดสอบ"}
            </button>
          </form>
        ) : null}

        {mode === "resend" ? (
          <form action={resendAction} className="grid gap-4">
            <Field htmlFor="resend-email" label="อีเมลที่ใช้สมัคร">
              <input
                autoComplete="email"
                className={inputClass}
                id="resend-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                spellCheck={false}
                type="email"
                value={email}
              />
            </Field>
            {resendState.error || resendState.message ? (
              <div ref={resendMessageRef} tabIndex={-1}>
                {resendState.error ? <Alert tone="danger">{resendState.error}</Alert> : null}
                {resendState.message ? <Alert tone="success">{resendState.message}</Alert> : null}
              </div>
            ) : null}
            <button aria-busy={isResending} className={buttonClass("secondary", "w-full")} disabled={isResending} type="submit">
              {isResending ? "กำลังส่ง" : "ส่งลิงก์ยืนยันใหม่"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
