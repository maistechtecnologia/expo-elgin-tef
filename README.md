# expo-elgin-tef

[![npm version](https://img.shields.io/npm/v/@maistechtecnologia/expo-elgin-tef)](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
[![npm downloads](https://img.shields.io/npm/dm/@maistechtecnologia/expo-elgin-tef)](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
[![CI](https://github.com/maistechtecnologia/expo-elgin-tef/actions/workflows/ci.yml/badge.svg)](https://github.com/maistechtecnologia/expo-elgin-tef/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Card payments (TEF) for Expo and React Native on Android, through the
**Elgin TEF Hub** (Intent Digital Hub) and a pinpad connected to the device.

- Debit, credit (single payment or installments), cancel, report, and reprint.
- Configure and activate the terminal from your app.
- One operation at a time, saved before the Elgin screen opens and never resent,
  so a closed app or a lost return does not charge the customer twice.
- Only safe result fields reach JavaScript: no card number, track data, or receipts.

The library bundles no payment SDK or Elgin binary. Your app opens the Elgin TEF Hub
installed on the device and reads its result.

> Português: veja [README.pt-BR.md](./README.pt-BR.md).

> Not affiliated with or endorsed by Elgin or Gertec. "Elgin" and "Gertec" are
> trademarks of their owners and are used here only to describe compatibility.

## Project status

Open source under the MIT license. Contributions and terminal compatibility reports
are welcome; see [Contributing](./CONTRIBUTING.md).

Version **0.1.0** is published on [npm](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
under the `@maistechtecnologia` organization.

Development baseline: Expo SDK 58 / React Native 0.88. Other versions have not yet
been verified. Hardware compatibility is limited to the reports listed below.

## Install

```sh
npx expo install @maistechtecnologia/expo-elgin-tef
```

This package has native code, so it does not run in Expo Go. Use a
[development build](https://docs.expo.dev/develop/development-builds/introduction/) or `npx expo prebuild`.

On the device, install the official Elgin TEF Hub
([HML and PROD installers](https://github.com/ElginDeveloperCommunity/ElginTEFHUB/tree/master/ELGIN%20TEF%20HUB/Instaladores%20Android)),
activate the terminal with your TEF credentials, and connect the pinpad.

## Quick start

```ts
import * as Tef from '@maistechtecnologia/expo-elgin-tef';

if (!Tef.getStatus().intentAvailable) throw new Error('Elgin TEF Hub not installed');

const operationId = crypto.randomUUID(); // also your idempotency key on the server
const result = await Tef.pay({ method: 'credito', amountCents: 2590, operationId });

switch (result.outcome) {
  case 'approved':
    await api.recordCardPayment(orderId, { operationId, nsu: result.nsu, auth: result.authorization });
    Tef.clearPending(operationId);
    break;
  case 'declined':
    Tef.clearPending(operationId); // nothing was charged
    break;
  case 'unknown':
    // Check the Elgin report (Tef.openHub()) before charging again.
    break;
}
```

When your app starts, finish what was left open:

```ts
const pending = Tef.getPending();
if (pending?.result?.outcome === 'approved') {
  // Elgin approved, but the app closed before recording it. Record it with
  // pending.operationId (same idempotency key), then clearPending.
}
```

## API

| Function | Description |
| --- | --- |
| `getStatus()` | `{ installed, version, intentAvailable }` for the Elgin TEF Hub. |
| `pay({ method, amountCents, installments?, financing?, operationId? })` | `method`: `'debito'` or `'credito'`. `financing`: 1 single payment, 2 issuer installments, 3 merchant installments. |
| `cancel({ amountCents, nsu, date, operationId? })` | Cancels a payment. `date` accepts a `Date`, `dd/mm/aa`, or the date returned by Elgin. |
| `configure({ name, version, pinpadText? })` | Sets your app name, version, and pinpad text in Elgin. |
| `activate(cnpjCpf)` | Activates the terminal with the registered CNPJ or CPF. |
| `report()` / `reprint()` | Opens the Elgin report or reprints the last receipt. |
| `getPending()` | The operation not yet cleared, with its result if Elgin answered. |
| `clearPending(operationId)` | Releases the pending operation. Does not cancel or confirm anything at the acquirer. |
| `openHub()` | Opens the Elgin app. Works while an operation is pending. |

Every operation resolves to a `TefResult`:
`{ operationId, function, outcome, message, nsu, nsuNetwork, authorization, amountCents, date, network, brand }`.

Native errors: `ERR_PENDING`, `ERR_NOT_INSTALLED`, `ERR_NO_ACTIVITY`, `ERR_STORAGE` (nothing
was sent) and `ERR_START` (check the Elgin report: the screen may have opened).

## How it works

The library calls the Intent `com.elgin.e1.digitalhub.TEF`, locked to the package
`com.elgin.tefhub`, with `startActivityForResult`, and parses the result on Android.

| Function | Parameters sent |
| --- | --- |
| `debito` | `valor` in cents (`"100"` = R$ 1.00) |
| `credito` | `valor` in cents, `parcelas`, `financiamento` |
| `cancelar` | `valor` in reais with a dot (`"1.00"`), `nsu` padded to 6 digits, `data` as `dd/mm/aa` |
| `ativar` | `cnpjCpf` |
| `configurar` | `nome`, `versao`, `textoPinpad` |

`outcome` is `approved` only when the activity returned OK, the returned function
matches the one sent, and Elgin answered `Sucesso`. `declined` requires a coherent
`Erro`. Anything else is `unknown`.

## Limitations

- Android only. The Elgin TEF Hub must be installed and activated on the device.
- `approved` is what Elgin reports to the app. Reconcile with your acquirer reports.
- Whether a transaction requires a confirmation from the app after approval is not
  yet confirmed with Elgin. The tested flow completed without one.
- Pix and other Elgin functions are not exposed yet.

## Tested devices

| Device | Android | Elgin TEF Hub | Pinpad | Acquirer | Checked |
| --- | --- | --- | --- | --- | --- |
| Lenovo TB-J616F | 12 | 02.07.00 HML | Gertec PPC 930 (USB) | Cielo (HML) | configure, activate, credit, cancel |

## Development

```sh
npm ci
npm run lint && npm run typecheck && npm test && npm run build
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [RELEASING.md](./RELEASING.md).

## License

[MIT](./LICENSE) © MaisTech Tecnologia
