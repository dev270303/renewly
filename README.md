# Renewly

**Never get caught with something expired.**

Everyone has a drawer of things that quietly run out: the passport, the driving licence, car insurance, the PUC, health cover, the rent agreement, the laptop warranty, a free trial that turns into a charge. Calendar reminders don't help, because they fire on the expiry date, and by then it's too late to renew a passport or keep your insurance No Claim Bonus.

Renewly knows **how early each thing needs attention**, and what renewing it takes:

| Thing | Reminds you | Why |
|---|---|---|
| Passport | 6 months before | Many countries refuse entry with under 6 months left, and appointments take weeks. |
| Car insurance | 3 weeks before | Renewing on time keeps your No Claim Bonus and avoids an inspection. |
| Health insurance | 1 month before | A gap can reset waiting periods for illnesses you already have. |
| Free trial | 2 days before | Cancel before it charges you. |
| PUC certificate | 5 days before | Takes 5 minutes at a pump, but the fine is big. |

There are about 30 types in all, across documents, vehicle, money, home, subscriptions and health. Each one comes with plain-language steps, a checklist of what to keep ready, and a link to the official portal where there is one.

- **Use it in the browser:** https://dev270303.github.io/renewly/
- **Android app (APK):** [renewly.apk](https://dev270303.github.io/renewly/renewly.apk), about 40 KB

## What it does

- **Quick start:** tap everything you own from a list of chips, then add the dates when you have them.
- **Sorted by urgency:** *Expired*, *Act now* (inside the time it takes to renew), *Coming up*, *All good*, and *Needs a date*. A countdown ring shows the most urgent item.
- **Two reminders per item (Android app):** one when it's time to start, one the day before it expires. They're restored after a reboot.
- **Calendar export:** one tap creates an `.ics` file with every reminder, for Google Calendar, Apple or Outlook. It works even if you never open Renewly again.
- **"I renewed it":** suggests the new expiry from the usual validity (10 years for a passport, 6 months for a PUC) and resets the reminders.
- **Share with family:** sends a one-line heads-up to the person who handles it.
- **Backup and restore:** a single JSON file.
- **Private:** everything stays on the device. No account, no server.

## How it's built

| Part | Details |
|---|---|
| App | Plain HTML, CSS and JavaScript, about 25 KB. The catalogue of renewable things is in `catalog.js`: lead time, usual validity, steps, documents and official link. |
| Data | `localStorage` key `renewly-items`: `{ id, kind, title, date (YYYY-MM-DD), lead (days), notes, ready[] }`. |
| Status | `expired` if the date has passed. `act` if days left ≤ lead time. `soon` if days left ≤ max(60, 2 × lead). `fine` otherwise. |
| Reminders | In the Android app: `AlarmManager.setAndAllowWhileIdle` at 9:30 AM on the lead day and the day before expiry, re-armed by a boot receiver. In the browser: an RFC 5545 `.ics` file with alarms. |
| Android | The same dependency-free WebView shell as [Proof](https://github.com/dev270303/proof), plus saving files to Downloads through MediaStore, which is used for the calendar file and backups. |
| APK build | `android/build_apk.py` uses only the SDK tools: aapt2, javac, d8, zipalign and apksigner. |

```sh
cd android && python build_apk.py .   # -> android/dist/renewly.apk
```

## Licence

MIT. Made by [Dev Agarwal](https://dev270303.github.io/).
