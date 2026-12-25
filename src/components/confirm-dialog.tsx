"use client";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";

export function ConfirmDialog({
  open,
  title,
  description,
  error,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  error?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return <Dialog open={open} onClose={busy ? undefined : onCancel} fullWidth maxWidth="xs" aria-labelledby="confirm-title" aria-describedby="confirm-description">
    <DialogTitle id="confirm-title">{title}</DialogTitle>
    <DialogContent>{error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}<Typography id="confirm-description" color="text.secondary">{description}</Typography></DialogContent>
    <DialogActions sx={{ p: 2.5, pt: 1.5 }}><Button onClick={onCancel} disabled={busy} color="inherit">{cancelLabel}</Button><Button onClick={onConfirm} disabled={busy} color={destructive ? "error" : "primary"} variant="contained">{busy ? "Working…" : confirmLabel}</Button></DialogActions>
  </Dialog>;
}
