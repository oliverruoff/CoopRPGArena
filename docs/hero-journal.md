# Hero journal

Open **Settings → Token** in any lobby or during a match, including raids. You can play immediately as a guest. The browser remembers an entered name in a cookie for one year. To keep your progress, choose **Create profile & get token** before leaving. In co-op you can also get there via **Journal → Profile**.

The browser remembers a private profile token for this site. Use **Show token** or **Copy** and keep a copy somewhere private. Anyone with the token can use the profile. An existing journal recovery key still works.

The profile keeps your display name, co-op journal, PvP wins, named PvP and raid builds, their hotkeys and game settings. Creating a profile copies your local builds. Older journals also import builds from the browser that remembers their key on first sign-in. Sign out in the lobby to restore the guest library and settings on that device. Raids do not use co-op mastery talents or advance the co-op journal.

If the browser already remembers a different profile, a second key is kept in the current tab only. Copy that key before closing the tab so you can restore the second profile later.

To move devices, close the original lobby or sign out, then paste the token under **Token → Restore** on the same game server. Restoring replaces the current guest session. One profile can play in one session at a time. If you lose your connection during combat, reopen the same tab or choose **Rejoin as …** in the same browser profile and game mode. Your place stays available while others keep playing. The match closes 30 seconds after the last player disconnects.

Joining during a run puts you in spectator mode. When the party returns to the lobby after a wipe, choose **Join party** to claim a free seat. Up to six heroes can fight together. You can manage your journal in the lobby even while waiting for a seat.

## Mastery and feats

Each cleared wave earns one step toward the next rank. Every five clears raise your rank. Your journal tracks your highest cleared wave, bosses, class milestones, relic collection and ten feats.

Mastery points unlock after **1, 5 and 15 total wave clears**. Each talent costs one point, and each can be selected once. Click a selected talent to refund it. You can reassign all three points freely before starting a new run.

| Talent | Co-op bonus |
| --- | --- |
| Ironheart | +2% max health |
| Hawk's Eye | +1 percentage point of critical chance |
| Still Waters | −2% resource costs |
| Echo | +1 percentage point of cooldown reduction |
| Bastion | +2 armor |

In Endless Waves, each hero chooses three blessings per run. PvP and raids share saved builds and hotkeys. Raids require six spells and four attribute points. Mastery and blessings apply only to Endless Waves. Guests can earn and use mastery during their current session.

All classes run at 7 m/s in Suncrest Basin and 5 m/s elsewhere. Older profiles get their Windstep mastery point back on sign-in. Saved builds load without the retired Move Speed ranks. Spend those points again on your preferred attributes or spells and save the updated build.

## Relics

Relics are exclusive to **Endless Waves**. Chests appear after wave 1, every five waves starting at wave 3 (3, 8, 13, …), and after each boss wave. Each player gets two personal choices. If a level-up is pending, spend that point first. You can close the chest and reopen it using the relic button above your health bar until another drop replaces the offer.

You have one relic slot. Choosing a new item removes the previous bonus. Relics reach tier II at wave 5 and tier III at wave 10. Only your collection record carries over to the next run.

| Relic | Tier I / II / III |
| --- | --- |
| Ember Aegis | +6 / 9 / 12 armor and resistance |
| Moonfang | +2 / 3 / 4 auto-attack damage |
| Rift Prism | +4 / 6 / 8 percentage points of critical chance |
| Sun Dial | +3 / 4 / 5 percentage points of cooldown reduction |
| Gale Quill | +8 / 12 / 16% cast speed, offered to heroes with a learned cast-time ability |

## Hosting

Profiles are stored in SQLite. The server saves wave clears immediately, including for fallen party members still connected. Spectators receive no rewards. Chest choices and mastery changes also save immediately. If saving fails, the journal reports the problem and offers a retry.

- With a direct server launch, data defaults to `server/var/profiles.sqlite3`. Set `GAME_PROFILE_DB` to change the database path.
- Docker Compose mounts a named volume at `/data` on the backend. Development uses `arena-dev-profiles` and production uses `arena-profiles`. Preserve the production volume when updating. Removing it also removes the profiles.
- Automated tests use an in-memory profile database when `GAME_TEST_MODE=true`, unless `GAME_PROFILE_DB` is set explicitly. Keep test mode disabled for real matches.
- The server stores a digest of each recovery key alongside the journal. Send game traffic through HTTPS and secure WebSockets when hosting over a network. Keep the keys private and back up the profile database.

The tunable values live in [legacy.json](../server/app/game_data/legacy.json). The [server tests](../server/tests/test_legacy.py) cover persistence, awards, equipment, privacy and stat limits. The [browser tests](../client/tests/e2e/legacy.spec.ts) cover creating, recovering and playing with a profile.
