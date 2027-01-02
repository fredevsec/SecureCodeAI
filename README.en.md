# SecureCodeAI

![SecureCodeAI blocks SQL built from a variable and accepts the parameterized version](docs/capa.png)

**[Português](README.md)** (main documentation)

A kit that helps **Claude Code** and **Codex** write safer code from the first file, for web, API and mobile. It follows OWASP SAMM v2, a secure development lifecycle (SSDLC) and the 345 requirements of OWASP ASVS 5.0.0.

The rules, guides and messages are in Brazilian Portuguese. The agents read them fine, and your code can be in any language.

> **What it does not promise:** no kit guarantees code without vulnerabilities. This one reduces common flaws and forces you to think about threats, permissions and tests. Business logic and permission flaws still need human review.

## Install

You need Node.js 22 or newer and git. It downloads nothing and has no dependencies.

Preview what would change:

```sh
node instalar.mjs /path/to/project --simular
```

Install, with the check also running on every commit:

```sh
node instalar.mjs /path/to/project --git-hooks
```

Existing files are preserved. If there is a conflict, nothing is written. `--remover` uninstalls.

Then:

1. **Claude Code** 2.1.295 or newer: open the project and trust the folder.
2. **Codex:** trust the project and approve the hooks with `/hooks`. Without that they **do not run**.
3. **GitHub:** require a pull request, one approval, Code Owners review and the SecureCode checks on your main branch.

## What you get

| Layer | What it does | Limit |
|---|---|---|
| Instructions | Requirements, threats, design and abuse tests, by area | The model can be wrong |
| Agent guards | Block unsafe code, secrets, `.env` reads and dangerous commands | They match known patterns and can be bypassed |
| Commit | Checks the staged lines | `--no-verify` skips it |
| GitHub | Kit rules, data flow with Opengrep, gitleaks, OSV-Scanner and Semgrep | Only blocks if required on the branch |

It also brings:

- **49 technology guides**, from TypeScript, Go and Spring to Terraform, AWS and Solidity
- **20 topics and standards**, such as tenant isolation, payments, incident response, OWASP AISVS and the OWASP Top 10 for LLMs and for agents
- **A dependency check** of direct dependencies against Snyk and OSV, and of indirect ones against OSV
- **An optional CI template** with Trivy, Checkov, CodeQL, OWASP ZAP and SBOM

## Everyday commands

```sh
node .securecode/guard/varrer.mjs --alterados   # scan changed files
node .securecode/guard/versoes.mjs              # check dependencies
node .securecode/guard/fluxo.mjs                # data flow, needs Opengrep
node .securecode/guard/asvs.mjs --nivel 2 --capitulo V8   # read ASVS requirements
```

A `securecode-ignorar RULE-000: reason` comment is only a request. The finding keeps blocking until a person records it in `excecoes`, in `.securecode/config.json`, with the rule, file, snippet code shown by the scan, reason, requester, approver and an expiry of up to 12 months. It covers one line when the statement clearly starts and ends there, and in Python that includes its indentation. Otherwise it is tied to the whole file, and any edit to it reopens the finding, except blank lines and indentation (which counts in Python). Secret rules accept no exception.

To keep package names on your machine, set `"offline": true` in `.securecode/config.json`, `SECURECODE_OFFLINE=1`, or pass `--offline` to `versoes.mjs`. Nothing is sent, no known vulnerability is looked up, and the exit code is 2. `--prever` lists every name and destination without sending anything.

Exit code 2 means the check did not run or was incomplete, for example because of a submodule, an oversized file or a language without rules. It never means approved. A gap you accept goes in `naoConferido`, in `.securecode/config.json`, with a reason, and stays visible in the output. When a block is also found, the code is 1 and the output still says the check was incomplete.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues in English are welcome. Report vulnerabilities privately through **Security > Report a vulnerability**.

## License

Anyone may use the kit for free, including at work, and install it in their projects. Changing it, publishing your own version or presenting it as yours requires written permission, requested through an issue. See the [SecureCodeAI License](LICENSE). It is source-available, not open source. Versions released under MIT stay under MIT for those who already have them.

The exception is the ASVS text in `kit/securecode/asvs/`, which belongs to OWASP, translated by Frederico Monteiro, under [CC BY-SA 4.0](kit/securecode/asvs/LICENCA.md). Opengrep is not bundled: it is a separate program under LGPL-2.1.
