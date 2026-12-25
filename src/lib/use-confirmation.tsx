"use client";
import { useCallback, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";

export interface ConfirmationRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  action: () => void | boolean | Promise<void | boolean>;
}

export function useConfirmation(error?: string) {
  const [request, setRequest] = useState<ConfirmationRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = useCallback((next: ConfirmationRequest) => setRequest(next), []);
  const cancel = useCallback(() => { if (!busy) setRequest(null); }, [busy]);
  const confirm = useCallback(async () => {
    if (!request) return;
    setBusy(true);
    try {
      const result = await request.action();
      if (result !== false) setRequest(null);
    } finally { setBusy(false); }
  }, [request]);
  const dialog = <ConfirmDialog open={Boolean(request)} title={request?.title ?? "Are you sure?"} description={request?.description ?? "This action cannot be undone."} error={error} confirmLabel={request?.confirmLabel} destructive={request?.destructive} busy={busy} onCancel={cancel} onConfirm={() => void confirm()} />;
  return { ask, dialog };
}
