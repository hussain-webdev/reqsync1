import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { LogoMark, LogoFull } from "../components/Logo.jsx";
import {
  Mail, Lock, UserRound, Building2, Eye, EyeOff, ArrowRight, Loader2,
  ShieldCheck, ClipboardCheck, GitPullRequest, BarChart3, AlertCircle, Phone, Wrench, KeyRound,
} from "lucide-react";
import axios from "axios";

// Backend address comes from the .env file (VITE_BACKEND_URL=http://localhost:4000)
const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`;

// Backend route prefix, the name of the user object in the response, and the dashboard for each role
const AUTH_PATH = { client: "client", manager: "pm", developer: "developer" };
const USER_KEY = { client: "client", manager: "manager", developer: "developer" };
const DASHBOARD_PATH = { client: "/client/dashboard", manager: "/manager/dashboard", developer: "/developer/dashboard" };

const getErrorMessage = (err, fallback) => {
  if (!err?.response) return "Cannot reach the server. Is the backend running?";
  return err.response.data?.message || fallback;
};

const ROLES = [
  { key: "client", label: "Client" },
  { key: "manager", label: "Project Manager" },
  { key: "developer", label: "Developer" },
];

const REGISTER_TEXT = {
  client: "Register as a client to submit and track your requirements.",
  manager: "Register as a project manager. You need the invite code from your administrator.",
  developer: "Register as a developer. Your project manager will add you to their team.",
};

const features = [
  { icon: ClipboardCheck, title: "One place for every requirement", text: "Submit, review and track each request with a clear status." },
  { icon: GitPullRequest, title: "Structured change requests", text: "Every change is approved or rejected with a reason on record." },
  { icon: BarChart3, title: "Live project progress", text: "See milestones, tasks and completion at a glance." },
];

const inputWrap = "relative";
const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100";
const iconCls = "absolute left-3 top-1/2 -translate-y-1/2 text-slate-400";

const emptyForm = { name: "", company: "", phone: "", skills: "", inviteCode: "", email: "", password: "", confirm: "" };

const Field = ({ label, icon: Icon, children }) => (
  <div>
    <label className="mb-1 block text-sm font-semibold">{label}</label>
    <div className={inputWrap}>
      <Icon size={16} className={iconCls} />
      {children}
    </div>
  </div>
);

export default function Login({ mode = "login" }) {
  const navigate = useNavigate();
  const isRegister = mode === "register";

  const [role, setRole] = useState("client");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(emptyForm);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const switchMode = () => {
    setError("");
    setSuccess("");
    setForm(emptyForm);
    navigate(isRegister ? "/login" : "/register");
  };

  const buildRegisterPayload = () => {
    const base = { name: form.name.trim(), email: form.email.trim(), password: form.password };
    if (role === "client") return { ...base, company: form.company.trim() };
    if (role === "developer") {
      return {
        ...base,
        phoneNumber: form.phone.trim(),
        skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
      };
    }
    return { ...base, phNumber: form.phone.trim(), inviteCode: form.inviteCode.trim() };
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError("Please enter a valid email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (isRegister) {
      if (!form.name.trim()) return setError("Please enter your full name.");
      if (form.password !== form.confirm) return setError("Passwords do not match.");
      if (role !== "client" && !form.phone.trim()) return setError("Please enter your phone number.");
      if (role === "developer" && !form.skills.trim()) return setError("Please enter at least one skill.");
      if (role === "manager" && !form.inviteCode.trim()) return setError("Please enter the invite code.");
    }

    setLoading(true);
    try {
      const url = `${API}/${AUTH_PATH[role]}/${isRegister ? "register" : "login"}`;
      const body = isRegister ? buildRegisterPayload() : { email: form.email.trim(), password: form.password };
      const { data } = await axios.post(url, body);

      // Save the login so the dashboards can use it
      localStorage.setItem("token", data.token);
      localStorage.setItem("role", role);
      localStorage.setItem("user", JSON.stringify(data[USER_KEY[role]] || data.user));
      if (isRegister) setSuccess("Account created. Taking you to your dashboard…");
      setTimeout(() => navigate(DASHBOARD_PATH[role], { replace: true }), isRegister ? 700 : 0);
    } catch (err) {
      setError(getErrorMessage(err, isRegister ? "Could not create your account." : "Could not sign in."));
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      {/* ---------- LEFT: brand panel ---------- */}
      <aside className="relative hidden w-1/2 flex-col justify-between bg-[#0f1f3d] p-12 text-white lg:flex">
        <div className="relative">
          <LogoFull height={72} />
        </div>

        <div className="relative">
          <h1 className="text-3xl font-bold leading-tight xl:text-4xl">
            Requirements, approvals and changes.<br />
            <span className="text-blue-300">All in one place.</span>
          </h1>
          <ul className="mt-10 space-y-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <li key={f.title} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10"><Icon size={20} className="text-blue-300" /></div>
                  <div>
                    <p className="font-semibold">{f.title}</p>
                    <p className="text-sm text-slate-300">{f.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">SE-01 · Institute of Space Technology, Islamabad</p>
      </aside>

      {/* ---------- RIGHT: form ---------- */}
      <main className="flex flex-1 items-center justify-center p-5 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark size={40} />
            <p className="text-xl font-bold">ReqSync</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-2xl font-bold">{isRegister ? "Create your account" : "Welcome back"}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {isRegister ? REGISTER_TEXT[role] : "Sign in to continue to your ReqSync dashboard."}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {ROLES.map((r) => (
                <button
                  key={r.key} type="button" onClick={() => { setRole(r.key); setError(""); }}
                  className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${role === r.key ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              {isRegister && (
                <Field label="Full name" icon={UserRound}>
                  <input required className={inputCls} placeholder="Your full name" value={form.name} onChange={set("name")} />
                </Field>
              )}
              {isRegister && role === "client" && (
                <Field label="Company" icon={Building2}>
                  <input className={inputCls} placeholder="Company name" value={form.company} onChange={set("company")} />
                </Field>
              )}
              {isRegister && role !== "client" && (
                <Field label="Phone number" icon={Phone}>
                  <input required className={inputCls} placeholder="03001234567" value={form.phone} onChange={set("phone")} />
                </Field>
              )}
              {isRegister && role === "developer" && (
                <Field label="Skills" icon={Wrench}>
                  <input required className={inputCls} placeholder="React, Node.js, MongoDB" value={form.skills} onChange={set("skills")} />
                </Field>
              )}
              {isRegister && role === "manager" && (
                <Field label="Invite code" icon={KeyRound}>
                  <input required className={inputCls} placeholder="Code from your administrator" value={form.inviteCode} onChange={set("inviteCode")} />
                </Field>
              )}

              <Field label="Email" icon={Mail}>
                <input required type="email" autoComplete="email" className={inputCls} placeholder="you@example.com" value={form.email} onChange={set("email")} />
              </Field>

              <div>
                <label className="mb-1 block text-sm font-semibold">Password</label>
                <div className={inputWrap}>
                  <Lock size={16} className={iconCls} />
                  <input
                    required type={showPw ? "text" : "password"} className={`${inputCls} pr-10`}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    placeholder="At least 8 characters" value={form.password} onChange={set("password")}
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Show or hide password">
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {isRegister && (
                <Field label="Confirm password" icon={ShieldCheck}>
                  <input required type={showPw ? "text" : "password"} autoComplete="new-password" className={inputCls} placeholder="Re-enter password" value={form.confirm} onChange={set("confirm")} />
                </Field>
              )}

              <AnimatePresence>
                {error && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                    <AlertCircle size={16} className="shrink-0" /> {error}
                  </motion.p>
                )}
                {success && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
                    {success}
                  </motion.p>
                )}
              </AnimatePresence>

              <button
                type="submit" disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-70"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <>{isRegister ? "Create account" : "Sign in"} <ArrowRight size={18} /></>}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              {isRegister ? "Already have an account?" : "New here?"}{" "}
              <button onClick={switchMode} className="font-bold text-blue-600 hover:underline">
                {isRegister ? "Sign in" : "Create an account"}
              </button>
            </p>
          </div>
        </motion.div>
      </main>
    </div>
  );
}