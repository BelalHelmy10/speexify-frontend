# Pronunciation practice

The unlisted learner pages are `/practice` and `/ar/practice`. They are native website pages with the Speexify logo, coral/navy design, language switch and mobile microphone recorder. The pages have noindex metadata and are not added to navigation or the sitemap. `AppChrome` treats them as focused workspaces, like trial booking.

Recordings, feedback and existing private return links remain in the existing pronunciation service. The coach link opens that service's authenticated dashboard; website sessions do not grant coach access. The original standalone pages continue working.

## Data boundary

`app/api/practice/route.js` uses `lib/pronunciationProxy.mjs` to forward an explicit list of guest operations. It forwards only the private `practice_visitor` cookie, the request's content type and audio range. Website account cookies, authorization headers, forwarded identity and arbitrary target URLs never leave the website. Mutations require a matching browser Origin. Unsupported resources and coach mutations are rejected.

The fixed endpoint uses a `resource` query parameter so the website's general backend rewrite cannot shadow a dynamic API route. Private access keys remain in POST bodies and URL fragments. Private guest cookies are HttpOnly, SameSite=Lax and Secure on deployed origins. Responses are private/no-store. HTML errors and upstream redirects are not relayed as website pages.

The recorder limits native website takes to 3 MB, below the hosting request limit, and requests a 96 kbps audio stream for recordings up to three minutes. The server also bounds streamed request bodies. Audio responses stream with range support.

## Private return links

After a learner submits, the copy button creates a website return link with a `#return=` fragment. It reopens that learner's recordings and feedback without a website account. Opening it clears the key from the address after restoring the browser's private cookie. A browser with other recordings asks before switching and lets the learner save its current private link first. Invalid links do not replace existing browser access.

Existing standalone return keys work with the same fragment on the corresponding website practice page. Cookies are scoped to each origin; learners moving from the standalone page should use their saved return link rather than expecting the website to inherit another domain's cookies.

The monitoring redactor includes recording return keys, in addition to existing booking keys. Never put a real private link in logs, issues or test fixtures.

## Verification

Run `node --test scripts/pronunciationProxy.test.mjs` for route/method limits, CSRF protection, cookie and identity isolation, body bounds, streaming, private link forwarding and telemetry redaction. These tests use synthetic responses and no real learner data.

Browser-check the English and Arabic pages on desktop and a phone viewport, including the language switch, native microphone prompt, preview, submission and private return link. Keep microphone capture tests explicit on a real device. A production upload/playback connection check should use a disposable, uniquely named recording and remove only that recording afterward.
