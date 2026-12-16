import { useEffect, useState } from "react";
import { AccountError, type AccountModeration, type AssignableAccountRole, type ManagedAccount } from "../services/accountApi";
import { profileStore } from "../services/profileStore";
import { MusicDialog } from "./MusicDialog";

const roles = { user: "Пользователь", moderator: "Модератор", admin: "Администратор" };

function errorMessage(error: unknown) {
  if (error instanceof AccountError && (error.status === 401 || error.status === 403)) {
    return "Сервер отклонил запрос. Войди под аккаунтом владельца.";
  }
  return error instanceof Error ? error.message : "Не удалось выполнить действие.";
}

export function AccountManagement({ onDismiss }: { onDismiss: () => void }) {
  const [accounts, setAccounts] = useState<ManagedAccount[] | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [role, setRole] = useState<AssignableAccountRole>("user");
  const [confirmBan, setConfirmBan] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void profileStore.listManagedAccounts().then(users => {
      if (active) setAccounts(users);
    }).catch(err => {
      if (active) setError(errorMessage(err));
    });
    return () => { active = false; };
  }, [loadAttempt]);

  const selected = accounts?.find(user => user.id === selectedId);
  const ownId = profileStore.getAccountId();
  const editable = Boolean(selected && selected.id !== ownId && selected.role !== "owner");
  const filter = query.trim().replace(/^@/, "").toLocaleLowerCase();
  const matching = accounts?.filter(user => [user.name, user.username, user.email, user.id]
    .some(field => field?.toLocaleLowerCase().includes(filter)));

  function select(user: ManagedAccount) {
    setSelectedId(user.id);
    setRole(user.role === "admin" || user.role === "moderator" ? user.role : "user");
    setConfirmBan(false);
    setReason("");
    setError("");
    setNotice("");
  }

  async function save(changes: AccountModeration) {
    if (!selected || !editable || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await profileStore.moderateAccount(selected.id, changes);
      const banReason = "banned" in changes ? changes.banned ? changes.banReason : "" : selected.banReason;
      setAccounts(previous => previous?.map(user => user.id === updated.id ? { ...user, ...updated, banReason } : user) ?? null);
      setConfirmBan(false);
      setReason("");
      setNotice("role" in changes ? "Роль обновлена" : updated.banned ? "Аккаунт заблокирован" : "Аккаунт разблокирован");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return <MusicDialog titleId="soundy-account-management-title" onDismiss={() => { if (!saving) onDismiss(); }}>
    <div className="soundy-dialog-header">
      <h2 className="soundy-dialog-title" id="soundy-account-management-title">Управление аккаунтами</h2>
      <button type="button" className="soundy-dialog-close" aria-label="Закрыть" onClick={onDismiss} disabled={saving}>×</button>
    </div>
    <div className="soundy-dialog-body soundy-account-manager">
      <input type="search" className="soundy-input" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Имя, ник или почта" aria-label="Поиск аккаунтов" disabled={saving} />
      {error && <p className="soundy-account-error" role="alert">{error}</p>}
      {notice && <p className="soundy-account-note" role="status">{notice}</p>}
      {!accounts && (error ? <button type="button" className="soundy-profile-action" onClick={() => {
        setError("");
        setLoadAttempt(value => value + 1);
      }}>Повторить</button> : <p className="soundy-account-note" role="status">Загружаем аккаунты…</p>)}
      {matching && <ul className="soundy-account-list" aria-label="Аккаунты">
        {matching.map(user => <li key={user.id}>
          <button type="button" disabled={saving} aria-pressed={user.id === selectedId} onClick={() => select(user)}>
            <span className="soundy-account-label">
              <strong>{user.name || user.username || user.id}</strong>
              <small>{user.username ? "@" + user.username : user.email}</small>
            </span>
            <small>{user.banned ? "Заблокирован" : user.role === "owner" ? "Владелец" : roles[user.role ?? "user"]}</small>
          </button>
        </li>)}
        {!matching.length && <li className="soundy-account-note">Аккаунты не найдены</li>}
      </ul>}
      {selected && <section className="soundy-account-details" aria-label="Выбранный аккаунт">
        <strong>{selected.name || selected.id}</strong>
        <span className="soundy-account-note">{selected.email}</span>
        {selected.banned && selected.banReason && <span className="soundy-account-note">{selected.banReason}</span>}
        {editable && <div className="soundy-account-actions">
          <label>Роль
            <select className="soundy-input" value={role} disabled={saving || confirmBan}
              onChange={event => setRole(event.target.value as AssignableAccountRole)}>
              {Object.entries(roles).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <button type="button" className="soundy-profile-action" disabled={saving || confirmBan || role === (selected.role ?? "user")}
            onClick={() => void save({ role })}>Сохранить роль</button>
          {!confirmBan && <button type="button" className="soundy-profile-action" disabled={saving}
            onClick={() => selected.banned ? void save({ banned: false }) : setConfirmBan(true)}>
            {selected.banned ? "Разблокировать" : "Заблокировать"}
          </button>}
        </div>}
        {confirmBan && <form className="soundy-account-confirm" onSubmit={event => {
          event.preventDefault();
          void save({ banned: true, banReason: reason.trim() });
        }}>
          <p>Пользователь потеряет доступ к аккаунту и выйдет на всех устройствах.</p>
          <input className="soundy-input" placeholder="Причина (необязательно)" aria-label="Причина блокировки"
            maxLength={200} value={reason} onChange={event => setReason(event.target.value)} disabled={saving} />
          <div className="soundy-account-actions">
            <button type="button" className="soundy-profile-action" disabled={saving} onClick={() => setConfirmBan(false)}>Отмена</button>
            <button type="submit" className="soundy-profile-action soundy-account-danger" disabled={saving}>
              {saving ? "Блокируем…" : "Подтвердить блокировку"}
            </button>
          </div>
        </form>}
      </section>}
    </div>
  </MusicDialog>;
}
