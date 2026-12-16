import { useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { Activity, ArrowRight, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { sb } from "../lib";

interface AuthGateProps {
  session: AuthSession | null;
  onVerifiedSession: (session: AuthSession) => void;
}

export function isUserVerified(session: AuthSession | null): boolean {
  if (!session?.user) return false;
  return Boolean(session.user.email_confirmed_at || (session.user as any).confirmed_at);
}

export function AuthGate({ session, onVerifiedSession }: AuthGateProps) {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const urlError = params.get("error_description") || hashParams.get("error_description");
    if (urlError) {
      setErr(decodeURIComponent(urlError));
    }

    const code = params.get("code");
    if (code) {
      setBusy(true);
      sb.auth
        .exchangeCodeForSession(code)
        .then(({ data, error }) => {
          if (error) setErr(error.message);
          else if (data.session && isUserVerified(data.session)) {
            onVerifiedSession(data.session);
          }
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .finally(() => setBusy(false));
    }

    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      } else if (s && isUserVerified(s)) {
        onVerifiedSession(s);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [onVerifiedSession]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setInfo("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (error) setErr(error.message);
        else setInfo("Password reset link sent. Check your inbox.");
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) setErr(error.message);
        else if (data.session && isUserVerified(data.session)) {
          onVerifiedSession(data.session);
        } else {
          setInfo("Account created. Open the confirmation link sent to your email before signing in.");
        }
      } else {
        const { data, error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) setErr(error.message);
        else if (data.session && isUserVerified(data.session)) {
          onVerifiedSession(data.session);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    const targetEmail = session?.user?.email || email.trim();
    if (!targetEmail) {
      setErr("Enter your email address first.");
      return;
    }
    setBusy(true);
    setErr("");
    setInfo("");
    try {
      const { error } = await sb.auth.resend({
        type: "signup",
        email: targetEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setErr(error.message);
      else setInfo(`Confirmation email resent to ${targetEmail}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshCheck() {
    setBusy(true);
    setErr("");
    try {
      const { data, error } = await sb.auth.refreshSession();
      if (error) setErr(error.message);
      else if (data.session && isUserVerified(data.session)) {
        onVerifiedSession(data.session);
      } else {
        setErr("Email is still unverified. Click the link in your email inbox first.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErr("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) setErr(error.message);
      else {
        setRecoveryMode(false);
        setInfo("Password updated. You can now use FitCoach.");
        const { data } = await sb.auth.getSession();
        if (data.session && isUserVerified(data.session)) onVerifiedSession(data.session);
      }
    } finally {
      setBusy(false);
    }
  }

  if (recoveryMode) {
    return (
      <div className="auth-shell">
        <div className="auth-panel glass-panel">
          <div className="brand-lockup">
            <span className="brand-mark"><Activity size={20} /></span>
            <span>FitCoach</span>
          </div>
          <h1>Set new password</h1>
          <p className="muted">Choose a strong password of at least 8 characters.</p>
          <form onSubmit={handlePasswordUpdate} className="stack-md">
            <label className="field">
              <span>New password</span>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </label>
            {err && <p role="alert" className="alert-warn">{err}</p>}
            <button className="btn-primary" disabled={busy}>Update password</button>
          </form>
        </div>
      </div>
    );
  }

  // Authenticated but email is NOT confirmed -> strict gate!
  if (session && !isUserVerified(session)) {
    return (
      <div className="auth-shell">
        <div className="auth-panel glass-panel">
          <div className="brand-lockup">
            <span className="brand-mark"><ShieldCheck size={20} /></span>
            <span>Email Verification</span>
          </div>
          <h1>Confirm your email</h1>
          <p className="muted">
            We sent a verification link to <strong>{session.user.email}</strong>. Verify your email before accessing workouts, nutrition, and AI coaching.
          </p>
          {err && <p role="alert" className="alert-warn">{err}</p>}
          {info && <p role="status" className="alert-ok">{info}</p>}
          <div className="stack-sm">
            <button type="button" className="btn-primary" disabled={busy} onClick={handleRefreshCheck}>
              <RefreshCw size={16} /> I verified my email
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={handleResend}>
              <Mail size={16} /> Resend confirmation email
            </button>
            <button type="button" className="btn-ghost" onClick={() => sb.auth.signOut()}>
              Sign out and switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <div className="auth-panel glass-panel">
        <div className="brand-lockup">
          <span className="brand-mark"><Activity size={20} /></span>
          <span>FitCoach</span>
        </div>
        <h1>
          {mode === "signin"
            ? "Train with precision"
            : mode === "signup"
              ? "Create your account"
              : "Reset password"}
        </h1>
        <p className="muted">
          {mode === "signin"
            ? "Adaptive strength programming, Indian budget nutrition, and AI coaching synced across devices."
            : mode === "signup"
              ? "Start your 12-week personalised block. Email verification keeps your training log protected."
              : "Enter your account email and we will send a secure recovery link."}
        </p>

        <form onSubmit={handleSubmit} className="stack-md">
          <label className="field">
            <span>Email</span>
            <div className="input-icon-wrap">
              <Mail size={16} className="input-icon" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </label>

          {mode !== "forgot" && (
            <label className="field">
              <span>Password</span>
              <div className="input-icon-wrap">
                <Lock size={16} className="input-icon" />
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>
            </label>
          )}

          {err && <p role="alert" className="alert-warn">{err}</p>}
          {info && (
            <p role="status" className="alert-ok">
              <CheckCircle2 size={15} /> {info}
            </p>
          )}

          <button className="btn-primary" disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="auth-footer">
          {mode === "signin" && (
            <>
              <button type="button" className="link-btn" onClick={() => { setMode("signup"); setErr(""); setInfo(""); }}>
                Create an account
              </button>
              <button type="button" className="link-btn" onClick={() => { setMode("forgot"); setErr(""); setInfo(""); }}>
                Forgot password?
              </button>
            </>
          )}
          {mode !== "signin" && (
            <button type="button" className="link-btn" onClick={() => { setMode("signin"); setErr(""); setInfo(""); }}>
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
