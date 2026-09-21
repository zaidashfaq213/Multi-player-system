# Milestone 2 — Club & Competition Engine (Days 9–16)

Status: **delivered for client review**. Every deliverable in the Milestone Schedule and every M2-tagged requirement in the SRS (REQ-03, REQ-04, REQ-05) is listed with where it lives and how it was verified.

## Deliverables (Milestone Schedule)

| Deliverable                        | Delivered                                                                                                                                                                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Club system                        | 26 clubs provisioned (seed), club browser with seats/position/points/champion badge and availability filter, club detail with 10 roster slots + history + all-time wins, join/leave flow, **capacity enforced in a row-locked transaction** (11th join → `409 CLUB_FULL`, verified under concurrency), roster validation (one active seat per player per competition — partial unique index + explicit check) |
| Team structure                     | 10-player roster per club per competition (capacity is a setting, per-competition override), captain/player roles (captain assignment promotes to Club Admin and marks the seat), roster lock at activation or `rosterLockAt`, transfer rules (admin transfer before lock, wallet untouched, audited) |
| Competition engine                 | Create (draft) → open → active → completed / voided with actor + reason on every transition; entry fee, platform fee % (basis points), guaranteed base pool; formats round robin (1 or 2 legs, optional round cap) and knockout (alphabetical or random seeding, byes); field locks per status and once entries exist |
| Entry & participation flow         | Pick club → confirm (fee, platform share, pool share, wallet after) → **atomic** debit + seat in one DB transaction with the balance check under `FOR UPDATE`; idempotency key on join (replay returns the same entry, no second debit); entry confirmation with TXN reference |
| Fixture generation                 | Auto-generated on activation: circle-method round robin (26 clubs → 25 rounds × 13 matches, verified every pair once), knockout bracket with byes auto-advanced, round scheduling from `startsAt` + `roundIntervalMinutes`, admin manual adjustment of scheduled fixtures, next-knockout-round builder ready for M3 |
| Web UI — club & competition screens| `/clubs`, `/clubs/[letter]`, `/competitions`, `/competitions/[slug]` (entry flow, fee transparency card, standings, fixtures, key dates), `/wallet`, dashboard "your clubs", `/players/[username]`; admin `/admin/competitions` (list · new · detail with controls, seats, fixtures editor, transfer, participants, status history, edit form with locks), `/admin/clubs` (capacity grid + captain/colour/description), `/admin/settings`, wallet credit action on `/admin/users` — all responsive, light + dark |

## SRS coverage

