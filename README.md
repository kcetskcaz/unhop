# Unhop

Unhop is a Windows app for people who own too many Steam games and keep switching between them. You pick one main game and one cozy game. When you stop playing, you write down what you'll do next, and that note is the first thing you see when you come back.

![The Now page, with a main game, a cozy game and the next step for each](docs/now.png)

*The playtime and notes in this picture are made up.*

## What it does

- **Now** shows your two games, the next step in each, and roughly how far through you are.
- **Sessions** are logged for you. Unhop notices when a Steam game opens and closes, then asks for a note.
- **Reminders** show your next step when you open one of your two games. If you open something else, you get a nudge about your main game.
- **Journal** keeps every note, by game or by date, and you can search it.
- **Library** lists your Steam games, plus any you add by hand.
- **Releases** tracks upcoming games and works out whether you'd finish your main game before they arrive.
- **Stats** covers your focus score, how often you hop between main games, and what you tend to finish.

## Getting started

You need Windows, [Node.js](https://nodejs.org), and Steam installed and signed in.

```
npm install
npm start
```

To make a proper `Unhop.exe`:

```
npm run build
```

The build goes in `Apps\Unhop` in your user folder. If Unhop is running, quit it from the tray first, because closing the window only hides it. The version you had before is kept in `Apps\Unhop previous`.

Completion times are optional. They come from [IGDB](https://www.igdb.com), and you connect it in Settings with your own free Twitch developer codes.

## Your data

Everything is saved on your PC in `%APPDATA%\Unhop\unhop.json`, with the previous save beside it in `unhop.json.bak`. There is no Unhop account or server. In Settings you can pick a folder for backups, and Unhop keeps a copy there for each of the last 30 days.

Unhop reads Steam's own files and never writes to them. It does go online for a few things:

- Steam's store and public web service, for release dates, cover art, tag names and how common each achievement is. It sends your search words or a game's id.
- IGDB, for completion times, if you connect it. Windows encrypts your codes before they're saved.
- Google Fonts, for the two typefaces.

## Working on it

It's Electron and plain JavaScript, with no framework and no build step for the pages.

| Where | What's there |
| --- | --- |
| `main.js` | The window, tray, notifications, saving and backups |
| `preload.js` | The short list of things the pages can ask `main.js` to do |
| `lib/` | Reading Steam's files, deciding what counts as a session, store and IGDB lookups |
| `ui/` | The pages, and the sums behind them (focus, hops, finish dates, suggestions) |
| `test/` | The tests |
| `tools/` | Draws the icon and puts it in the `.exe` |

`npm test` checks the rules and takes about a second. `npm run test:all` also opens the real app off screen and clicks through every page, which takes about three minutes. It uses throwaway saves, but it does need Steam and a library with some games in it. To run only some of it, name the parts:

```
npm run test:all -- extras fixes
```

A few things that aren't obvious from the code:

- Sessions come from three places. Unhop checks which Steam game is running every 3 seconds, reads Steam's log for anything it missed, and falls back on Steam's playtime totals.
- Story progress is worked out from achievements. If it isn't clear which one means "finished the story", Unhop goes by hours instead.
- Cozy games, and games with no real ending, are guesses from Steam's player tags. You can overrule them in the app.
- HowLongToBeat has no official API and blocks automated lookups, so Unhop only links to it.
- Games you add by hand have negative ids.
