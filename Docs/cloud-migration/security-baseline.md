# Native browser and small-request hardening

The Firebase session endpoint keeps its existing 20,000-byte budget; the
same-origin OAuth form-post helper keeps its 100,000-byte budget. Both check
Content-Length, then count actual streamed bytes independently of that header.
An over-limit body is cancelled and rejected before JSON parsing or forwarding.
These limits prevent application-level accumulation beyond the cap; the web
server and ingress can still receive a chunk before the application sees it.
They are not a substitute for edge rate/concurrency limits and request timeouts.
The OAuth helper preserves the original allowed form bytes and continues to
strip application credentials. Do not log request content, tokens or OAuth URLs.

## Response headers

The site denies framing by default. Firebase Auth's installed SDK creates the
hidden same-origin `https://<authDomain>/__/auth/iframe` helper, so that exact
reserved path alone permits same-origin framing. The top-level handler and its
internal API alias do not gain that exception. Reference media retains its
more restrictive sandbox policy even on direct navigation. The site sets MIME
sniffing protection, a referrer policy that omits paths and query strings, and
restricts unused device capabilities while retaining first-party camera access
for mobile photo selection. These reduce browser exposure; they do not prove
that all browser, service, or load balancer logs omit sensitive information.

Native production's configured HTTPS hostname gets a one-day initial HSTS
policy; no subdomain or preload commitment. Browsers apply it only over HTTPS.
After HTTPS cutover and recovery testing, review extending the max-age.

The main application document CSP also restricts base URLs, object/embed content and form submissions to the same origin; the reserved vendor auth helper paths keep their separately tested framing-only policy. JSON-LD script data escapes markup before rendering, protecting against future unsafe catalogue metadata. This is intentionally **not** a full
script, style or connection policy and should not be described as general XSS
protection. Next hydration and Firebase's own helper/identity scripts require
browser-based compatibility checks. Avoid imposing COOP/COEP on the redirect
flow without such validation. Before adding a stricter CSP, inventory scripts,
images (including locally selected photos and reference media), styles, fonts,
workers, Firebase/GAPI network calls and provider redirects. Trial a
report-only policy on staging; do not send reports to third parties or collect
private URLs/tokens. Test the following with approved synthetic accounts before
public signups:

- Google redirect sign-in and return, sign-out, session renewal, verified-email
  login/recovery, and Apple redirect if enabled (desktop and mobile browsers).
- Reserved same-origin iframe load success; normal pages and other helper
  routes remain non-frameable; no browser policy errors.
- Guest backup import/export, diagnostic photo selection/mobile file picker,
  reference images and direct media sandbox, and offline/service-worker flow.
- Verify deployed normal, redirect and error headers on the real HTTPS origin,
  including no unintended header overrides at the load balancer.

Do not infer browser OAuth compatibility from server-side mocks or a successful
build. Keep production signup disabled until the hosted test gate passes.
