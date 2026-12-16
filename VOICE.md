# Final voice review

## Partial playback release and rollback

This release changes only the website. The final ranking schema and the production clip-url function from ccdb077 remain in place. Pages publishes main from the repository root. Test both partial and complete media sets before publishing. Verify the live JavaScript version, the glossary, authorized language inventory and playback after publication.

Shuffle all three final codes before checking which files have arrived. Keep each absent slot visible. Offer rankings only for complete uploads and enable the controls only after all four players can play. The client ignores historical media. Inventory is cached for three seconds and signed URLs last one hour.

For a frontend regression, start from current main on a repair branch. Restore only the three files below, review the diff and publish through the usual main release process. This returns to complete-set playback and intentionally hides incomplete sets. Check glossary and voice access again after Pages rebuilds.

```sh
git restore --source=ccdb07754d4226d8ba41ddbd815faaf1231c4b50 -- clips.html clips.js clips.css
git diff -- clips.html clips.js clips.css
```

If the backend is unavailable, pause voice review using the maintenance page while preserving the glossary. Keep final ranking permissions and history intact. The pilot release is retired. Do not publish the legacy pilot build, deploy its signer, or run rollback-final.sql. Neither production nor the supported rollback needs pilot media.

For analysis filter phase final and choose the latest created_at and id per user_id, locale and clip_id. The private sync_reviews.py handles glossary decisions only. Retain ranking backups in Supabase. The active client ignores legacy clip_variants.json. Keep the IDs in ids.ts and final.sql aligned with clips.json and run the dataset and SQL tests after exports.

## Operator workflow

Use Python 3.10+, recent boto3, ffprobe and ffmpeg. From the checkout set PIPE to Top30_pipeline and PRIVATE to a secure directory outside the published site. Use the existing local key file or R2_ACCOUNT_ID, R2_UPLOAD_KEY_ID and R2_UPLOAD_SECRET. Do not run the legacy uploader for final review.

```sh
python3 tools/media.py "$PIPE/../../Data/Top30_target" "$PRIVATE/providers.json" "$PIPE/review_variants.csv" --manifest "$PRIVATE/proposal.json" > "$PRIVATE/plan.json"
```

The private JSON maps each neutral code in inventory.ts to [provider, relative folder under 07_dubbed or null]. Keep the assignment stable and private. Each language needs one verified CosyVoice3 baseline, ElevenLabs and OpenArt. Leave Thai baseline unset until verified and defer commercial services pending HKU clearance. Local names follow CLIP_FOLDER.mp4 where FOLDER is the final directory component. Remote keys follow CODE/CLIP_CODE.mp4. Originals use orig. No regeneration or transcoding is required. Check voice fidelity, duration, browser compatibility and size before approving files. Aim for 5–6 MB where needed, keeping smaller good files as-is.

The dry run checks each pending MP4 for H.264 yuv420p, AAC-LC mono/stereo, track and reference durations within one second and three grayscale frame comparisons against the local original at 15%, 50% and 85%. The top 75% avoids most subtitle changes. A mean absolute difference above 12 on a 0–255 scale flags a mismatch. Inspect rejected entries before retrying. No media is rewritten. Similar static slides can match across clips, so manually confirm speaker, language and timing before approval.

Check account allowance and other buckets separately. Set --ceiling in bytes to the smaller of available project allocation and 8000000000. Serialize writers during uploads. The estimate counts all existing bucket objects and missing mapped files. Review conflicts and matching size/ETag duplicate candidates. To upload after approval repeat with --upload "$PRIVATE/plan.json" and redirect output to a different file. Only reviewed missing files can be added. Existing keys are never overwritten. Regenerate the plan if generation advances.

Cleanup is proposal-only. The manifest lists exact legacy stage0 keys with matching local MD5 and size. Other objects including stage0b stay untouched. Before any separately authorized removal, confirm final selections, verify backup playback and recheck remote ETags. Never delete by prefix.

## Local checks

Install jsdom@24 and @electric-sql/pglite outside the checkout and set NODE_PATH to their node_modules. Run node tests/reviewer.cjs, node tests/sql.cjs, deno test --allow-read=data tests/inventory_test.ts and deno check supabase/functions/clip-url/index.ts. To replay a saved inventory use --snapshot with a JSON object mapping keys to [bytes, unquoted ETag]. Set a low --ceiling to exercise rejection.


Run python3 tests/media_test.py for mapping, ceiling and media rejection tests. With playwright-core installed in the test dependency directory and Chrome installed, run node tests/browser.cjs ORIGINAL.mp4 FIXTURE1.mp4 FIXTURE2.mp4 FIXTURE3.mp4. Supply local files only. The isolated test simulates Supabase, plays each video muted, saves a ranking and verifies progress and order after reload.
