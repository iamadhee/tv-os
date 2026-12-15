# Security policy

## Report a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/iamadhee/tv-os/security/advisories/new). Include the TV OS version or commit, Linux distribution, browser version, enabled integrations, reproduction steps and potential impact. Use a temporary test profile and redact secrets. Please keep security reports out of public issues and pull requests.

## Protect a TV installation

- Keep the host on loopback unless a phone needs access. Default LAN pairing uses unencrypted HTTP. Anyone who can intercept the connection could reuse the saved control credential. Use a trusted private network, keep ports private and enable [HTTPS](docs/https.md) for encrypted control.
- Treat pairing links, QR codes and keys like passwords. Anyone with the key can operate the TV and use enabled host controls. [Rotate the key](docs/configuration.md#revoking-access) after losing a phone or exposing a code.
- Keep optional desktop input and power controls disabled unless needed. Desktop mode can type into the focused computer window. The TV browser profile may have signed-in accounts.
- Share only a dedicated media folder. Paired devices can access supported files in that folder and its subfolders.
- Keep the browser profile, TLS private key, database, private stream URLs and real account data out of issue reports, screenshots and commits.
