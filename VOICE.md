# Final voice review

## Coordinated release after approval

The pilot sends no locale, reads every ranking phase and writes without a phase. The final client requires locale inventory and final-only inserts. Never run a rolling client/backend upgrade during active review.

1. Rehearse on an isolated Supabase project and private staging bucket with the staging site origin configured in CORS. Restore a test backup, run final.sql twice after schema.sql and rankings.sql, and rehearse rollback. Do not rerun initial schema scripts on existing installations. Verify a real authorized reviewer, rejected language, unapproved user, signed video seeking, save and reload. Verify glossary access independently.
2. Before scheduling, confirm account billing and other bucket usage, selected sources and browser compatibility. Archive the current Pages build, pilot configuration, Edge Function revision and database backup privately. Record counts by locale and max ranking ID. Keep pilot objects available through the rollback window. Prepare an isolated pilot fallback build from the previous release with the ranking query filtered to phase pilot and versioned script URLs. Ensure its function restricts pilot IDs, codes and reviewer languages before restoring access.
3. Announce a voice-only maintenance window. Hold automatic Pages publication, serve a maintenance page for clips.html, and verify it from a fresh session. Drain active work. Freeze cached clients with a maintenance clip-url returning 503 and revoke insert on public.clip_rankings from authenticated. Confirm cached clients cannot save. Keep the glossary live. If publication cannot be held, stop before changing the backend.
4. Apply supabase/final.sql in the SQL editor. Check the catalog constraint, pilot counts and final insert policy. Confirm read-only R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY configuration and existing JWT verification. Deploy with supabase functions deploy clip-url --project-ref PROJECT_REF from the approved revision. Check inventory, authorization and playback from a restricted preview. Workers cache inventory for three seconds and signed links last one hour.
5. Stage the matching static build and confirm updated JS is available before switching HTML. Restore insert with GRANT INSERT ON public.clip_rankings TO authenticated only after the final policy is verified. Run controlled checks with the approved build and restore Pages publishing. Require a hard reload for stale sessions. Monitor function errors, failed saves and final progress. Pause on any incorrect language exposure, count mismatch, playback regression or failed save.
6. For rollback, re-enter maintenance, freeze inserts and disable signing. Snapshot any new final rows. Apply supabase/rollback-final.sql only if final.sql committed. Restore the tested pilot fallback function and phase-filtered frontend together. Verify only pilot writes and reads in the client, restore insert as above and check the glossary. If the fallback is unavailable, keep voice review paused. Never drop phase or restore an old database over newer decisions. Reapply final.sql to resume the final rollout.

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
