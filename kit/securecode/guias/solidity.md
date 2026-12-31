# Solidity

Conferido em 31/12/2026, para as linhas 0.9 (0.9.0) e 0.8 (0.8.39), com OpenZeppelin Contracts 5.6.1.

## Faça
- Fixe o compilador exato: `pragma solidity 0.8.39;`. Com OpenZeppelin 5.6.1 fique na 0.8, porque os arquivos dela pedem `^0.8.20`, que recusa a 0.9. ([fonte](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.6.1/contracts/token/ERC20/utils/SafeERC20.sol))
- Antes de publicar, veja se a versão e as opções usadas estão na lista de falhas do compilador. Com `viaIR`, de 0.8.28 a 0.8.33, limpar `storage` e `transient` no mesmo contrato pode limpar só um. ([lista](https://docs.soliditylang.org/en/v0.9.0/bugs.html))
- Ordem fixa: confere, grava o estado, só então chama fora. Vale para toda chamada externa, inclusive de token. ([doc](https://docs.soliditylang.org/en/v0.9.0/security-considerations.html))
- Some `nonReentrant` de `ReentrancyGuardTransient`, e `nonReentrantView` na leitura que outro contrato usa como preço. Exige rede com EIP-1153. Sem isso, use `ReentrancyGuard`. ([doc](https://docs.openzeppelin.com/contracts/5.x/api/utils))
- Prefira que cada um saque o seu. Num laço de pagamentos, um destinatário que reverte trava todos. ([doc](https://docs.soliditylang.org/en/v0.9.0/security-considerations.html))
- ERC-20 de terceiro: `SafeERC20`, com `forceApprove`. Há token que não devolve valor e token que exige zerar a permissão antes. ([doc](https://docs.openzeppelin.com/contracts/5.x/api/token/ERC20))
- Token que cobra taxa na transferência: credite a diferença de saldo antes e depois, não o valor pedido.
- Assinatura: EIP-712 com `_hashTypedDataV4`, `nonce` e prazo, conferida com `ECDSA` ou `SignatureChecker`. A assinatura não serve de identificador único. ([doc](https://docs.openzeppelin.com/contracts/5.x/api/utils/cryptography))
- `permit` dentro de `try/catch`, seguido do `safeTransferFrom`. Alguém pode usar a assinatura antes e fazer a sua chamada reverter. ([doc](https://docs.openzeppelin.com/contracts/5.x/api/token/ERC20))
- Cofre ERC-4626: mantenha as cotas virtuais da OpenZeppelin e avalie `_decimalsOffset`. Cofre vazio sem isso permite roubar o primeiro depósito com uma doação. ([doc](https://docs.openzeppelin.com/contracts/5.x/erc4626))
- Divisão arredonda para zero: multiplique antes, e escolha o arredondamento a favor do contrato. ([doc](https://docs.soliditylang.org/en/v0.9.0/types.html))
- Contrato atualizável: `_disableInitializers()` no construtor da implementação, e `_authorizeUpgrade` com controle de acesso. ([doc](https://docs.openzeppelin.com/upgrades-plugins/writing-upgradeable))
- Dono com `Ownable2Step`. Poder de mudar regra ou código atrás de `TimelockController`. ([doc](https://docs.openzeppelin.com/contracts/5.x/access-control))

## Não faça
- `tx.origin` para permissão: um contrato no meio do caminho age como a vítima. Use `msg.sender`. ([doc](https://docs.soliditylang.org/en/v0.9.0/security-considerations.html))
- `transfer` ou `send` para enviar ether: estão obsoletos e vão sair. Use `call{value: v}("")` e confira o retorno. ([doc](https://docs.soliditylang.org/en/v0.9.0/types.html))
- Confiar no `true` de `call` ou `delegatecall`: endereço sem código também devolve sucesso. Confira `alvo.code.length`. ([doc](https://docs.soliditylang.org/en/v0.9.0/control-structures.html))
- `delegatecall` para endereço que o usuário escolhe: o código roda com o seu saldo e o seu `storage`. ([doc](https://docs.soliditylang.org/en/v0.9.0/types.html))
- `keccak256(abi.encodePacked(a, b))` com dois tipos dinâmicos: `("a","bc")` e `("ab","c")` dão o mesmo hash. Use `abi.encode`. ([doc](https://docs.soliditylang.org/en/v0.9.0/abi-spec.html))
- `ecrecover` direto: devolve zero em erro e aceita duas formas da mesma assinatura. ([doc](https://docs.soliditylang.org/en/v0.9.0/units-and-global-variables.html))
- Sortear com `block.timestamp` ou `blockhash`, ou guardar segredo em `private`: tudo na rede é legível. ([doc](https://docs.soliditylang.org/en/v0.9.0/units-and-global-variables.html))
- Exigir `address(this).balance == x`: dá para enviar ether sem chamar o contrato. Mantenha contador próprio. ([doc](https://docs.soliditylang.org/en/v0.9.0/security-considerations.html))
- Laço sobre lista que qualquer um aumenta: passa do limite de gas do bloco e trava. ([doc](https://docs.soliditylang.org/en/v0.9.0/security-considerations.html))
- Mudar ordem ou tipo de variável em contrato atualizável, ou dar valor inicial na declaração. ([doc](https://docs.openzeppelin.com/upgrades-plugins/writing-upgradeable))

## Exemplo
```solidity
// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

contract Cofre {
    mapping(address => uint256) public saldo;
    error SemSaldo();
    error EnvioFalhou();

    function depositar() external payable {
        saldo[msg.sender] += msg.value;
    }

    function sacar() external {
        uint256 valor = saldo[msg.sender];
        if (valor == 0) revert SemSaldo();
        // errado: enviar antes de zerar deixa quem recebe sacar de novo
        // (bool ok, ) = msg.sender.call{value: valor}(""); saldo[msg.sender] = 0;
        saldo[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: valor}("");
        if (!ok) revert EnvioFalhou();
    }
}
```

## Muda entre versões
- 0.9.0: sai o ABI coder v1, e `modifier` não pode mais ser `virtual`. ([doc](https://docs.soliditylang.org/en/v0.9.0/090-breaking-changes.html))
- Falha ainda sem versão corrigida em 31/12/2026: da 0.8.13 à 0.9.0, inclusive a 0.8.39, o otimizador Yul pode apagar `sstore` ou `mstore` necessário. O risco é maior em assembly com variável reatribuída ou declarada em laço. Nesse caso, desligue o otimizador Yul e teste o bytecode final. A correção sai na 0.9.1. ([lista](https://github.com/argotorg/solidity/blob/develop/docs/bugs.json))
- 0.8.31: o alvo padrão vira `osaka`. Defina `evmVersion` conforme a rede de destino. ([notas](https://github.com/argotorg/solidity/blob/develop/Changelog.md))
- OpenZeppelin 5.6: `ERC1967Proxy` sem dados de inicialização reverte na criação. ([notas](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.6.1/CHANGELOG.md))

## Manual oficial
- Segurança: https://docs.soliditylang.org/en/v0.9.0/security-considerations.html
- OpenZeppelin: https://docs.openzeppelin.com/contracts/5.x
