export function sendWindowExpired(timestamp: string, now = Date.now()) {
  return now - Date.parse(timestamp) >= 86_400_000;
}

export function mailboxUsage(row: {
  storage_used_bytes: number; storage_quota_bytes: number;
  daily_send_count: number; daily_send_limit: number; last_send_reset_at: string;
}) {
  return {
    storageUsedBytes: row.storage_used_bytes,
    storageQuotaBytes: row.storage_quota_bytes,
    dailySendCount: sendWindowExpired(row.last_send_reset_at) ? 0 : row.daily_send_count,
    dailySendLimit: row.daily_send_limit,
  };
}

export function formatStorage(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unavailable";
  if (bytes < 1024) return bytes + " B";
  const unit = bytes < 1048576 ? 1024 : 1048576;
  return Number((bytes / unit).toFixed(1)) + (unit === 1024 ? " KB" : " MB");
}
