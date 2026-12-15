import React, { useState } from "react";
import { Eye, EyeOff, KeyRound, Pencil, Save } from "lucide-react";
import axios from "axios";

const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`;
const authHeader = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const getErrorMessage = (err, fallback) => err?.response?.data?.message || (err?.request ? "Cannot reach the server" : fallback);

const card = "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-blue-500/20 dark:disabled:bg-slate-800/60";
const primaryBtn = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60";
const ghostBtn = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

const Message = ({ msg }) =>
  msg ? (
    <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"}`}>
      {msg.text}
    </p>
  ) : null;

/**
 * Editable profile details.
 *   fields       [{ name, label, required?, placeholder?, list? }]  list = comma separated -> array
 *   initial      the current user object
 *   endpoint     e.g. "client/profile"  (PUT)
 *   responseKey  key of the updated user in the response, e.g. "client"
 *   onSaved      called with the updated user
 */
export function EditProfileCard({ fields, initial, endpoint, responseKey, onSaved }) {
  const toForm = (u) => Object.fromEntries(fields.map((f) => [f.name, f.list ? (u?.[f.name] || []).join(", ") : u?.[f.name] || ""]));
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => toForm(initial));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const current = toForm(initial);
  const start = () => { setForm(toForm(initial)); setMsg(null); setEditing(true); };
  const cancel = () => { setForm(toForm(initial)); setEditing(false); };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const body = Object.fromEntries(
        fields.map((f) => [f.name, f.list ? form[f.name].split(",").map((s) => s.trim()).filter(Boolean) : form[f.name]]),
      );
      const { data } = await axios.put(`${API}/${endpoint}`, body, authHeader());
      const updated = data[responseKey];
      onSaved?.(updated);
      setForm(toForm(updated));
      setEditing(false);
      setMsg({ ok: true, text: "Profile updated" });
    } catch (err) {
      setMsg({ ok: false, text: getErrorMessage(err, "Could not update profile") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">Profile details</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Your email is your login and cannot be changed here.</p>
        </div>
        {!editing && (
          <button onClick={start} className={ghostBtn}><Pencil size={15} /> Edit profile</button>
        )}
      </div>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">Email</label>
            <input className={inputCls} value={initial?.email || ""} disabled />
          </div>
          {fields.map((f) => (
            <div key={f.name}>
              <label className="mb-1 block text-sm font-semibold">
                {f.label} {!f.required && <span className="font-normal text-slate-400">(optional)</span>}
              </label>
              <input
                className={inputCls}
                required={f.required}
                disabled={!editing}
                placeholder={f.placeholder}
                value={editing ? form[f.name] : current[f.name]}
                onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <Message msg={msg} />
        {editing && (
          <div className="flex justify-end gap-2">
            <button type="button" onClick={cancel} className={ghostBtn}>Cancel</button>
            <button type="submit" disabled={saving} className={primaryBtn}><Save size={15} /> {saving ? "Saving…" : "Save changes"}</button>
          </div>
        )}
      </form>
    </section>
  );
}

/** Change password form. endpoint e.g. "client/change-password" (PUT) */
export function ChangePasswordCard({ endpoint }) {
  const empty = { currentPassword: "", newPassword: "", confirm: "" };
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (form.newPassword.length < 8) return setMsg({ ok: false, text: "New password must be at least 8 characters" });
    if (form.newPassword !== form.confirm) return setMsg({ ok: false, text: "New passwords do not match" });
    setSaving(true);
    try {
      const { data } = await axios.put(
        `${API}/${endpoint}`,
        { currentPassword: form.currentPassword, newPassword: form.newPassword },
        authHeader(),
      );
      setForm(empty);
      setMsg({ ok: true, text: data.message || "Password changed successfully" });
    } catch (err) {
      setMsg({ ok: false, text: getErrorMessage(err, "Could not change password") });
    } finally {
      setSaving(false);
    }
  };

  const type = show ? "text" : "password";
  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold"><KeyRound size={17} /> Change password</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">At least 8 characters. You stay logged in on this device.</p>
        </div>
        <button type="button" onClick={() => setShow(!show)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={show ? "Hide passwords" : "Show passwords"}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-semibold">Current password</label>
          <input type={type} required autoComplete="current-password" className={inputCls} value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">New password</label>
            <input type={type} required minLength={8} autoComplete="new-password" className={inputCls} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Confirm new password</label>
            <input type={type} required autoComplete="new-password" className={inputCls} value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          </div>
        </div>
        <Message msg={msg} />
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Updating…" : "Update password"}</button>
        </div>
      </form>
    </section>
  );
}