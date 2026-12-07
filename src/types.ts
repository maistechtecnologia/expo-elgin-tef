export type TefFunction =
  'configurar' | 'ativar' | 'debito' | 'credito' | 'cancelar' | 'relatorio' | 'reimprimir';

/** Fields the native side keeps from the Elgin return (no PAN, track data or receipts). */
export type RawResult = {
  resultCode: number;
  returnedFunction?: string | null;
  elginMessage?: string | null;
  mensagem?: string;
  nsu?: string;
  nsuRede?: string;
  autorizacao?: string;
  valor?: string;
  data?: string;
  rede?: string;
  bandeira?: string;
  invalid?: boolean;
};

/**
 * approved: Elgin returned "Sucesso" for the same function.
 * declined: coherent return with "Erro" (denied, cancelled by the operator, closed).
 * unknown: lost, divergent or unreadable return. Check the Elgin report before charging again.
 */
export type TefOutcome = 'approved' | 'declined' | 'unknown';

export type TefResult = {
  operationId: string;
  function: string;
  outcome: TefOutcome;
  message: string | null;
  nsu: string | null;
  nsuNetwork: string | null;
  authorization: string | null;
  amountCents: number | null;
  /** As returned by Elgin, e.g. "07/12/2026 11:37:26.798". */
  date: string | null;
  network: string | null;
  brand: string | null;
};

export type TefStatus = {
  installed: boolean;
  version: string | null;
  intentAvailable: boolean;
};

export type PendingOperation = {
  operationId: string;
  function: string;
  financial: boolean;
  startedAt: number;
  /** Present when Elgin answered but the app has not cleared the operation yet. */
  result: TefResult | null;
};
