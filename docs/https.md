# Encrypted phone remote

Install OpenSSL and set `TV_OS_HTTPS_PORT=4174` on a host running `tv-os serve --lan`. Restart the host and open **Phone remote**. The first launch creates a dedicated local issuer, signs a one-year server certificate, then deletes the signing key. The TV and CLI continue to use loopback HTTP. LAN clients can download the public certificate or follow the redirect on the old port. Remote APIs require HTTPS and a fresh pairing key. If you supply your own key through the environment, rotate it before switching.

## Trust this TV once

1. Copy only the public file `https/tv-os.crt` from the TV OS state folder using a trusted transfer, or download it with the first QR code. The download uses HTTP. Before you trust a downloaded certificate, verify its SHA-256 fingerprint against the TV display. If your phone cannot show the fingerprint before installing, use the trusted file transfer. Never share the server private key.
2. On [Android](https://support.google.com/pixelphone/answer/2844832), search Settings for **Install a certificate** and select **CA certificate**. On [iPhone](https://support.apple.com/en-ie/102390), install the profile, then enable the matching certificate in Settings → General → About → Certificate Trust Settings. This adds a system trust anchor. Remove it when you stop using this TV. Managed devices may prohibit installation.
3. Scan the second QR code to pair. Do not bypass a browser certificate warning. The hostname ends in `.local` and needs multicast DNS on the same network. If unavailable, use the IPv4 address included at certificate creation and the same HTTPS port. Enter the pairing key shown on TV.
4. In Chrome on Android choose **Install app** or **Add to Home screen**. In Safari on iPhone use **Share → Add to Home Screen → Open as Web App**. Enter the key again if the standalone app has separate storage. Fullscreen depends on the phone and browser. Controls need a reachable host even if the shell opens offline.

## Renewal

Before the certificate expires or the hostname changes, stop the service, move the private `https` directory outside the state folder, and restart. Trust the new issuer and remove the previous one. Protect the state and configuration folders from other users. A device with the pairing key can use any enabled desktop controls.
