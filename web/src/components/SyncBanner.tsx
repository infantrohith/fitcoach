import { Cloud, CloudOff, Download, RefreshCw } from "lucide-react";
import { Button } from "./ui/Primitives";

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
    <div className="fc-sync-bar">
      <div className={`fc-sync-pill ${!online ? "offline" : pendingCount > 0 ? "pending" : "online"}`}>
        {online ? <Cloud size={13} /> : <CloudOff size={13} />}
        <span>
          {!online
            ? pendingCount > 0
              ? `Offline · ${pendingCount} queued`
              : "Offline mode"
            : syncing
              ? "Syncing..."
              : pendingCount > 0
                ? `${pendingCount} pending`
                : "Synced"}
        </span>
      </div>

      {online && pendingCount > 0 && !syncing && (
        <button type="button" className="fc-link-btn" onClick={onRetrySync} title={syncError}>
          <RefreshCw size={12} /> Sync
        </button>
      )}

      {canInstall && (
        <Button type="button" variant="secondary" size="sm" onClick={onInstall}>
          <Download size={13} /> Install
        </Button>
      )}
    </div>
  );
}
