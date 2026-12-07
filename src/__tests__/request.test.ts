import { activateExtras, cancelExtras, interpret, paymentExtras, resultCents } from '../request';

describe('paymentExtras', () => {
  it('sends debit in cents', () => {
    expect(paymentExtras({ method: 'debito', amountCents: 100 })).toEqual({
      funcao: 'debito',
      valor: '100',
    });
  });
  it('sends credit à vista with parcelas/financiamento 1', () => {
    expect(paymentExtras({ method: 'credito', amountCents: 2590 })).toEqual({
      funcao: 'credito',
      valor: '2590',
      parcelas: '1',
      financiamento: '1',
    });
  });
  it('defaults installments to issuer financing', () => {
    expect(
      paymentExtras({ method: 'credito', amountCents: 9000, installments: 3 }).financiamento
    ).toBe('2');
  });
  it('rejects non-integer or non-positive amounts', () => {
    expect(() => paymentExtras({ method: 'debito', amountCents: 1.5 })).toThrow();
    expect(() => paymentExtras({ method: 'debito', amountCents: 0 })).toThrow();
  });
});

describe('cancelExtras', () => {
  it('uses reais with dot, padded NSU and dd/mm/aa', () => {
    expect(
      cancelExtras({ amountCents: 100, nsu: '1402', date: '07/12/2026 11:37:26.798' })
    ).toEqual({
      funcao: 'cancelar',
      valor: '1.00',
      nsu: '001402',
      data: '07/12/26',
    });
  });
  it('formats a Date', () => {
    expect(
      cancelExtras({ amountCents: 1150, nsu: '123456', date: new Date(2026, 0, 5) }).data
    ).toBe('05/01/26');
  });
  it('rejects bad NSU', () => {
    expect(() => cancelExtras({ amountCents: 100, nsu: '14a', date: '07/12/26' })).toThrow();
  });
});

describe('activateExtras', () => {
  it('strips CNPJ punctuation', () => {
    expect(activateExtras('52.556.578/0008-07')).toEqual({
      funcao: 'ativar',
      cnpjCpf: '52556578000807',
    });
  });
});

describe('interpret', () => {
  const approved = {
    resultCode: -1,
    returnedFunction: 'credito',
    elginMessage: 'Sucesso',
    mensagem: 'APROVADA 123456',
    nsu: '1402',
    autorizacao: '170259',
    valor: '1.0',
    data: '07/12/2026 11:37:26.798',
    rede: 'Cielo',
  };
  it('approves only a coherent Sucesso', () => {
    const r = interpret('credito', 'op1', approved);
    expect(r.outcome).toBe('approved');
    expect(r.amountCents).toBe(100);
    expect(r.nsu).toBe('1402');
  });
  it('declines on Erro (cancelled by operator)', () => {
    expect(
      interpret('debito', 'op', {
        resultCode: -1,
        returnedFunction: 'debito',
        elginMessage: 'Erro',
        mensagem: 'TRANSAÇÃO CANCELADA PELO OPERADOR [-8]',
      }).outcome
    ).toBe('declined');
  });
  it('is unknown when the function diverges or the activity was cancelled', () => {
    expect(interpret('debito', 'op', approved).outcome).toBe('unknown');
    expect(interpret('credito', 'op', { ...approved, resultCode: 0 }).outcome).toBe('unknown');
    expect(interpret('credito', 'op', { resultCode: -1 }).outcome).toBe('unknown');
  });
});

describe('resultCents', () => {
  it('reads reais', () => {
    expect(resultCents('1.0')).toBe(100);
    expect(resultCents('25,90')).toBe(2590);
    expect(resultCents('abc')).toBeNull();
  });
});
