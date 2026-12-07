import { NativeModule, requireNativeModule } from 'expo';

import type { RawResult, TefStatus } from './types';

export type NativePending = {
  operationId: string;
  function: string;
  financial: boolean;
  startedAt: number;
  result: RawResult | null;
};

declare class ExpoElginTefModule extends NativeModule<Record<never, never>> {
  getStatus(): TefStatus;
  getPending(): NativePending | null;
  clearPending(operationId: string): boolean;
  /** Opens the Elgin app (reports, settings). Works while an operation is pending. */
  openHub(): boolean;
  /** Rejects with ERR_PENDING, ERR_NOT_INSTALLED, ERR_NO_ACTIVITY, ERR_STORAGE or ERR_START. */
  start(
    operationId: string,
    extras: Record<string, string>,
    financial: boolean
  ): Promise<RawResult & { operationId: string }>;
}

export default requireNativeModule<ExpoElginTefModule>('ExpoElginTef');
