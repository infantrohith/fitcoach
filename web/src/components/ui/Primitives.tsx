import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useCountUp } from "./Motion";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`fc-btn fc-btn-${variant} fc-btn-${size} ${fullWidth ? "fc-btn-full" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  accent = false,
  icon,
  staggerIndex,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  accent?: boolean;
  icon?: ReactNode;
  staggerIndex?: number;
}) {
  return (
    <div
      className={`fc-metric-card fc-stagger ${accent ? "accent" : ""}`}
      style={staggerIndex !== undefined ? ({ "--i": staggerIndex } as React.CSSProperties) : undefined}
    >
      <div className="fc-metric-top">
        <span className="fc-metric-label">{label}</span>
        {icon && <span className="fc-metric-icon">{icon}</span>}
      </div>
      <strong className="fc-metric-value tabular">{value}</strong>
      {sub && <span className="fc-metric-sub">{sub}</span>}
    </div>
  );
}

export function ProgressRing({
  value,
  max,
  size = 76,
  stroke = 7,
  color = "var(--accent)",
  label,
  valueLabel,
  subLabel,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
  valueLabel?: ReactNode;
  subLabel?: string;
}) {
  const targetPct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const animatedPct = useCountUp(mounted ? targetPct * 100 : 0, 520);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - (mounted ? targetPct : 0));
  const gradId = `fc-ring-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div className="fc-ring-wrap">
      <div className="fc-ring-box" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="fc-ring-svg" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={color} stopOpacity="1" />
              <stop offset="100%" stopColor={color} stopOpacity="0.72" />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={`url(#${gradId})`}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="fc-ring-arc"
          />
        </svg>
        <span className="fc-ring-center tabular">{Math.round(animatedPct)}%</span>
      </div>
      {(label || valueLabel || subLabel) && (
        <div className="fc-ring-meta">
          {label && <span className="fc-ring-label">{label}</span>}
          {valueLabel && <strong className="tabular">{valueLabel}</strong>}
          {subLabel && <span className="fc-muted-sm">{subLabel}</span>}
        </div>
      )}
    </div>
  );
}

export function CountdownRing({
  remaining,
  total,
  size = 44,
}: {
  remaining: number;
  total: number;
  size?: number;
}) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0;
  const offset = circ * (1 - pct);

  return (
    <div className="fc-ring-box" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="fc-ring-svg" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#B7F34A"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="fc-ring-arc"
        />
      </svg>
      <span className="fc-ring-center tabular" style={{ fontSize: "0.7rem" }}>
        {remaining}s
      </span>
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  color = "var(--accent)",
  label,
  rightLabel,
}: {
  value: number;
  max: number;
  color?: string;
  label?: string;
  rightLabel?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="fc-bar-block">
      {(label || rightLabel) && (
        <div className="fc-row-between">
          <span className="fc-muted-sm">{label}</span>
          <span className="fc-muted-sm tabular">{rightLabel}</span>
        </div>
      )}
      <div className="fc-bar-track" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemax={Math.round(max)}>
        <div className="fc-bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const t = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, 170);
      return () => window.clearTimeout(t);
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  return (
    <div
      className={`fc-sheet-backdrop ${closing ? "closing" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div className="fc-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="fc-sheet-handle" aria-hidden="true" />
        <div className="fc-sheet-header">
          <h3>{title}</h3>
          <button type="button" className="fc-icon-btn" aria-label={`Close ${title}`} onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="fc-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Skeleton({ height = 64 }: { height?: number }) {
  return <div className="fc-skeleton" style={{ height }} aria-hidden="true" />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="fc-empty-state">
      {icon && <div className="fc-empty-icon">{icon}</div>}
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  );
}

export interface ToastItem {
  id: string;
  tone: "success" | "error";
  message: string;
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fc-toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`fc-toast ${t.tone}`}>
          {t.tone === "success" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{t.message}</span>
          <button type="button" className="fc-toast-close" aria-label="Dismiss" onClick={() => onDismiss(t.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
