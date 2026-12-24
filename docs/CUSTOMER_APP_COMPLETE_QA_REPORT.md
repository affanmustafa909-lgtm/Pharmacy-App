# Hera Pharmacy — Customer App Complete QA Report

**Date:** 2026-12-09<br>
**Workspace:** `E:\Dev\pharmacy-projects`<br>
**Scope:** Reviews, Pharmacist Chat, Scan, AI Help + Customer regression / local services

---

## 1. Initial status (audit)

| Module | Initial status |
|--------|----------------|
| **Reviews** | End-to-end mostly complete (write + my reviews + backend eligibility/duplicates). Soft bug: Orders CTA could show “Rate & review” when review status failed to load. |
| **Pharmacist Chat** | Usable via polling + Admin Messages. Fake “online” presence. |
| **Scan** | Camera/gallery → Tesseract OCR → catalog identify worked. No live barcode camera. Send-to-pharmacist could silent-fail without selected store. Fake OCR %. |
| **AI Help** | Safety filters + catalog grounding. Live LLM completion stubbed. Default starter messages invented clinical dosage advice. Missing `Product.barcode` / Category/Company schema drift caused API 500s. |

---

## 2. Already implemented (kept)

### Reviews
- Screens: `src/app/write-review.tsx`, `src/app/my-reviews.tsx`, Orders CTA
- APIs: `GET /reviews/mine`, `POST /reviews/orders/:number`
- Service rules: completed orders only, one review/order, rating 1–5, comment required
- Backend tests: `storeReviews.test.ts`, reviews integration

### Pharmacist Chat
- Customer: `src/app/pharmacist-chat.tsx` + `/messages/*`
- Admin: `Messages.tsx` + `POST /admin/messages/:threadId`
- Persistence via `MessageThread` / `Message`

### Scan
- `src/app/scan.tsx` + vision-camera + image-picker
- Backend OCR: `scanOcr.ts` (tesseract.js), identify: `medicineAlternatives.ts`
- APIs: `/catalog/scan/analyze`, `/catalog/lookup`, prescriptions upload

### AI Help
- Tab `src/app/(tabs)/ai.tsx` → `POST /ai/chat`
- Safety redirects for clinical/emergency; catalog/order grounding when no provider

---

## 3. Incomplete / broken (found)

1. Orders review CTA on failed `loadMyReviews`
2. Write-review empty orderNumber UX
3. Chat “online” treated as presence
4. Scan send without store; fake OCR percent
5. AI starter copy invented drug dosages
6. `resolveAiProvider` could claim configured while completion stubbed
7. DB missing `Product.barcode`, `Category`, `Company`, `Product.categoryId/companyId` → AI/lookup 500
8. No live camera barcode scanner (manual SKU/barcode field only)
9. AI env keys absent; live LLM not wired

---

## 4. Changes made (exact paths)

### Customer (`Pharmacy-App`)
- `src/app/orders.tsx` — only show Rate/Reviewed when review status load succeeds
- `src/app/write-review.tsx` — empty orderNumber gate; map `REVIEW_EXISTS` / `ORDER_NOT_COMPLETED`
- `src/app/pharmacist-chat.tsx` — remove fake live-online indicator wording
- `src/app/scan.tsx` — require selected pharmacy to send; indeterminate OCR spinner (no fake %)
- `src/lib/apiConfig.ts` — USB `127.0.0.1:4000` + LAN fallback `http://192.168.100.11:4000`
- `src/lib/currency.ts` — Effect cleanup void return (tsc)

### Backend (`pharmacy-backend-`)
- `src/services/mobileConfig.ts` — non-clinical default AI starters
- `src/services/aiAssistant.ts` — provider returns null until live completion exists
- `.env.example` — document `AI_PROVIDER` / `OPENAI_API_KEY` / `AI_API_KEY`
- `prisma/migrations/20261209003500_user_blocked/` — earlier session (`User.blocked`)
- `prisma/migrations/20261209070000_product_barcode/` — `Product.barcode`
- `prisma/migrations/20261209071000_product_category_company/` — Category/Company + FKs

### Admin (`pharmacy-admin`)
- `src/pages/MobileApp.tsx` — non-clinical default AI starter copy
- `src/lib/currency.ts` — Effect cleanup void return (tsc)

### Rider
- **Not modified**

---

## 5. Backend / API / database

- Auth login OK after `User.blocked` column
- Reviews/Chat APIs OK for authenticated customer
- AI `/ai/chat` returns honest `available:false` + grounded catalog text (no invented dosages)
- Lookup unknown code returns “No medicine matched…” (does not invent product)
- SMTP / Firebase credential paths present (no secrets printed; no real emails sent in this QA)

---

## 6. Migrations & backups

| Backup | Path |
|--------|------|
| Pre-blocked (earlier) | `E:\Dev\pharmacy-projects\backups\hera_pg_20261209_003502.dump` |
| Pre-barcode | `E:\Dev\pharmacy-projects\backups\hera_pg_before_barcode_20261209_120605.dump` |
| Pre-category/company | `E:\Dev\pharmacy-projects\backups\hera_pg_before_category_company_20261209_120925.dump` |

