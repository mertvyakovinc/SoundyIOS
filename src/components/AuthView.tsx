import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { profileStore } from "../services/profileStore";
import { AccountError, accountRequest, type AuthProgress, type AuthResult } from "../services/accountApi";
import type { UserProfile } from "../types/profile";
import { AuthTelevisions } from "./AuthTelevisions";
import { AuthOnboarding } from "./AuthOnboarding";
import "./AuthView.css";

interface AuthViewProps {
  handheld?: boolean;
  onSuccess: (profile: UserProfile) => void;
  onClose?: () => void;
  canClose?: boolean;
}
type Mode = "login" | "register" | "reset";
const strings = {
  ru: {
    back: "Назад к музыке", minimize: "Свернуть", maximize: "Развернуть", close: "Закрыть",
    loginTitle: "Войти в Soundy", registerTitle: "Создать аккаунт", resetTitle: "Восстановить доступ",
    signIn: "Войти", otherAccount: "Другой аккаунт",
    identifier: "Логин или почта",
    registerIntro: "Укажи почту, чтобы получить код для регистрации.",
    email: "Электронная почта", code: "Код из письма", name: "Имя", password: "Пароль", newPassword: "Новый пароль",
    send: "Отправить код", verify: "Подтвердить", resend: "Отправить ещё раз", change: "Изменить почту",
    passwordMode: "Войти по паролю", codeMode: "Войти по коду", forgot: "Забыли пароль?",
    done: "Код отправлен на", changed: "Запроси новый код.", busy: "Подожди…",
    unavailable: "Сервер пока не отправляет письма для этого действия.", invalid: "Введи шесть цифр из письма.",
    failed: "Не удалось выполнить запрос.",
    factorTitle: "Подтверди вход", factorIntro: "Введи код из приложения для аутентификации или одноразовый резервный код.",
    factorCode: "Код подтверждения", factorBack: "Начать заново",
  },
  en: {
    back: "Back to music", minimize: "Minimize", maximize: "Maximize", close: "Close",
    loginTitle: "Sign in to Soundy", registerTitle: "Create an account", resetTitle: "Recover your account",
    signIn: "Sign in", otherAccount: "Use another account",
    identifier: "Username or email",
    registerIntro: "Enter your email to receive a sign-up code.",
    email: "Email address", code: "Email code", name: "Name", password: "Password", newPassword: "New password",
    send: "Send code", verify: "Confirm", resend: "Send again", change: "Change email",
    passwordMode: "Sign in with a password", codeMode: "Sign in with a code", forgot: "Forgot password?",
    done: "Code sent to", changed: "Request a new code.", busy: "One moment…",
    unavailable: "Email delivery is unavailable for this action.", invalid: "Enter the six digits from the email.",
    failed: "Could not complete the request.",
    factorTitle: "Verify your sign-in", factorIntro: "Enter the code from your authenticator app or a one-time recovery code.",
    factorCode: "Verification code", factorBack: "Start over",
  },
};

function AuthRow({ open, retain = false, children }: { open: boolean; retain?: boolean; children: React.ReactNode }) {
  const previous = useRef(children);
  useLayoutEffect(() => {
    if (open && retain) previous.current = children;
  }, [open, retain, children]);

  return (
    <div className="auth-row" data-open={open ? "" : undefined} inert={!open}>
      <div className="auth-row-clip">
        <div className="auth-row-content">{open || !retain ? children : previous.current}</div>
      </div>
    </div>
  );
}

