# Stream audit — 2026-12-14 (paused, partial)

Full-catalogue audit was started locally and **paused at 3,000 / 21,121
sources (14.2%)** to avoid flooding the owner with per-domain network
approval cards. It was NOT completed; do not read these numbers as
full-catalogue totals.

## Completed portion (3,000 sources, 77 countries)

| Status | Count |
|---|---:|
| reachable | 241 |
| timeout | 2,449 |
| network_error | 216 |
| http_error | 85 |
| invalid_response | 9 |

- Valid HLS/DASH manifests: 239
- Channels with at least one reachable source in the tested portion: 221
- Earlier Pakistan sample (50 sources): 4 reachable, 39 timeout,
  4 http_error, 3 network_error.

Most failures are third-party hosts timing out from this network
(geo-blocking / dead origins / slow CDNs). Code cannot revive a dead
third-party stream; the app's job is fast failover to the next source,
which the player now does with source switching + retry.

## Resume (owner-run, no approval flood)

```bash
node scripts/audit-streams.mjs --confirm-network --resume \
  --concurrency 12 --delay-ms 50 --timeout-ms 6000
```

Or GitHub → Actions → "Live stream source audit" → Run workflow
(confirm_network=true). Checkpoint/report files live in
`reports/stream-audit/` (gitignored, origins only, no playback URLs).
