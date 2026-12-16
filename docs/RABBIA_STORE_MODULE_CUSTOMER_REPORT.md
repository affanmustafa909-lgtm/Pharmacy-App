# Rabbia Store Module — Customer App Report

**Repo:** `Pharmacy-App-SYNCED`  
**Branch:** `rabbia`  
**Osama merge preserved:** `e7043e4982e54185bbb34205785889090989fbe2`  
**Date:** 2026-12-07  
**Git safety:** no commit, no push, no reset/clean

---

## Existing features reused

- Dedicated Store Detail screen (`src/app/store/[id].tsx`) and `/store/:id` routing
- Browse-only pharmacies list navigation (no silent cart remap)
- Explicit **Shop here** via `selectStoreForCheckout` + SKU remap (`checkoutStore.ts`)
- Selected-store persistence (`hera.customer.storeId` AsyncStorage)
- Multi-store cart labeling (`CartItemCard.storeName`), cart hydration, Keychain cart persistence
- Catalog APIs: `GET /catalog/stores`, `/stores/:id`, `/products?storeId=`, availability
- Home “Shopping at …” link and product-detail other-store browse without remap
- Local Gradle staging `buildStagingDirectory "E:/cxx"` preserved

---

## New / completed in this batch

### Task 1 — Store details & browsing
- Store Detail shows real API fields only: name, address, city, openUntil, rating, pharmacist, phone, status/eligibility, delivery cities, weekly hours when present
- Honest empty states when phone / pharmacist / delivery cities / map pin are missing (no fabricated values)
- Call / Map / Message actions; Call and Map refuse when data is unpublished
- Store-specific products with category chips; browse does not change selected store
- Address-aware `loadStore` for delivery availability on the detail page

### Task 2 — Safe store selection & cart
- Browse vs Shop here separation kept (list tap = browse only)
- Shop here blocked for ineligible stores; outside-delivery warning before switch
- Cart banner shows **Selected shopping store** + Browse link
- Cart item store names retained; multi-store banner clarifies items are never silently deleted
- Search results now show `storeName`

### Task 3 — Availability & discovery
- Store search (name, area, city, pharmacist, delivery cities)
- Sort chips: Best match / Distance / Name / Rating + **Open only**
- Open/closed/unavailable and delivery availability badges
- Retry on pharmacies load error
- Backend `q` / `sort` / `openOnly` wired through `loadStores`

---

## Changed files (Customer)

| Path | Change |
|------|--------|
| `src/app/store/[id].tsx` | Hours, delivery cities, call/map, honest missing data, address-aware load |
| `src/app/pharmacies.tsx` | Sort/open filters, retry, delivery labels |
| `src/app/(tabs)/cart.tsx` | Selected-store banner |
| `src/app/search.tsx` | Result `storeName` |
| `src/lib/api.ts` | Map `deliveryCities` / hours; store query `q`/`sort`/`openOnly`; detail query params |
| `src/types/index.ts` | Pharmacy hours + delivery fields |
| Existing WIP retained | `App.tsx`, `AppContext.tsx`, cart/product/search/context/router/types, `E:/cxx` gradle |

Untracked retained: `src/app/store/`, android assets/drawables (build artifacts), hs_err logs

---

## Test results

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | **Passed** (exit 0) |
| Osama merge HEAD | Intact (`e7043e4`) |
| `E:/cxx` gradle | Preserved |
| Physical Huawei STK-L21 | Device connected (`4JMNW19C19010640`), `com.hera.pharmacy` installed |
| Interactive store UI on device | **Not executed** this session (no claim of manual flow pass) |

---

## Missing real business data (do not invent)

- Most stores lack verified Pakistan map pins → only listable stores with PK pins appear to customers
- Placeholder / empty addresses and phones on several stores
- Seed-style pharmacist display names may not be verified business data
- ALI pin previously noted as generic Karachi metro — Admin must replace with verified branch coordinates
- Weekly hours may be empty for some stores → Customer hides schedule section when absent

---

## Remaining blockers

1. Verified Pakistan store master data (address, phone, map pin, deliveryCities) must be entered in Admin
2. End-to-end device QA of Browse / Shop here / cart remap / closed checkout on STK-L21 still pending
3. No dedicated offline network layer beyond error + Retry
