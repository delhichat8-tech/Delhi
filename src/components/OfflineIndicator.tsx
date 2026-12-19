import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center gap-2.5 rounded-xl bg-amber-900 px-4 py-2.5 text-xs font-medium text-amber-50 shadow-lg border border-amber-700"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-200" />
      <span>Offline Mode — Showing cached Delhi Chaat menu. Reconnect to place orders.</span>
    </div>
  );
};
