import { Platform } from 'react-native';

import Native from './ExpoElginTefModule';
import {
  activateExtras,
  cancelExtras,
  configureExtras,
  interpret,
  isFinancial,
  paymentExtras,
  type Extras,
} from './request';
import type { PendingOperation, TefResult, TefStatus } from './types';

export * from './types';
export { interpret, paymentExtras, cancelExtras, resultCents } from './request';

const UNAVAILABLE: TefStatus = { installed: false, version: null, intentAvailable: false };

function newId(): string {
  return `tef-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function run(extras: Extras, operationId = newId()): Promise<TefResult> {
  if (Platform.OS !== 'android') throw new Error('TEF Elgin disponível só no Android.');
  const fn = extras.funcao!;
  const raw = await Native.start(operationId, extras, isFinancial(fn));
  return interpret(fn, operationId, raw);
}

export function getStatus(): TefStatus {
  return Platform.OS === 'android' ? Native.getStatus() : UNAVAILABLE;
}

/** Operation saved before the Elgin screen opened and not cleared yet (survives app restarts). */
export function getPending(): PendingOperation | null {
  if (Platform.OS !== 'android') return null;
  const pending = Native.getPending();
  if (!pending) return null;
  return {
    ...pending,
    result: pending.result
      ? interpret(pending.function, pending.operationId, pending.result)
      : null,
  };
}

/** Call after the result was recorded (or checked in the Elgin report). Only clears the same id. */
export function clearPending(operationId: string): boolean {
  return Platform.OS === 'android' ? Native.clearPending(operationId) : false;
}

export const configure = (input: { name: string; version: string; pinpadText?: string }) =>
  run(configureExtras(input));
export const activate = (cnpjCpf: string) => run(activateExtras(cnpjCpf));
export const pay = (input: Parameters<typeof paymentExtras>[0] & { operationId?: string }) =>
  run(paymentExtras(input), input.operationId);
export const cancel = (input: Parameters<typeof cancelExtras>[0] & { operationId?: string }) =>
  run(cancelExtras(input), input.operationId);
export function openHub(): boolean {
  return Platform.OS === 'android' ? Native.openHub() : false;
}

export const report = () => run({ funcao: 'relatorio' });
export const reprint = () => run({ funcao: 'reimprimir' });
