# Encrypted phone remote

Install OpenSSL and set `TV_OS_HTTPS_PORT=4174` on a host running `tv-os serve --lan`. Restart the host and open **Phone remote**. The first launch creates a dedicated local issuer, signs a one-year server certificate, then deletes the signing key. The TV and CLI continue to use loopback HTTP. LAN clients can download the public certificate or open the instructions at `/setup` on the old port. Remote APIs require HTTPS and a fresh pairing key. If you supply your own key through the environment, rotate it before switching.

## Trust this TV once

1. On the same Wi-Fi, scan **code 1** to open the guide. It contains no pairing key. Select Android or iPhone. This download is over HTTP, and adding a root changes device-wide trust. Check every digit of the downloaded certificate’s SHA-256 fingerprint against the TV. Stop if they differ. If your phone cannot display it, use the [public certificate](http://127.0.0.1:4173/tv-os.crt) on the TV computer (adjust the port if needed) and transfer the public file directly by USB or another trusted method. Never share `remote.key`.
2. Use the instructions below for your phone. Managed devices may restrict certificate installation.
   - **Android** — Save `tv-os.crt` to Downloads. Search Settings for **Install a certificate** under **Security & privacy → More security settings → Encryption & credentials**. Choose **CA certificate**, review the warning, unlock and select the verified file in Downloads. Names vary by manufacturer. See [Android credential settings](https://support.google.com/pixelphone/answer/2844832) and [manual CA installation](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/user-side-certificates/manual-deployment/).
   - **iPhone or iPad** — Open the guide in Safari and allow the certificate download. Within eight minutes, open **Settings → Profile Downloaded**, review the certificate, choose **Install** and confirm with your device passcode. Open **Settings → General → About → Certificate Trust Settings** and enable full trust for the matching TV OS issuer. See Apple’s [profile installation](https://support.apple.com/en-us/102400) and [trust instructions](https://support.apple.com/en-us/102390).
3. Return to the guide and tap **Check secure connection**. Never bypass a browser certificate warning. If the hostname fails to resolve, expand **Can’t connect?** to try the address on the certificate. Scan **code 2** on TV Home to pair or open the secure remote and enter the six-digit code on the TV. If setup took over five minutes, select **Get new code**. The setup page never asks for this code.
4. In Chrome on Android choose **Install app** or **Add to Home screen**. In Safari on iPhone use **Share → Add to Home Screen → Open as Web App**. Request a fresh code on the TV if the standalone app has separate storage. Fullscreen depends on the phone and browser. Controls need a reachable host even if the shell opens offline.

Remove the TV certificate when you stop using this TV. On Android look under **Trusted credentials → User**. On iPhone or iPad, open **Settings → General → VPN & Device Management** and remove the matching TV profile.

## Renewal

Before the certificate expires or the hostname changes, stop the service, move the private `https` directory outside the state folder, and restart. Trust the new issuer and remove the previous one. Protect the state and configuration folders from other users. A device with the pairing key can use any enabled desktop controls.
