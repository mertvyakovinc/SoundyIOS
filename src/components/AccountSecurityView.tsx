import { useEffect, useState, type FormEvent } from "react";
import { AccountError, type AccountSecurity } from "../services/accountApi";
import { profileStore } from "../services/profileStore";
import { MusicDialog } from "./MusicDialog";
import "./AccountSecurityView.css";

type Action = "setup" | "enable" | "disable" | "recovery" | "password";
const actionLabels: Record<Action, string> = {
  setup: "Настроить 2FA",
  enable: "Включить 2FA",
  disable: "Отключить 2FA",
  recovery: "Выпустить новые коды",
  password: "Сменить пароль",
};
const dateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" });

export function AccountSecurityView({ onDismiss }: { onDismiss: () => void }) {
  const [account, setAccount] = useState<AccountSecurity | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadCount, setLoadCount] = useState(0);

  useEffect(() => {
    let active = true;
    profileStore.securityRequest<AccountSecurity>("/api/auth/security").then(data => {
      if (active) setAccount(data);
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, [loadCount]);

  function choose(next: Action | null) {
    setAction(next);
    setPassword("");
    setNewPassword("");
    setCode("");
    setSecret("");
    setError("");
    setNotice("");
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Скопировано.");
    } catch {
      setNotice("Выдели и скопируй текст вручную.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!action || busy) return;
    setBusy(true);
    setError("");
    try {
      if (action === "setup") {
        const result = await profileStore.securityRequest<{ secret: string }>("/api/auth/2fa/setup", { password });
        choose("enable");
        setSecret(result.secret);
        return;
      }
      if (action === "password") {
        await profileStore.securityRequest("/api/auth/password", { old: password, new: newPassword, code });
      } else {
        const result = await profileStore.securityRequest<{ recoveryCodes?: string[] }>(`/api/auth/2fa/${action}`, { password, code });
        setRecoveryCodes(result.recoveryCodes ?? []);
      }
      choose(null);
      setNotice(action === "password" ? "Пароль изменён." : action === "disable" ? "Защита отключена."
        : action === "enable" ? "Защита включена." : "Резервные коды обновлены.");
      setLoadCount(value => value + 1);
    } catch (err) {
      if (err instanceof AccountError && err.code === "setup_expired") choose("setup");
      setError(err instanceof Error ? err.message : "Не удалось выполнить действие.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      await profileStore.securityRequest("/api/auth/sessions/revoke", target === "all" ? { allOthers: true } : { id: target });
      setAccount(previous => previous && {
        ...previous,
        sessions: previous.sessions.filter(session => session.current || (target !== "all" && session.id !== target)),
      });
      setNotice(target === "all" ? "Другие сеансы завершены." : "Сеанс завершён.");
      setTarget("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось завершить сеанс.");
      setLoadCount(value => value + 1);
    } finally {
      setBusy(false);
    }
  }

  const close = () => { if (!busy) onDismiss(); };
  const needsCode = action === "enable" || action === "disable" || action === "recovery" ||
    (action === "password" && account?.twoFactorEnabled);

  return <MusicDialog titleId="account-security-title" onDismiss={close}>
    <div className="soundy-dialog-header">
      <h2 className="soundy-dialog-title" id="account-security-title">Управление аккаунтом</h2>
      <button className="soundy-dialog-close" type="button" onClick={close} disabled={busy} aria-label="Закрыть">×</button>
    </div>
    <div className="soundy-dialog-body account-security" aria-busy={busy || (!account && !error)}>
      {error && <p className="soundy-account-error" role="alert">{error}</p>}
      {notice && <p className="soundy-account-note" role="status">{notice}</p>}
      {!account ? error ? <button className="btn-glass-pill" onClick={() => { setError(""); setLoadCount(value => value + 1); }}>
        Повторить
      </button> : <p role="status">Загружаем настройки…</p> : <>
        <section>
          <h3>Аккаунт</h3>
          <div className="account-security-row">
            <div><strong>Электронная почта</strong><small>{account.email}</small></div>
            <button type="button" className="btn-glass-pill" onClick={() => choose("password")} disabled={busy || Boolean(action)}>
              Сменить пароль
            </button>
          </div>
        </section>
        <section>
          <h3>Безопасность</h3>
          <div className="account-security-row">
            <div>
              <strong>Двухфакторная аутентификация</strong>
              <small>{account.twoFactorEnabled
                ? `Включена. Резервных кодов осталось ${account.recoveryRemaining}.`
                : "Добавь подтверждение через приложение-аутентификатор."}</small>
            </div>
            <button type="button" className="btn-glass-pill" disabled={busy || Boolean(action)}
              onClick={() => choose(account.twoFactorEnabled ? "disable" : "setup")}>
              {account.twoFactorEnabled ? "Отключить" : "Настроить"}
            </button>
          </div>
          {account.twoFactorEnabled && <div className="account-security-row">
            <div><strong>Резервные коды</strong><small>Новый набор заменит все прежние коды.</small></div>
            <button className="btn-glass-pill" type="button" onClick={() => choose("recovery")} disabled={busy || Boolean(action)}>
              Обновить
            </button>
          </div>}
        </section>
        {action && <form className="account-security-form" onSubmit={submit}>
          <h3>{actionLabels[action]}</h3>
          {action === "enable" ? <>
            <p>Добавь «Soundy» в приложение-аутентификатор по ключу и введи код из приложения.</p>
            <div className="account-security-row">
              <code>{secret}</code>
              <button type="button" className="btn-glass-pill" onClick={() => void copy(secret)}>Скопировать ключ</button>
            </div>
            <p>После включения защиты на других устройствах нужно будет войти заново.</p>
          </> : <label>Текущий пароль
            <input className="soundy-input" type="password" autoComplete="current-password" maxLength={200} required
              value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
          </label>}
          {action === "password" && <label>Новый пароль
            <input className="soundy-input" type="password" autoComplete="new-password" minLength={8} maxLength={128}
              required value={newPassword} onChange={event => setNewPassword(event.target.value)} disabled={busy} />
          </label>}
          {needsCode && <label>{action === "enable" ? "Шесть цифр из приложения" : "Код из приложения или резервный код"}
            <input className="soundy-input" autoComplete="one-time-code" autoCapitalize="off" spellCheck={false}
              inputMode={action === "enable" ? "numeric" : "text"} maxLength={action === "enable" ? 6 : 24}
              value={code} onChange={event => setCode(event.target.value)} required disabled={busy} />
          </label>}
          <div className="account-security-actions">
            <button className="btn-glass-pill" type="button" disabled={busy} onClick={() => choose(null)}>Отмена</button>
            <button className="btn-primary-pill" type="submit" disabled={busy}>{busy ? "Подожди…" : actionLabels[action]}</button>
          </div>
        </form>}
        {recoveryCodes.length > 0 && <section className="account-security-form">
          <h3>Сохрани резервные коды</h3>
          <p>Каждый код подходит для одного входа. Здесь они показаны один раз.</p>
          <ul className="account-security-codes">
            {recoveryCodes.map(item => <li key={item}><code>{item}</code></li>)}
          </ul>
          <div className="account-security-actions">
            <button className="btn-glass-pill" type="button" onClick={() => void copy(recoveryCodes.join("\n"))}>Скопировать</button>
            <button className="btn-primary-pill" type="button" onClick={() => setRecoveryCodes([])}>Готово</button>
          </div>
        </section>}
        <section>
          <h3>Устройства</h3>
          <ul className="account-security-sessions">
            {account.sessions.map(session => <li className="account-security-row" key={session.id}>
              <div>
                <strong>{session.device}</strong>
                <small>{session.current ? "Текущий сеанс" : `Последняя активность ${dateFormat.format(session.lastSeen)}`}</small>
                <small>Вход выполнен {dateFormat.format(session.createdAt)}</small>
              </div>
              {!session.current && <button className="btn-glass-pill" type="button" onClick={() => setTarget(session.id)}
                disabled={busy || Boolean(target)}>Завершить</button>}
            </li>)}
          </ul>
          {account.sessions.some(session => !session.current) && !target &&
            <button className="btn-glass-pill account-security-all" type="button" disabled={busy}
              onClick={() => setTarget("all")}>Завершить остальные сеансы</button>}
          {target && <div className="account-security-form">
            <p>{target === "all" ? "Завершить сеансы на всех остальных устройствах?" : "Завершить этот сеанс?"}</p>
            <div className="account-security-actions">
              <button className="btn-glass-pill" type="button" onClick={() => setTarget("")} disabled={busy}>Отмена</button>
              <button className="btn-primary-pill" type="button" onClick={() => void revoke()} disabled={busy}>Завершить</button>
            </div>
          </div>}
        </section>
      </>}
    </div>
  </MusicDialog>;
}