export function AuthView({ onSuccess, onClose, canClose = false, handheld = false }: AuthViewProps) {
  const [remembered, setRemembered] = useState(profileStore.getRememberedAccount);
  const [mode, setMode] = useState<Mode>("login");
  const [showGuide, setShowGuide] = useState(false);
  const [logoTarget, setLogoTarget] = useState<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<keyof typeof strings>("ru");
  const [email, setEmail] = useState(remembered?.email ?? "");
  const [sentEmail, setSentEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordLogin, setPasswordLogin] = useState(true);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [factorChallenge, setFactorChallenge] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const logoAnchorRef = useRef<HTMLSpanElement>(null);
  const logoRef = useRef<HTMLImageElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const factorInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const copy = strings[lang];
  const usingPassword = mode === "login" && passwordLogin;
  const shownAccount = mode === "login" && !sentEmail && !factorChallenge ? remembered : null;
  const showFactor = Boolean(factorChallenge);
  const showCode = !showFactor && Boolean(sentEmail);
  const showEmail = !showFactor && !showCode && !shownAccount;
  const showName = showCode && mode === "register";
  const showPassword = !showFactor && (usingPassword || (showCode && mode !== "login"));
  const showFooter = !showFactor && !showCode;
  const modePath = mode === "reset" ? "reset-password" : mode;
  const canGoBack = canClose && onClose && !busy;
  const useWindowControls = isTauri();

  useEffect(() => {
    if (showFactor) factorInputRef.current?.focus({ preventScroll: true });
    else if (showCode) codeInputRef.current?.focus({ preventScroll: true });
  }, [showFactor, showCode]);
  useEffect(() => {
    if (!showGuide) titleRef.current?.focus({ preventScroll: true });
  }, [showGuide]);
  useLayoutEffect(() => {
    const anchor = logoAnchorRef.current;
    const logo = logoRef.current;
    if (!logo || !anchor) return;
    if (!logoTarget) {
      logo.style.transform = "";
      return;
    }

    function placeLogo() {
      if (!anchor || !logo || !logoTarget) return;
      const top = anchor.getBoundingClientRect();
      const card = logoTarget.getBoundingClientRect();
      if (!top.width || !card.width) return;
      const dx = (card.left + card.width / 2) - (top.left + top.width / 2);
      const dy = (card.top + card.height / 2) - (top.top + top.height / 2);
      logo.style.transform = `translate(${dx}px, ${dy}px) scale(${card.width / top.width})`;
    }

    placeLogo();
    const observer = new ResizeObserver(placeLogo);
    observer.observe(logoTarget);
    observer.observe(anchor);
    if (dialogRef.current) observer.observe(dialogRef.current);
    window.addEventListener("resize", placeLogo);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", placeLogo);
    };
  }, [logoTarget]);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timeout = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  function clearChallenge() {
    setFactorChallenge("");
    setSentEmail("");
    setCode("");
    setCooldown(0);
    setIssue("");
  }

  function selectMode(next: Mode, withPassword = true) {
    setMode(next);
    setPasswordLogin(withPassword);
    if (next === "login" && remembered) setEmail(remembered.email);
    setPassword("");
    clearChallenge();
  }

  async function sendCode() {
    const address = email.trim().toLowerCase();
    setBusy(true);
    setIssue("");
    try {
      const result = await accountRequest<{ ok: boolean; required?: boolean; dev?: boolean }>(
        "/api/auth/" + modePath + "/send-code", { email: address },
      );
      if (!result.ok || result.required === false || result.dev) throw new Error(copy.unavailable);
      setSentEmail(address);
      setCode("");
      setCooldown(60);
    } catch (error) {
      setIssue(error instanceof Error ? error.message : copy.failed);
    } finally { setBusy(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!factorChallenge && !usingPassword && !sentEmail) return sendCode();
    if (!factorChallenge && !usingPassword && !/^\d{6}$/.test(code)) { setIssue(copy.invalid); return; }
    setIssue("");
    setBusy(true);
    try {
      if (factorChallenge) {
        const session = await accountRequest<AuthResult>("/api/auth/2fa/verify", { challenge: factorChallenge, code });
        onSuccess(await profileStore.signIn(session));
        return;
      }
      const path = "/api/auth/" + (mode === "login" && !usingPassword ? "login/code" : modePath);
      const session = await accountRequest<AuthProgress>(path, {
        email: usingPassword ? email.trim().toLowerCase() : sentEmail,
        ...(!usingPassword ? { code } : {}),
        ...(usingPassword || mode === "register" ? { password } : {}),
        ...(mode === "register" ? { name: name.trim() } : {}),
        ...(mode === "reset" ? { newPassword: password } : {}),
        supportsTwoFactor: true,
        device: isTauri() ? (/Android/i.test(navigator.userAgent) ? "Soundy Android" : "Soundy Desktop") : "Soundy Web",
      });
      if ("twoFactorRequired" in session) {
        setFactorChallenge(session.challenge);
        setCode("");
        setPassword("");
        setCooldown(0);
        return;
      }
      onSuccess(await profileStore.signIn(session));
    } catch (error) {
      if (error instanceof AccountError && error.code === "challenge_expired") clearChallenge();
      setIssue(error instanceof Error ? error.message : copy.failed);
    } finally { setBusy(false); }
  }


  return (
    <dialog
      ref={dialogRef}
      className="soundy-auth-overlay"
      lang={lang}
      aria-labelledby="auth-title"
      onCancel={event => {
        event.preventDefault();
        if (showGuide) setShowGuide(false);
        else if (canGoBack) onClose();
      }}
    >
      <header className="auth-window-bar" data-tauri-drag-region>
        <span className="auth-logo-anchor" ref={logoAnchorRef}>
          <img className="auth-logo" ref={logoRef} src="/assets/nav_logo_hires.png" alt="Soundy" width="25" height="25" />
        </span>
        {canGoBack && (
          <button type="button" className="auth-back" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
            {copy.back}
          </button>
        )}
        {useWindowControls && (
          <div className="auth-window-controls">
            <button type="button" aria-label={copy.minimize} title={copy.minimize} onClick={() => void invoke("win_minimize").catch(() => {})}>
              <svg width="10" height="2" viewBox="0 0 10 2" aria-hidden="true">
                <rect width="10" height="1.5" rx="0.75" fill="currentColor" />
              </svg>
            </button>
            <button type="button" aria-label={copy.maximize} title={copy.maximize} onClick={() => void invoke("win_toggle_maximize").catch(() => {})}>
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
                <rect x="0.5" y="0.5" width="9" height="9" rx="1.5" />
              </svg>
            </button>
            <button type="button" aria-label={copy.close} title={copy.close} onClick={() => void invoke("win_close").catch(() => {})}>
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                <line x1="1" y1="1" x2="9" y2="9" />
                <line x1="9" y1="1" x2="1" y2="9" />
              </svg>
            </button>
          </div>
        )}
      </header>

      {showGuide ? <AuthOnboarding lang={lang} logoTargetRef={setLogoTarget} onBack={() => setShowGuide(false)} onDone={() => {
        selectMode("register");
        setShowGuide(false);
      }} /> : <div className="auth-layout" data-register={mode === "register" ? "" : undefined}>
          <section className="auth-panel">
            <div className="auth-heading">
              <AuthRow open={Boolean(shownAccount)} retain>{shownAccount && <img className="auth-avatar" src={shownAccount.avatar} alt="" width="60" height="60"
                onError={event => {
                  if (event.currentTarget.getAttribute("src") !== "/assets/nav_logo_hires.png") {
                    event.currentTarget.src = "/assets/nav_logo_hires.png";
                  }
                }} />}</AuthRow>
              <h1 id="auth-title" ref={titleRef} tabIndex={-1}>{shownAccount ? shownAccount.name : factorChallenge ? copy.factorTitle : copy[mode + "Title" as "loginTitle" | "registerTitle" | "resetTitle"]}</h1>
              <AuthRow open={Boolean(shownAccount) || showFactor || showCode || mode === "register"} retain>
                {shownAccount ? <p>{shownAccount.email}</p> : factorChallenge ? <p>{copy.factorIntro}</p> :
                sentEmail ? <p>{copy.done} <strong>{sentEmail}</strong></p> :
                mode === "register" ? <p>{copy.registerIntro}</p> : null}
              </AuthRow>
            </div>

            <form className="auth-fields" onSubmit={submit} aria-busy={busy}>
              <AuthRow open={showFactor}><fieldset className="auth-field" disabled={busy || !showFactor}>
                <label htmlFor="auth-factor">{copy.factorCode}</label>
                <input ref={factorInputRef} id="auth-factor" name="factor" autoComplete="one-time-code"
                  autoCapitalize="off" spellCheck={false} maxLength={24} required value={code} disabled={busy}
                  onChange={event => setCode(event.target.value)} />
              </fieldset></AuthRow>
              <AuthRow open={showCode}><fieldset className="auth-field" disabled={busy || !showCode}>
                <label htmlFor="auth-code">{copy.code}</label>
                <input ref={codeInputRef} id="auth-code" name="code" inputMode="numeric" autoComplete="one-time-code"
                  maxLength={6} required value={code}
                  onChange={event => setCode(event.target.value.replace(/\D/g, ""))} />
              </fieldset></AuthRow>
              {shownAccount && <input type="hidden" name="email" autoComplete="username" value={email} />}
              <AuthRow open={showEmail}><fieldset className={usingPassword ? "auth-field auth-icon-field" : "auth-field"} disabled={busy || !showEmail}>
                <label htmlFor="auth-email">{usingPassword ? copy.identifier : copy.email}</label>
                {usingPassword && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.5" /><path d="M5 19v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1Z" />
                </svg>}
                <input id="auth-email" name="email" type={usingPassword ? "text" : "email"}
                  autoComplete={usingPassword ? "username" : "email"} autoCapitalize="none" spellCheck={false}
                  placeholder={usingPassword ? copy.identifier : undefined} maxLength={120}
                  value={email} required disabled={busy} onChange={event => setEmail(event.target.value)} />
              </fieldset></AuthRow>
              <AuthRow open={showName}><fieldset className="auth-field" disabled={busy || !showName}>
                <label htmlFor="auth-name">{copy.name}</label>
                <input id="auth-name" name="name" autoComplete="nickname" maxLength={40}
                  value={name} required disabled={busy} onChange={event => setName(event.target.value)} />
              </fieldset></AuthRow>
              <AuthRow open={showPassword}><fieldset className="auth-field auth-icon-field" disabled={busy || !showPassword}>
                <label htmlFor="auth-password">{mode === "reset" ? copy.newPassword : copy.password}</label>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input id="auth-password" name="password" type="password" autoComplete={usingPassword ? "current-password" : "new-password"}
                  placeholder={mode === "reset" ? copy.newPassword : copy.password}
                  maxLength={128} minLength={usingPassword ? undefined : 8} required disabled={busy}
                  value={password} onChange={event => setPassword(event.target.value)} />
              </fieldset></AuthRow>

              <AuthRow open={Boolean(issue)} retain><p className="auth-issue" role={issue ? "alert" : undefined}>{issue}</p></AuthRow>
              <button type="submit" className="auth-submit" disabled={busy || (usingPassword && !factorChallenge && (!email.trim() || !password))}>
                {busy ? copy.busy : factorChallenge ? copy.verify : usingPassword ? copy.signIn : sentEmail ? copy.verify : copy.send}
              </button>
              <AuthRow open={showFactor || showCode || mode === "login"} retain><div className="auth-actions">
                {factorChallenge ? <button type="button" disabled={busy} onClick={clearChallenge}>{copy.factorBack}</button> : sentEmail ? <>
                  <button type="button" disabled={busy || cooldown > 0} onClick={() => void sendCode()}>
                    {copy.resend}{cooldown > 0 ? " · " + cooldown : ""}
                  </button>
                  <button type="button" disabled={busy} onClick={clearChallenge}>{copy.change}</button>
                </> : mode === "login" ? <>
                  <button type="button" disabled={busy} onClick={() => selectMode("login", !usingPassword)}>
                    {usingPassword ? copy.codeMode : copy.passwordMode}
                  </button>
                  <button type="button" disabled={busy} onClick={() => selectMode("reset")}>{copy.forgot}</button>
                </> : null}
              </div></AuthRow>
            </form>
            <AuthRow open={showFooter}><div className="auth-footer">
              {shownAccount ? <button type="button" disabled={busy} onClick={() => {
                profileStore.forgetRememberedAccount();
                setRemembered(null);
                selectMode("login");
                setEmail("");
              }}>{copy.otherAccount}</button> :
                <button type="button" disabled={busy} onClick={() => mode === "login" ? setShowGuide(true) : selectMode("login")}>
                  {mode === "login" ? copy.registerTitle : copy.signIn}
                </button>}
              <div className="auth-languages" role="group" aria-label={lang === "ru" ? "Язык" : "Language"}>
                <button type="button" lang="ru" aria-label="Русский" aria-pressed={lang === "ru"} onClick={() => setLang("ru")}>RU</button>
                <button type="button" lang="en" aria-label="English" aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
              </div>
            </div></AuthRow>
          </section>
        {!handheld && <div className="auth-art" aria-hidden="true">
          <AuthTelevisions />
        </div>}
      </div>}
    </dialog>
  );
}
