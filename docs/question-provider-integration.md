# ScholarStep question provider integration

## Current provider candidate

ALOC Station is the first technical integration candidate. It is not an official JAMB service. The integration is deliberately isolated behind a Supabase Edge Function so the provider can be replaced without changing the CBT interface.

## Endpoints used

- UTME subject practice, 1–10 questions: `GET /api/v1/questions`, filtered by subject, `examType=jamb`, `country=NG`, optional year, random order, and historical content only.
- WAEC subject practice, up to 15 questions: `GET /api/v1/questions` with `examType=waec`. A standard 50-question WAEC paper uses `POST /api/v1/assessments/generate` with `preset=waec_standard_50`.
- NECO subject practice, up to 15 questions per request: `GET /api/v1/questions` with `examType=neco`. Published coverage varies by subject and year; do not present a 15-question request as a complete official NECO paper.
- Subject mock, 11–40 questions: `POST /api/v1/assessments/generate` using `jamb_standard_40`.
- Full UTME mock: one `jamb_english_60` set and three `jamb_standard_40` sets, matched to the student's selected subjects.

Provider documentation lists the raw-question request at 1 credit, generated 40-question papers at 5 credits, and a 60-question English preset at 5 credits. Actual account usage must be checked in the provider dashboard.

## Security

- The provider key is read only by `supabase/functions/scholarstep-question-bank`.
- The browser calls the Edge Function with the signed-in user's Supabase session.
- The function checks the user's profile role and validates subject IDs against ScholarStep's subject catalogue.
- Never put `ALOC_API_KEY` in a Vite environment variable, browser code, APK, GitHub file, or chat message.
- Set `ALOC_API_KEY` only in Supabase Dashboard → Edge Functions → Secrets.
- The Edge Function does not write provider questions into the permanent Supabase question bank.

## Licensing and offline behaviour

The provider's published free tier is for non-commercial technical evaluation and requires visible attribution. Paid plans grant commercial display rights while active. Monthly API terms permit temporary caching for active exam sittings and daily practice sets while the paid subscription is active; caches must be purged when the subscription ends. Permanent question-bank mirroring or permanent offline packs require a separate dataset snapshot licence.

Therefore the current integration uses provider questions for an active sitting only. It does not silently create a permanent offline copy.

## WAEC and NECO integration notes

- The Edge Function accepts `WAEC` and `NECO`, maps them to ALOC `waec` and `neco`, and normalises returned answer keys into ScholarStep questions.
- WAEC standard-paper requests use the documented 50-question `waec_standard_50` preset; smaller WAEC practice requests use the raw questions endpoint.
- NECO currently uses raw subject-question retrieval only. Public documentation does not establish a NECO assessment preset, so ScholarStep must not claim a full official NECO paper until ALOC confirms one.
- Subject names in ScholarStep must resolve to ALOC-supported subject slugs. Provider coverage is not guaranteed for every subject in ScholarStep's UTME catalogue.

## Required setup before live API tests

1. Have the adult project owner review and accept the provider's developer terms.
2. Create and verify a developer trial account.
3. Add the resulting API key as the Supabase Edge Function secret named `ALOC_API_KEY`.
4. Test a single subject request and inspect credit usage and the returned question quality.
5. Test a full UTME mock and verify the 60 + 40 + 40 + 40 subject distribution.
6. Confirm exact commercial rights, question provenance, and future offline-pack licensing directly with the provider before launching to students.

No paid plan or purchase is required for the code scaffold. The free tier is not to be treated as permission for commercial student delivery.
