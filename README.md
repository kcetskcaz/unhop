# Unhop

Unhop is a Windows app for people who own too many Steam games and keep switching between them. You pick one main game and one cozy game. When you stop playing, you write down what you'll do next, and that note is the first thing you see when you come back.

![The Playing page, with a main game, a cozy game and the next step for each](docs/playing.png)

*The playtime and notes in this picture are made up.*

## What it does

The Playing page has your two games, the next step in each, and roughly how far through you are.

Unhop notices when a Steam game opens and closes. It logs the session and asks for a note afterward. If you open something other than your two games, it reminds you what you were about to do in your main one.

The other pages:

- Journal has every note you've written, by game or by date, with a search.
- Library has your Steam games and any you add by hand. Its Backlog tab is a list of what to play later, in your order.
- Releases tracks upcoming games and works out whether you'd finish your main game before they come out.
- Stats has your focus score, how often you hop between main games, and what you tend to finish.

## Getting started

You need Windows, with Steam installed and signed in.

Download the latest `Unhop-Setup` exe from [Releases](https://github.com/kcetskcaz/unhop/releases) and run it. It adds Unhop to the Start menu. To update, run the newer one. You can uninstall Unhop from Windows Settings, and your notes stay on your PC.

To run it from the code, install [Node.js](https://nodejs.org) and then:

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

Everything is saved on your PC in `%APPDATA%\Unhop\unhop.json`, with the previous save beside it in `unhop.json.bak`. If you pick a backup folder in Settings, Unhop also keeps the last 30 days there.

Unhop reads Steam's own files and never writes to them. It goes online for:

- release dates, cover art, tag names and achievement percentages, from Steam. It sends your search words or a game's id.
- completion times from IGDB, if you connect it. Windows encrypts your codes before they're saved.
- its two typefaces, from Google Fonts.

## Working on it

Unhop is plain JavaScript on Electron.

| Where | What's there |
| --- | --- |
| `main.js` | The window, tray, notifications, saving and backups |
| `preload.js` | The short list of things the pages can ask `main.js` to do |
| `lib/` | Reading Steam's files, deciding what counts as a session, store and IGDB lookups |
| `ui/` | The pages, and the sums behind them (focus, hops, finish dates, suggestions) |
| `test/` | The tests |
| `tools/` | Draws the icon, puts it in the `.exe`, and makes the setup |

`npm test` checks the rules and takes about a second. `npm run test:all` also opens the real app off screen and clicks through every page, which takes about three minutes. It uses throwaway saves, but it needs Steam and a library with some games in it. To run only some of it, name the parts:

```
npm run test:all -- extras fixes
```

GitHub runs `npm test` on every push. It has no Steam, so run `test:all` on your own PC before a release.

Some things that are hard to tell from the code:

- Unhop checks which Steam game is running every 3 seconds. It gets anything it missed from Steam's log, and falls back on Steam's playtime totals.
- Story progress comes from achievements. If it can't tell which one means you finished the story, Unhop goes by hours.
- Cozy games, and games with no real ending, are guesses from Steam's player tags. You can overrule them in the app.
- HowLongToBeat has no official API and blocks automated lookups, so Unhop only links to it.
- Games you add by hand have negative ids.

## Making a release

1. In GitHub Desktop, open History, right-click the commit and choose Create Tag. Name it with a `v` and three numbers, like `v0.3.0`.
2. Click Push origin.
3. GitHub builds Unhop, checks that it opens and saves the setup exe and a zip as a draft on the repo's Releases page. Read it over there and publish it when you're happy with it.

The release gets its version number from the tag, so you don't need to change `package.json` first. Builds you make yourself still use the number in `package.json`.