| Req    | Requirement                                          | Status | Evidence                                                                                                     |
| ------ | ---------------------------------------------------- | :----: | ------------------------------------------------------------------------------------------------------------ |
| R03.1  | Exactly 26 clubs as records; admin can add more      |   ✅   | Seed + `POST /admin/clubs`                                                                                     |
| R03.2  | Club fields incl. badge colour, season stats         |   ✅   | `clubs` table + `competition_clubs` per-season stats                                                           |
| R03.3  | Capacity 10, admin-configurable, 11th join → 409     |   ✅   | `platform_settings` + `competitions.roster_capacity`; `entries.join` locks `competition_clubs` row; test "6 race for 3 seats → exactly 3" |
| R03.4  | Public browser: crest, position, points, seats, champion; alphabetical; filter | ✅ | `/clubs`, `?available=1`                                                                     |
| R03.5  | Club detail: standing, 10 slots, history, wins       |   ✅   | `/clubs/[letter]`                                                                                              |
| R03.6  | Join: select → confirm fee → atomic debit → seat; one club per competition; no switch after lock | ✅ | `entries.join` (single `$transaction`), unique index `roster_one_active_club_per_competition` |
| R03.7  | Roster lock time; no joins/transfers/leaves after    |   ✅   | `isRosterLocked` = status ≠ open OR `rosterLockAt` passed; enforced in join/leave/transfer/remove             |
| R03.8  | Champion marker + history                            |   ✅   | `completeCompetition` sets `winnerClubId` + `isChampion`; badge on club list/detail/standings; `history` on club page |
| R04.1  | 10 seats; min-to-start configurable; partial rosters only if admin permits | ✅ | Activation refuses below-minimum clubs unless `allowPartialRosters` (verified)                    |
| R04.2  | Roster view public; emails admin-only                |   ✅   | `RosterSlot.member.email` only for Platform Admin                                                              |
| R04.3  | Admin transfer before lock, audited, wallet untouched|   ✅   | `POST /admin/competitions/{id}/transfer`; verified TXN reference preserved                                     |
| R04.4  | Leave before lock → refund with linked TXN; none after | ✅  | `entries.leave` → `ledger.reverseEntryFee` (`reversesId`); after lock → `409 COMPETITION_ROSTER_LOCKED`        |
| R04.5  | Void → every fee reversed, one ledger entry each     |   ✅   | `voidCompetition`; verified 11 `void_reversal` rows, pools back to 0                                           |
| R05.1  | Round robin + knockout; format fixed after entry opens | ✅  | Engine + `update()` lock                                                                                       |
| R05.2  | Competition fields                                   |   ✅   | Schema + admin form                                                                                            |
| R05.3  | Fee per player; platform fee %; remainder to pool; all visible before entry | ✅ | `FeeCard` + confirm dialog show fee / platform share / pool share / current & max pool          |
| R05.4  | Fixtures auto-generated on activation; admin adjust before round; public once generated | ✅ | `activateCompetition`; `PATCH …/fixtures/{matchId}`; `/competitions/{slug}/fixtures`          |
| R05.5  | Draft → Open → Active → Completed / Voided, logged with timestamp + actor | ✅ | `competition_status_events` + audit rows                                                        |
| R05.6  | Multiple simultaneous competitions, one club per competition each, isolated | ✅ | All queries scoped by `competitionId`; pool account per competition                            |
| R05.7  | Winner: RR most points / KO final; configurable tie-breaks | ✅ | `rankStandings` (total_points → head_to_head → highest_individual → alphabetical), unit-tested            |
| R05.8  | Prize settlement                                     |   ⏳   | Milestone 4 (ledger + pool accounts are already in place)                                                      |
| R09.1–R09.4 (early) | Double-entry ledger, TXN ids, atomicity, idempotency | ✅ | `src/server/ledger/ledger.ts` — needed by the entry flow, so delivered now                        |
| R16.7  | Balance check inside the debit transaction; concurrent entries → exactly one debit | ✅ | `lockAndBalance` (`SELECT … FOR UPDATE`); concurrency test                                   |

Also delivered ahead of schedule because the entry flow needs them: basic wallet page + `GET /wallet`, `GET /wallet/history`, admin manual wallet credit/debit (audited, idempotent) so paid competitions can be tested before the payment gateway module is commissioned.

## Verification log (2026-09-19)

- `npm run lint`, `npm run typecheck`, `npm run build` — clean (47 routes).
- `API_BASE_URL=… npm test` — **44/44** (31 unit incl. 12 engine tests; 13 live API incl. the M2 flow) against the production build.
- Scripted walkthrough (18 steps): draft hidden from players → open enrols 26 clubs (260 seats, max pool computed) → join without funds 402 → admin credit idempotent → join with idempotency key replays without second debit → second club 409 → 10 joins then 11th `CLUB_FULL` → club list 10/10 and hidden by availability filter → leave refunds (+1000, linked) → fee breakdown 50000 + 11×900 → transfer into full club 409, transfer into open club keeps TXN → fee edit locked once entered → activation refused below minimum, allowed with `allowPartialRosters` → fixtures generated, roster locked → void reverses all 11 fees, pool balances 0.
- Pages: all 17 public/player/admin routes return 200 with data; dark + light screenshots reviewed.

## Notes for the client

- **Confirmations due by Day 8 (Milestone Schedule):** competition format for Season 01 (round robin is configured by default), fixture format (rounds per week — the schedule uses `roundIntervalMinutes`), and prize distribution rules (needed for M4 settlement). The engine supports both formats already; these choices are configuration.
- **Byes:** in round robin with an odd number of participating clubs each club rests once per cycle (no fixture row); in knockout a bye advances the higher seed automatically.
- **Voiding an active competition** also reverses fees (the SRS only mandates this before start; we apply the safer rule and log the reason).
- **Wallet funding** until the payments module: Platform Admin → Users → "Credit / debit wallet" (audited, appears as an *adjustment* on the player's ledger).

## Next: Milestone 3 (Days 17–24)

Socket.IO real-time layer with Redis adapter, match rooms (waiting → countdown → active → completed), readiness + presence + reconnection, server-authoritative scoring for the Knowledge Battle (questions table already seeded-ready), live club score aggregation, match completion → `recomputeStandings` + knockout next round (both already implemented in the engine). Client must confirm by Day 16: game mechanic details (questions per round, seconds per question), scoring inputs, tie-break rules.
