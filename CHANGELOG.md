# Changelog

## 0.1.0 - 2026-12-07

- First version: debit, credit (single payment or installments), cancel, report,
  reprint, configure, and activate through the Elgin TEF Hub Intent.
- `outcome` is `approved` only for a coherent `Sucesso` return; `declined` for a
  coherent `Erro`; anything else is `unknown`.
- One operation at a time. The pending marker is saved before the Elgin screen opens,
  survives app restarts, and is never resent. `getPending()` exposes it with the
  result, if Elgin answered; `clearPending()` releases it.
- `openHub()` opens the Elgin app (reports, settings) while an operation is pending.
- Only safe result fields are returned: no card number, track data, or receipts.
- Cancel pads the NSU to 6 digits; the homologation acquirer rejected unpadded NSUs.
