# OncShifts

**Offline-first pediatric oncology & haemato-oncology 24h on-call handover PWA** built for shifting residents across **Ward, PICU/ICU, Day Care/Chemo, and ER/Triage**.

- **\$0 hosting & storage:** GitHub Pages (app) + Supabase Free Tier (private Postgres DB, auth, 1 GB private photo storage)
- **Offline-first:** IndexedDB (`Dexie.js`) queues edits & compressed outside-lab photos while offline and syncs automatically when back online
- **Egyptian clinical workflow:** Egyptian lab units (`WBC/Plt ×10³/µL`, `ANC cells/µL` with auto-calc, `Hb g/dL`, `CRP mg/L`, `Cr/Bili/Uric mg/dL`, `K+ mEq/L`, `LDH/ALT/AST U/L`), outside center photo tagging (`Al-Mokhtabar`, `Al-Borg`, `Alfa Scan`, etc.), mixed Arabic/English `dir="auto"` notes, and one-tap WhatsApp shift handover copy
- **Photographed paper labs & imaging:** On-device JPEG compression (~150–250 KB/page) with zoom/rotate viewer and **optional lazy-loaded offline OCR (`tesseract.js`)** that falls back cleanly to the saved photo
- **24h On-Call handover QoL:** I-PASS structure, one-tap **Copy Forward**, cross-unit To-Do checklist, sub-unit Transfer timeline, Voice-to-Text dictation (`EN` / `AR-EG`), night-shift Dark Mode, and full audit trail

See [SETUP.md](./SETUP.md) for the step-by-step free Supabase + GitHub Pages deployment guide.
