# Unhop

One main game, one cozy game, and a note about what to do next.

- `npm run build` makes `Apps\Unhop\Unhop.exe` in your user folder, outside OneDrive. Quit Unhop from the tray first. The version before it is kept in `Apps\Unhop previous`.
- `npm start` runs it straight from the source.
- `npm test` checks the rules, in a second. `npm run test:all` also runs the real app through every page with throwaway data, off screen, in about three minutes. Name suites to run only those: `npm run test:all -- extras fixes`.
- Changes are kept in Git. GitHub Desktop can open this folder to show them.

## How it works

- `lib/steam.js` reads the Steam client's own files: names, playtime, installed games and artwork. It never writes to them and needs no API key.
- `lib/sessions.js` decides what counts as a session. Every 3 seconds the app asks Windows which Steam game is running. Past sessions, and any played while Unhop was closed, come from Steam's own log of games opening and closing. Steam's playtime totals are the fallback. Demos count too, but stay out of the library.
- `lib/store.js` searches Steam's public store for release dates. It sends only your search words or a game's id.
- `lib/lengths.js` gets completion times from IGDB's official API, using your own free Twitch codes. They are encrypted by Windows in `igdb.key`. HowLongToBeat has no official API and blocks automated lookups, so the app only links to it.
- `ui/plan.js` works out the finish date from the hours a week you choose, and what each release would take. `ui/pace.js` estimates the date if your time gets split between games as usual.
- `lib/milestones.js` works out story progress from Steam achievements. It looks for one achievement that plainly means "finished the story", then counts the story-like achievements at least as common as it. Percentages come from Steam’s public web service, asked by game number only. If anything is unclear, the app uses hours.
- `ui/percent.js` turns that, or IGDB’s quick and thorough times, into the percentage and the time left. It also drops IGDB times that can’t be right.
- `tools/icons.js` draws the logo into `ui/unhop.ico`, and `tools/set-icon.ps1` puts it in the .exe during a build.
- `lib/family.js` works out which games only other people in your Steam family own, from Steam's licence list on this PC. If Steam changes that file, every game is shown.
- `lib/cozy.js` guesses which games are cozy from the player tags in Steam's own files.
- `ui/focus.js` works out the focus score, and `ui/suggest.js` picks what to play next from player tags.
- `ui/journal.js` is the Journal: a notebook per game, the timeline and note search.
- `ui/insights.js` works out the other stats: hops, follow-through, when you play, backlog trend and taste.
- `ui/tray.html` is the small panel you get by clicking the tray icon. It loads nothing from the web.
- `main.js` is the window, tray, notifications and saved data. `ui/` is everything you see.

Your notes are saved in `%APPDATA%\Unhop\unhop.json`, with the previous copy in `unhop.json.bak`.

- Games added by hand (Library, Up next, Add a game) are kept in `own` in your saved data with negative ids. `test/upnext.js` checks that feature.
