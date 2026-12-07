# expo-elgin-tef

[![npm version](https://img.shields.io/npm/v/@maistechtecnologia/expo-elgin-tef)](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
[![npm downloads](https://img.shields.io/npm/dm/@maistechtecnologia/expo-elgin-tef)](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
[![CI](https://github.com/maistechtecnologia/expo-elgin-tef/actions/workflows/ci.yml/badge.svg)](https://github.com/maistechtecnologia/expo-elgin-tef/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Pagamento com cartão (TEF) para Expo e React Native no Android, pelo
**Elgin TEF Hub** (Intent Digital Hub) com pinpad ligado ao aparelho.

- Débito, crédito (à vista ou parcelado), cancelamento, relatório e reimpressão.
- Configuração e ativação do terminal pelo seu app.
- Uma operação por vez, gravada antes de abrir o Elgin e nunca reenviada: se o app
  fechar ou o retorno se perder, o cliente não é cobrado duas vezes.
- Só chegam ao JavaScript campos seguros do retorno: nada de número do cartão,
  trilha ou comprovante.

A biblioteca não embute SDK de pagamento nem binário da Elgin. O app abre o Elgin TEF
Hub instalado no aparelho e lê o resultado.

> English: see [README.md](./README.md).

> Sem vínculo com a Elgin ou a Gertec. "Elgin" e "Gertec" são marcas de seus donos,
> citadas aqui só para indicar compatibilidade.

## Estado do projeto

Código aberto sob licença MIT. Contribuições e relatos de compatibilidade de
terminais são bem-vindos; veja [Contributing](./CONTRIBUTING.md).

A versão **0.1.0** está no [npm](https://www.npmjs.com/package/@maistechtecnologia/expo-elgin-tef)
na organização `@maistechtecnologia`.

Base de desenvolvimento: Expo SDK 58 / React Native 0.88. Outras versões ainda não
foram conferidas. A compatibilidade de hardware se limita aos relatos abaixo.

## Instalação

```sh
npx expo install @maistechtecnologia/expo-elgin-tef
```

O pacote tem código nativo e não roda no Expo Go. Use um
[development build](https://docs.expo.dev/develop/development-builds/introduction/) ou `npx expo prebuild`.

No aparelho, instale o Elgin TEF Hub oficial
([instaladores HML e PROD](https://github.com/ElginDeveloperCommunity/ElginTEFHUB/tree/master/ELGIN%20TEF%20HUB/Instaladores%20Android)),
ative o terminal com o seu credenciamento TEF e conecte o pinpad.

## Exemplo

```ts
import * as Tef from '@maistechtecnologia/expo-elgin-tef';

if (!Tef.getStatus().intentAvailable) throw new Error('Elgin TEF Hub não instalado');

const operationId = crypto.randomUUID(); // também a chave de idempotência no servidor
const result = await Tef.pay({ method: 'credito', amountCents: 2590, operationId });

switch (result.outcome) {
  case 'approved':
    await api.registrarCartao(pedidoId, { operationId, nsu: result.nsu, aut: result.authorization });
    Tef.clearPending(operationId);
    break;
  case 'declined':
    Tef.clearPending(operationId); // nada foi cobrado
    break;
  case 'unknown':
    // Confira no relatório do Elgin (Tef.openHub()) antes de cobrar de novo.
    break;
}
```

Ao abrir o app, conclua o que ficou aberto:

```ts
const pending = Tef.getPending();
if (pending?.result?.outcome === 'approved') {
  // O Elgin aprovou, mas o app fechou antes de registrar. Registre com
  // pending.operationId (a mesma chave de idempotência) e depois chame clearPending.
}
```

## API

| Função | Descrição |
| --- | --- |
| `getStatus()` | `{ installed, version, intentAvailable }` do Elgin TEF Hub. |
| `pay({ method, amountCents, installments?, financing?, operationId? })` | `method`: `'debito'` ou `'credito'`. `financing`: 1 à vista, 2 parcelado emissor, 3 parcelado estabelecimento. |
| `cancel({ amountCents, nsu, date, operationId? })` | Cancela um pagamento. `date` aceita `Date`, `dd/mm/aa` ou a data devolvida pelo Elgin. |
| `configure({ name, version, pinpadText? })` | Define nome, versão e texto do pinpad no Elgin. |
| `activate(cnpjCpf)` | Ativa o terminal com o CNPJ ou CPF cadastrado. |
| `report()` / `reprint()` | Abre o relatório do Elgin ou reimprime o último comprovante. |
| `getPending()` | A operação ainda não liberada, com o resultado se o Elgin respondeu. |
| `clearPending(operationId)` | Libera a operação pendente. Não cancela nem confirma nada na adquirente. |
| `openHub()` | Abre o app Elgin. Funciona com operação pendente. |

Toda operação devolve um `TefResult`:
`{ operationId, function, outcome, message, nsu, nsuNetwork, authorization, amountCents, date, network, brand }`.

Erros nativos: `ERR_PENDING`, `ERR_NOT_INSTALLED`, `ERR_NO_ACTIVITY`, `ERR_STORAGE` (nada
foi enviado) e `ERR_START` (confira o relatório do Elgin: a tela pode ter aberto).

## Como funciona

A biblioteca chama o Intent `com.elgin.e1.digitalhub.TEF`, preso ao pacote
`com.elgin.tefhub`, com `startActivityForResult`, e lê o retorno no Android.

| Função | Parâmetros enviados |
| --- | --- |
| `debito` | `valor` em centavos (`"100"` = R$ 1,00) |
| `credito` | `valor` em centavos, `parcelas`, `financiamento` |
| `cancelar` | `valor` em reais com ponto (`"1.00"`), `nsu` com 6 dígitos, `data` em `dd/mm/aa` |
| `ativar` | `cnpjCpf` |
| `configurar` | `nome`, `versao`, `textoPinpad` |

`outcome` só é `approved` quando a Activity voltou OK, a função retornada é a enviada
e o Elgin respondeu `Sucesso`. `declined` exige `Erro` coerente. O resto é `unknown`.

Em homologação (Cielo), o cancelamento com NSU sem zeros (`"1402"`) retornou `-100`;
com `"001402"` passou. Por isso a biblioteca completa o NSU com zeros.

## Limitações

- Só Android. O Elgin TEF Hub precisa estar instalado e ativado no aparelho.
- `approved` é o que o Elgin informa ao app. Concilie com os relatórios da adquirente.
- Ainda não foi confirmado com a Elgin se a transação exige confirmação do app depois
  de aprovada. O fluxo testado concluiu sem ela.
- Pix e outras funções do Elgin ainda não estão expostos.

## Aparelhos testados

| Aparelho | Android | Elgin TEF Hub | Pinpad | Adquirente | Conferido |
| --- | --- | --- | --- | --- | --- |
| Lenovo TB-J616F | 12 | 02.07.00 HML | Gertec PPC 930 (USB) | Cielo (HML) | configurar, ativar, crédito, cancelar |

## Desenvolvimento

```sh
npm ci
npm run lint && npm run typecheck && npm test && npm run build
```

Veja [CONTRIBUTING.md](./CONTRIBUTING.md) e [RELEASING.md](./RELEASING.md).

## Licença

[MIT](./LICENSE) © MaisTech Tecnologia
