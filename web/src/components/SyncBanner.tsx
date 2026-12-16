import { Cloud, CloudOff, Download, RefreshCw } from "lucide-react";

interface SyncBannerProps {
  online: boolean;
  pendingCount: number;
  syncing: boolean;
  syncError?: string;
  onRetrySync: () => void;
  canInstall: boolean;
  onInstall: () => void;
}

export function SyncBanner({
  online,
  pendingCount,
  syncing,
  syncError,
  onRetrySync,
  canInstall,
  onInstall,
}: SyncBannerProps) {
  return (
    <div className="sync-bar">
      <div className={`sync-pill ${!online ? "offline" : pendingCount > 0 ? "pending" : "online"}`}>
        {online ? <Cloud size={13} /> : <CloudOff size={13} />}
        <span>
          {!online
            ? pendingCount > 0
              ? `Offline · ${pendingCount} queued`
              : "Offline mode"
            : syncing
              ? "Syncing..."
              : pendingCount > 0
                ? `${pendingCount} pending sync`
                : "Synced"}
        </span>
      </div>

      {online && pendingCount > 0 && !syncing && (
        <button type="button" className="link-btn small" onClick={onRetrySync} title={syncError}>
          <RefreshCw size={12} /> Sync now
        </button>
      )}

      {canInstall && (
        <button type="button" className="install-pill" onClick={onInstall}>
          <Download size={13} /> Install
        </button>
      )}
    </div>
  );
}
