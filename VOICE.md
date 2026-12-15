# Final voice review

## Release after approval

1. Back up Supabase and test in staging. Existing installations should apply only `supabase/final.sql` once after the existing schema and rankings tables. Existing records acquire phase pilot. The old client can no longer insert. For analysis filter phase final and choose the latest created_at and id per user_id, locale and clip_id. The private sync_reviews.py handles glossary decisions only. Retain ranking backups in Supabase.
2. Confirm R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in Supabase are scoped for reading and listing the private bucket. Use the existing JWT configuration and run `supabase functions deploy clip-url --project-ref PROJECT_REF` from this checkout. Test approved and unapproved sessions and cross-language requests in staging with its own CORS origin. Inventory is cached per worker for three seconds. Links last one hour.
3. Publish the static site through the existing Pages process only after approval. Refresh after uploads. Confirm all four videos play on target browsers, save a ranking and reload. Browser playback gating relies on media events. Database policies enforce language and rank structure but cannot attest playback. The private export may refresh data files. The active client ignores legacy clip_variants.json. Keep the 90 IDs in ids.ts aligned with clips.json and run the dataset test after exports.
4. For rollback restore client and function together and replace the insert policy with the previous policy from rankings.sql. Preserve the phase column and all rows.

## Operator workflow

Use Python 3.10+, recent boto3 and ffprobe. From the checkout set PIPE to Top30_pipeline and PRIVATE to a secure directory outside the published site. Use the existing local key file or R2_ACCOUNT_ID, R2_UPLOAD_KEY_ID and R2_UPLOAD_SECRET. Do not run the legacy uploader for final review.

```sh
python3 tools/media.py "$PIPE/../../Data/Top30_target" "$PRIVATE/providers.json" "$PIPE/review_variants.csv" --manifest "$PRIVATE/proposal.json" > "$PRIVATE/plan.json"
```

The private JSON maps each neutral code in inventory.ts to [provider, relative folder under 07_dubbed or null]. Keep the assignment stable and private. Each language needs one verified CosyVoice3 baseline, ElevenLabs and OpenArt. Leave Thai baseline unset until verified and defer commercial services pending HKU clearance. Local names follow CLIP_FOLDER.mp4 where FOLDER is the final directory component. Remote keys follow CODE/CLIP_CODE.mp4. Originals use orig. No regeneration or transcoding is required. Check voice fidelity, duration, browser compatibility and size before approving files. Aim for 5–6 MB where needed, keeping smaller good files as-is.

Check account allowance and other buckets separately. Set --ceiling in bytes to the smaller of available project allocation and 8000000000. Serialize writers during uploads. The estimate counts all existing bucket objects and missing mapped files. Review conflicts and matching size/ETag duplicate candidates. To upload after approval repeat with --upload "$PRIVATE/plan.json" and redirect output to a different file. Only reviewed missing files can be added. Existing keys are never overwritten. Regenerate the plan if generation advances.

Cleanup is proposal-only. The manifest lists exact legacy stage0 keys with matching local MD5 and size. Other objects including stage0b stay untouched. Before any separately authorized removal, confirm final selections, verify backup playback and recheck remote ETags. Never delete by prefix.

## Local checks

Install jsdom@24 and @electric-sql/pglite outside the checkout and set NODE_PATH to their node_modules. Run node tests/reviewer.cjs, node tests/sql.cjs, deno test --allow-read=data tests/inventory_test.ts and deno check supabase/functions/clip-url/index.ts. To replay a saved inventory use --snapshot with a JSON object mapping keys to [bytes, unquoted ETag]. Set a low --ceiling to exercise rejection.