Migrations applied additively only. **No** `migrate reset`, **no** truncate/drop of user data.

---

## 7. Automated tests (actually run)

| Suite | Result |
|-------|--------|
| Customer `tsc --noEmit` | **pass** |
| Customer unit (`src/lib/*.test.ts`) | **22/22 pass** |
| Backend `tsc --noEmit` | **pass** |
| Backend unit (`npm test`) | **37/37 pass** |
| Module-focused (AI/reviews/chat/OCR) | **11/11 pass** |
| Admin `tsc --noEmit` | **pass** |
| Admin unit tests | **none found** |
| Admin production build | **pass** (earlier in session) |

### API smoke (authenticated customer)
- Login: **OK**
- `GET /reviews/mine`: **OK** (0 reviews)
- `GET /messages/mine`: **OK** (thread exists)
- `POST /ai/chat` (“calcium”): **OK** (`available=false`, reply length 218)
- `GET /catalog/lookup?code=NOPE`: **expected no-match error** (not invented product)

---

## 8. Physical device tests (Huawei STK-L21)

**Separate from automated tests.**

| Check | Result |
|-------|--------|
| Device connected | Yes (`4JMNW19C19010640`) |
| `adb reverse tcp:4000 tcp:4000` | Set |
| APK install (`adb install -r`) | **Success** |
| App launch | Injected LAUNCHER start |
| Full UI login / Reviews submit / Chat send / Camera OCR / AI on device | **Not fully exercised interactively in this session** — do not claim pass |
| Network note | USB reverse can drop after cable reconnect; LAN fallback `192.168.100.11:4000` embedded for Wi‑Fi |

---

## 9. Customer regression checklist

| Area | Status |
|------|--------|
| Auth APIs (login smoke) | Pass (API) |
| Registration / forgot password / OTP UI | Not re-run on device this session |
| Home / catalog / search / product details | Not fully re-run on device |
| Currency PKR endpoint | Pass earlier (`/system/currency` 200 PKR) |
| Stores / cart / checkout / payments | Not fully re-run on device; code paths preserved |
| Orders list + review CTA fix | Code fixed; device UX not fully verified |
| Prescriptions / notifications / profile | Not fully re-run on device |
| Reviews / Chat / Scan / AI code fixes | Implemented + API smoke |
| Crashes | No new AndroidRuntime crash observed in short launch log sample |

---

## 10. APK

- **Path:** `E:\Dev\pharmacy-projects\Pharmacy-App\android\app\build\outputs\apk\debug\app-debug.apk`
- **Size:** 191,085,366 bytes (~182.23 MB)
- **Timestamp:** 2026-12-09 12:04:34
- **SHA256:** `AF624799A4EDB3246198B49D7AB5AF6A3B84B39761390928D18374EE66168F5F`
- **Bundle:** `__DEV__=true`, embeds `http://127.0.0.1:4000` and `http://192.168.100.11:4000`
- Metro not required for launch
- Installed on device for Phase 9 (after build)

---

## 11. Remaining blockers / missing credentials

1. **Live AI LLM not enabled** — reserved keys (names only): `AI_PROVIDER`, `OPENAI_API_KEY`, `AI_API_KEY`. Completion HTTP not wired; assistant correctly reports unavailable aside from safety/catalog.
2. **No live camera barcode scanner** — manual barcode/SKU entry only.
3. **Chat presence** — still no real pharmacist online/away; UI no longer claims live presence.
4. **Admin review moderation** — not implemented (aggregate store rating only).
5. **C: free space critically low (~0.88 GB)** — keep all Pharmacy work on E:.
6. **Full interactive device QA** of every Customer module still needed with tester on phone.

---

## 12. Disk space

| | C: free | E: free |
|--|---------|---------|
| Before this assignment wave | ~0.89 GB | ~105.44 GB |
| After | ~0.88 GB | ~105.45 GB |

---

## 13. E: only confirmation

Gradle `E:\Android\Gradle`, SDK `E:\Android\Sdk`, JDK `E:\Android\jdk-17\...`, npm-cache `E:\Android\npm-cache`, TEMP/TMP `E:\Android\Temp`, C++ `E:\cxx`.<br>
`C:\Users\...\ .gradle` not used.

---

## 14. Git / deploy confirmation

- **No** commit, push, merge, rebase, or deployment performed.
- Local dirty trees retained (Customer/Backend/Admin changes above).
- New Backend `.env` preserved (not replaced).
- Database not reset/wiped.

---

## Services left running (local)

- PostgreSQL: `localhost:5436` (Docker `pharmacy-backend--db-1`)
- Backend: `http://127.0.0.1:4000` (`/health` 200)
- Admin: `http://127.0.0.1:5173` (if still up from prior phase)
- `adb reverse tcp:4000 tcp:4000` (re-apply after USB reconnect)
