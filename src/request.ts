import type { RawResult, TefFunction, TefOutcome, TefResult } from './types';

export type Extras = Record<string, string>;

const FINANCIAL: TefFunction[] = ['debito', 'credito', 'cancelar'];

export function isFinancial(fn: string): boolean {
  return (FINANCIAL as string[]).includes(fn);
}

function assertCents(amountCents: number): void {
  if (!Number.isInteger(amountCents) || amountCents <= 0)
    throw new Error('Valor TEF deve ser um inteiro positivo em centavos.');
}

export function configureExtras(input: {
  name: string;
  version: string;
  pinpadText?: string;
}): Extras {
  return {
    funcao: 'configurar',
    nome: input.name,
    versao: input.version,
    ...(input.pinpadText ? { textoPinpad: input.pinpadText.slice(0, 32) } : {}),
  };
}

export function activateExtras(document: string): Extras {
  const digits = document.replace(/[. /-]/g, '');
  if (!/^(\d{11}|\d{14})$/.test(digits)) throw new Error('Informe um CPF ou CNPJ válido.');
  return { funcao: 'ativar', cnpjCpf: digits };
}

/** Débito/crédito: o Elgin recebe centavos sem separador (validado em HML: "100" = R$ 1,00). */
export function paymentExtras(input: {
  method: 'debito' | 'credito';
  amountCents: number;
  installments?: number;
  /** 1 à vista, 2 parcelado emissor, 3 parcelado estabelecimento. */
  financing?: 1 | 2 | 3;
}): Extras {
  assertCents(input.amountCents);
  const extras: Extras = { funcao: input.method, valor: String(input.amountCents) };
  if (input.method === 'credito') {
    const installments = input.installments ?? 1;
    if (!Number.isInteger(installments) || installments < 1 || installments > 99)
      throw new Error('Número de parcelas inválido.');
    const financing = installments === 1 ? 1 : (input.financing ?? 2);
    extras.parcelas = String(installments);
    extras.financiamento = String(financing);
  }
  return extras;
}

/**
 * Cancelamento: reais com ponto, data dd/mm/aa e NSU com 6 dígitos.
 * Em HML (Cielo) o NSU "1402" retornou -100 e "001402" foi aceito.
 */
export function cancelExtras(input: {
  amountCents: number;
  nsu: string;
  date: Date | string;
}): Extras {
  assertCents(input.amountCents);
  const nsu = input.nsu.trim();
  if (!/^\d{1,32}$/.test(nsu)) throw new Error('NSU inválido.');
  return {
    funcao: 'cancelar',
    valor: (input.amountCents / 100).toFixed(2),
    nsu: nsu.padStart(6, '0'),
    data: typeof input.date === 'string' ? shortDate(input.date) : formatDate(input.date),
  };
}

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${pad(date.getFullYear() % 100)}`;
}

/** Aceita "dd/mm/aa", "dd/mm/aaaa" e o "dd/mm/aaaa hh:mm:ss" que o Elgin devolve na venda. */
function shortDate(text: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})\b/.exec(text.trim());
  if (!match) throw new Error('Data inválida para o cancelamento.');
  return `${match[1]}/${match[2]}/${match[3]!.slice(-2)}`;
}

/** O "valor" do retorno vem em reais (HML: "1.0" = R$ 1,00). Devolve centavos; null se ilegível. */
export function resultCents(value: string | undefined): number | null {
  if (!value) return null;
  const text = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

/**
 * Só "approved" quando a Activity voltou OK, a função retornada é a enviada e o Elgin disse
 * "Sucesso". "declined" exige retorno coerente com "Erro". O resto é "unknown": conferir no relatório.
 */
export function interpret(fn: string, operationId: string, raw: RawResult): TefResult {
  const coherent = raw.resultCode === -1 && raw.returnedFunction === fn && !raw.invalid;
  let outcome: TefOutcome = 'unknown';
  if (coherent && raw.elginMessage === 'Sucesso') outcome = 'approved';
  else if (coherent && raw.elginMessage === 'Erro') outcome = 'declined';
  return {
    operationId,
    function: fn,
    outcome,
    message: raw.mensagem ?? raw.elginMessage ?? null,
    nsu: raw.nsu ?? null,
    nsuNetwork: raw.nsuRede ?? null,
    authorization: raw.autorizacao ?? null,
    amountCents: resultCents(raw.valor),
    date: raw.data ?? null,
    network: raw.rede ?? null,
    brand: raw.bandeira ?? null,
  };
}
