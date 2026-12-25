# Hisab Kitab

A helping hand for your dukaan: a phone-friendly logbook for a small kirana shop.
Scan a notebook page, speak or write entries, track udhaar and stock, and see the day's hisaab. Hindi and English.

Records are saved in the browser on each device.

## Deploy on Vercel

1. In Vercel choose **Add New → Project** and import this repository. No build settings are needed.
2. For AI photo scanning, add two environment variables, then redeploy:
   - `ANTHROPIC_API_KEY`: a Claude API key (usage is billed to it)
   - `SHOP_PIN`: a PIN that people type in ⚙️ Settings before they can scan. Use a long one.

Without these, everything except AI reading still works.
