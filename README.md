# <img src="docs/logo.svg" width="36" alt="" align="absmiddle"> unhop

[![Tests](https://github.com/kcetskcaz/unhop/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/kcetskcaz/unhop/actions/workflows/tests.yml) [![Latest release](https://img.shields.io/github/v/release/kcetskcaz/unhop?label=release)](https://github.com/kcetskcaz/unhop/releases/latest) [![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

I kept hopping between games, then forgetting the story and starting over. It burned me out, and I never felt like I was making a dent in my backlog.

I made unhop to organize that backlog, keep me focused on a couple games at a time, and remind me what I was doing when one sits on the shelf for a couple weeks because...life happens.

![The Playing page with God of War as the main game and Coral Island as the cozy game](docs/playing.png)

It also has a journal, upcoming releases and stats.

<p>
  <a href="docs/journal.png"><img src="docs/journal.png" width="32%" alt="The journal, with notes on what I did and what to do next"></a>
  <a href="docs/backlog.png"><img src="docs/backlog.png" width="32%" alt="The backlog, with the next three games at the top"></a>
  <a href="docs/stats.png"><img src="docs/stats.png" width="32%" alt="The stats page, with a focus score for each week"></a>
</p>

## Install

You need Windows and Steam. Run the `Unhop-Setup` exe from [Releases](https://github.com/kcetskcaz/unhop/releases). It isn't signed, so Windows might warn you.

Updates are in Settings, under About. For completion times, connect [IGDB](https://www.igdb.com) in Settings with your own free Twitch developer codes.

## Your data

Notes are saved on your PC in `%APPDATA%\Unhop`. You can pick a backup folder in Settings.

Unhop never changes Steam's files. It goes online for Steam game info, IGDB if you connect it, and updates from GitHub, which you can turn off.

## Run it from the code

You need [Node.js](https://nodejs.org). Run `npm install`, then `npm start`.

- `npm run build` puts `Unhop.exe` in `Apps\Unhop` in your user folder. Quit Unhop from the tray first.
- `npm test` runs the quick tests.
- `npm run test:all` clicks through the real app in about three minutes. It needs Steam with some games, and doesn't touch your data.

## Make a release

1. Run `npm run test:all`.
2. In GitHub Desktop's History, right-click the commit, choose Create Tag and name it like `v0.3.0`.
3. Click Push origin. GitHub builds a draft release.
4. Check the draft and publish it.

Updates only work while this repo is public. If it moves, change `REPO` in `lib/update.js`.

## License

[MIT](LICENSE). The fonts in `ui/fonts` use the SIL Open Font License.
