<h1 align="center">
  <img src="public/mark.svg" alt="" width="96" height="96"><br>
  Morse School
</h1>

Learn International Morse code by listening and sending. Morse School runs on a private home server and shares one learner’s progress across phones and computers.

![Morse School dashboard with the first lesson, quick practice and daily goal](docs/dashboard.jpg)

## Start practising

1. Open **Lesson 1** and play K and M. Listen for the entire rhythm. Tap a letter or type it, then copy pairs as the lesson progresses.
2. Copy at least 90% of the characters across ten prompts. Passing introduces one more character. The 40 lessons cover A–Z, 0–9 and five punctuation marks in [Koch course order](https://lcwo.net/). Repeat any passed lesson or review misses.
3. Start at 20 WPM character speed and 8 WPM effective speed. [Farnsworth spacing](https://morsecode.world/international/timing/farnsworth.html) gives you time between sounds. Shorten the gaps as recognition improves. Matching the two speeds gives standard timing.
4. Set a daily goal in **Settings**. Try 15 minutes a day and work towards 15 effective WPM. Start at a comfortable volume. Use **Test sound** before wearing headphones. On iOS 17 or later the app asks Safari to play in silent mode.

### Vibration

On phones with a supported browser, such as Chrome on Android, you can feel the dits and dahs as you listen or send. Vibration is on by default. Try **Settings → Sound and speed → Test sound** to feel K and M.

Speed tests and Survival don’t vibrate, so those scores come from listening alone.

Untick **Morse vibration on this device** to turn it off immediately. This choice stays in the current browser, including offline. The option only appears when the browser provides the Vibration API. iPhone browsers don’t. The phone’s vibration settings and hardware can affect what you feel.

### Practice

| Activity | How to use it |
| --- | --- |
| Listening | Copy singles or groups of up to five. Choose the course set, letters, numbers, punctuation, all characters or your own selection. Course drills start with K and M. Each new sound joins them after you finish its lesson with at least one answer, even if you need another attempt to pass. |
| Sending | Press and release the straight key on screen or use Space. Aim for a dah three times as long as a dit. The key measures holds, with a two-unit threshold. Use the separate dit and dah controls or the period and minus keys for assisted entry. Check each character yourself. Gaps between taps are ungraded. |
| Word copy and call signs | Type short words, longer words, phrases or simulated amateur radio call signs. Word copy uses your course characters, so it opens once you finish lesson 6. Choose Letters for the full list. |
| Weak characters | Revisit up to six recent trouble spots from sounds you have been taught or have copied before. A single weak character is paired with another familiar sound so you have to distinguish them by ear. Recent listening attempts carry more weight. Sending is tracked separately. |
| Endless | Pick any of the activities above and keep going until you tap **Finish**. Every 20 prompts are saved as you go, so those count towards your XP, streak and daily goal even if you close the app. Any later answers wait on the dashboard until you finish, resume or start another session. |
| Speed test | Copy five groups of five on one play. Enter spaces if useful. At 90% character accuracy the effective speed counts towards your best. The next test suggests 1 WPM above your best with that character set. Switching from K and M to the alphabet gives you a separate target. Progress also shows your overall best. |
| Survival | Three lives and up to 20 rounds. Groups get longer every four rounds. Each miss costs a life. Try to beat your personal best without replays. |
| Daily challenge | Ten signals using your course set at the start of the day. Score at least eight for a once-daily 50 XP bonus. |
| Reference | Hear each character, play your own text or decode dots and dashes. Use spaces between letters and a slash between words in Morse input. |

**Progress** shows your rank, streaks, time, achievements, accuracy by character and session history. An omitted letter is aligned with its neighbours so the rest of a word can still score. Each matching character earns 2 XP, a perfect session adds 10 and each first lesson pass adds 30. In Endless, each perfect set of 20 adds 10. A streak counts consecutive days with a completed session. Skipping every prompt doesn’t count. The calendar uses Europe/London by default. The daily goal counts time answering prompts in finished sessions, excluding pauses and feedback, capped at two minutes per prompt or ten minutes per speed test.

Normal sessions checkpoint each submitted answer in this browser. **Pause → Save and exit** lets you resume from the dashboard. Speed tests and Survival are uninterrupted attempts. Only completed session summaries and settings go into SQLite. An unfinished session stays on its device. Use one training tab at a time.

## Practise offline

Open the production app over **HTTPS** while you can reach your server. On iPhone, open the site in Safari, choose **Share → Add to Home Screen**, enable **Open as Web App** and tap **Add**. Open the icon while still connected. Check **Settings → Progress data** for **Ready for offline practice** on each device before heading out. See the [Unraid guide](docs/unraid.md#offline-access) for the private network setup.

You can now close and reopen the app, play sounds, finish lessons, unlock the next one and change settings without a connection. The offline indicator shows how many changes are waiting. Practice counts on the day you finish in the school’s time zone. Keep your device clock accurate.

Open the app again when the server is reachable. It syncs automatically while open. The server checks each attempt and awards each first pass and daily bonus once, so provisional XP can change if you practised on two devices. If settings conflict, **Settings** shows the differences and lets you choose which copy to keep. Leave the app open until the pending count clears.

Unsynced results live in this browser or installed app. Clearing site data, removing the app or losing browser storage can erase them. Sync before changing addresses, browsers or devices. **Export data** includes pending summaries for reference.

## Run from source

Requires Node.js 24.22.2+ and npm. The server defaults to loopback. No accounts, API keys, external audio files or microphone are needed.

```sh
npm ci
npm run build
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). The default database is `./data/school.sqlite`. For UI development run `npm run dev` in a second terminal with the server running. Vite proxies API calls to port 3000.

## Docker and Unraid

See [the Unraid guide](docs/unraid.md) for Compose Manager, building an unreleased branch, LAN access and backups. Default host port is 3092. **Use a trusted private network only.** Anyone who can reach the server can see the profile, submit attempts and change settings.

## Development and releases

Read [AGENTS.md](AGENTS.md). Run these checks from the project root.

```sh
npm ci
npm run check
npm test
npm run build
npm run test:browser
```

The production browser suite uses Chrome or Chromium. Set `CHROME_PATH` to its executable if needed. `bash scripts/ci-checks.sh` runs all checks including Compose validation, Docker build and a non-root restart smoke test. It also needs Git, Bash, Docker with Compose v2, curl and jq.

[Branch tests](.github/workflows/tests.yml) runs once per branch push. The canonical version is in [pyproject.toml](pyproject.toml). A maintainer-approved stable tag triggers [release admission](.github/workflows/publish.yml), which checks the tag, commit, main ancestry and version, tests the exact source and publishes full, minor and latest image tags to GHCR plus a GitHub release. Opening or merging a PR does not publish an image.
