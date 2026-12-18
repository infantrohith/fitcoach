import { useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { Activity, ArrowRight, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { sb } from "../lib";
import { Button } from "./ui/Primitives";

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
      <div className="fc-auth-shell">
        <div className="fc-card fc-auth-card fc-stack-md">
          <div className="fc-row-wrap">
            <span className="fc-brand-mark"><Activity size={18} /></span>
            <strong>FitCoach</strong>
          </div>
          <h1>Set new password</h1>
          <p className="fc-muted-sm">Choose a strong password of at least 8 characters.</p>
          <form onSubmit={handlePasswordUpdate} className="fc-stack-md">
            <label className="fc-field">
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
            {err && <p role="alert" className="fc-alert warn">{err}</p>}
            <Button type="submit" fullWidth disabled={busy}>Update password</Button>
          </form>
        </div>
      </div>
    );
  }

  if (session && !isUserVerified(session)) {
    return (
      <div className="fc-auth-shell">
        <div className="fc-card fc-auth-card fc-stack-md">
          <div className="fc-row-wrap">
            <span className="fc-brand-mark"><ShieldCheck size={18} /></span>
            <strong>Email Verification</strong>
          </div>
          <h1>Confirm your email</h1>
          <p className="fc-muted-sm">
            We sent a verification link to <strong>{session.user.email}</strong>. Verify your email before accessing workouts, nutrition, and AI coaching.
          </p>
          {err && <p role="alert" className="fc-alert warn">{err}</p>}
          {info && <p role="status" className="fc-alert ok">{info}</p>}
          <div className="fc-stack-sm">
            <Button type="button" fullWidth disabled={busy} onClick={handleRefreshCheck}>
              <RefreshCw size={16} /> I verified my email
            </Button>
            <Button type="button" variant="secondary" fullWidth disabled={busy} onClick={handleResend}>
              <Mail size={16} /> Resend confirmation email
            </Button>
            <Button type="button" variant="ghost" fullWidth onClick={() => sb.auth.signOut()}>
              Sign out and switch account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fc-auth-shell">
      <div className="fc-card fc-auth-card fc-stack-md">
        <div className="fc-row-wrap">
          <span className="fc-brand-mark"><Activity size={18} /></span>
          <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>FitCoach</strong>
        </div>

        <div className="fc-stack-xs">
          <h1>
            {mode === "signin"
              ? "Train with precision"
              : mode === "signup"
                ? "Create your account"
                : "Reset password"}
          </h1>
          <p className="fc-muted-sm">
            {mode === "signin"
              ? "Adaptive strength programming, Indian budget nutrition, and AI coaching."
              : mode === "signup"
                ? "Start your 12-week personalised block with email-verified sync."
                : "Enter your account email and we will send a recovery link."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="fc-stack-md">
          <label className="fc-field">
            <span>Email</span>
            <div className="fc-input-icon-wrap">
              <Mail size={16} className="fc-input-icon" />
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
            <label className="fc-field">
              <span>Password</span>
              <div className="fc-input-icon-wrap">
                <Lock size={16} className="fc-input-icon" />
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

          {err && <p role="alert" className="fc-alert warn">{err}</p>}
          {info && (
            <p role="status" className="fc-alert ok">
              <CheckCircle2 size={15} /> {info}
            </p>
          )}

          <Button type="submit" size="lg" fullWidth disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
            <ArrowRight size={16} />
          </Button>
        </form>

        <div className="fc-row-between" style={{ paddingTop: 10, borderTop: "1px solid var(--border)" }}>
          {mode === "signin" && (
            <>
              <button type="button" className="fc-link-btn" onClick={() => { setMode("signup"); setErr(""); setInfo(""); }}>
                Create an account
              </button>
              <button type="button" className="fc-link-btn" onClick={() => { setMode("forgot"); setErr(""); setInfo(""); }}>
                Forgot password?
              </button>
            </>
          )}
          {mode !== "signin" && (
            <button type="button" className="fc-link-btn" onClick={() => { setMode("signin"); setErr(""); setInfo(""); }}>
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
