# BookDay: handover for Claude (any account)

Read this first. Claude Code loads it by itself when opened in this folder.
Written 1 January 2027 from version **1.12.1** (commit `08c3d21`). If it disagrees with the code, trust the code and fix this file.

## What this is

BookDay is a home screen for a jailbroken Kindle: library, apps, reading stats, lock screens and a dashboard. Books still open in Amazon's own reader.

- GitHub: https://github.com/riabha/bookday (public, branch `main`)
- Made for the Kindle Paperwhite 3, 1072 x 1448, tested on firmware 5.16.2.1.1
- Features and credits: `README.md`. Installing on a new Kindle: `docs/INSTALL.md`
- The jailbreak is a separate project by other people. It is not part of this repository.

## Starting a session

1. Run `git status` and `git pull --ff-only`, so you work on the newest version.
2. Compare `kindle/version.txt` with the version above.
3. Read "To do" and "Work log" at the end of this file.
4. At the end of the session, update both.

## Files

| Path | What it is |
|---|---|
| `kindle/` | Everything that goes to `/mnt/us/bookday` on the Kindle |
| `kindle/app/app.js` | Main page: state, books, weather, pages, settings, drop-down menu |
| `kindle/app/screens.js` | Lock screens, dashboards and the Home banner, drawn on a canvas |
| `kindle/app/extras.js` | Notes, My words, World clock, Timer, Converter, 2048, random book |
| `kindle/app/style.js` | The real layout. `style.css` only loads the fonts |
| `kindle/app/sindhi.js` | Joins Sindhi, Urdu and Arabic letters. Generated, do not edit by hand |
| `kindle/app/config.xml` | Kindle app settings and permissions |
| `kindle/BookDay.sh` | The icon in the Kindle library. It runs `start.sh` |
| `kindle/start.sh` | Copies files into place, registers the app, starts the helper, shows the page |
| `kindle/update.sh` | Update over Wi-Fi from `release/` on GitHub |
| `kindle/remove.sh` | Uninstall |
| `kindle/bookdayd`, `kindle/fbink` | Built programs for the Kindle. `fbink` is made by others (GPL) |
| `native-src/bookdayd.c` | Source of the helper |
| `native-src/fullscreen.h` | Hides Amazon's bar, covers the screen while locking, copies the screen |
| `native-src/stb_image.h` | Picture library made by others |
| `release/` | Built downloads. Made by `make-release.sh`, never edited by hand |

## How it works

1. `start.sh` copies `app/` to `/var/local/mesquite/bookday` and the programs to `/var/local/bookday`.
2. It writes `data.js`, which is why `index.html` loads a file that is not in this repository.
3. It registers `com.bookday.app` in `/var/local/appreg.db` and opens it in the Kindle's web view, `mesquite`.
4. The page talks to the helper, `bookdayd`, at `http://127.0.0.1:8127/`.

The helper is a guard with three parts that it restarts when they stop: one answers the page, one handles the lock screen, one handles full screen. Page requests are handled in `answer()` and saved data in `keep()`. The helper talks to the Kindle with `lipc-get-prop` and `lipc-set-prop`.

Files the app makes in `/mnt/us/bookday`:

- `settings.json`: all settings, including notes and to-do
- `reading.txt`: reading time
- `opened.txt`: opened books
- `lock-d<day>.png`: lock pictures
- `report.txt`: the log. **Ask for this first when something goes wrong on the Kindle.**

## Rules that are easy to break

- **Pushing `release/` to `main` publishes it.** Every Kindle that checks for updates gets it. Ask the user before every push.
- **JavaScript must be ES5.** No `let`, `const`, arrow functions, template strings, promises or `fetch`. The Kindle's web view is old.
- **Sizes in `style.js` use `u`**, one hundredth of the page width. `app.js` turns them into whole pixels.
- **Internet requests go through the helper** (`net()` in `app.js`). If the page asks by itself while Wi-Fi is returning, the Kindle opens its Wi-Fi list. New addresses must be added to the list in `fetch()` in `bookdayd.c`.
- **Put a time limit on Kindle commands.** Use `run()` in `bookdayd.c`. Slow requests belong in the `slow` list in `answer()`.
- **Do not use `preventScreenSaver`** to stay awake. It makes the Kindle ignore its power button.
- **Do not start the app twice in a row.** The Kindle then shows an error. `come_back()` is the one place that returns to BookDay by itself.
- **Leave the page before closing it** in an update, or the Kindle shows an error. See `start.sh`.
- **Shell scripts need Linux (LF) line endings.** This copy has `core.autocrlf=false`. On another Windows computer, clone with `git clone -c core.autocrlf=false https://github.com/riabha/bookday`.
- **Do not replace Amazon's files.** The README promises this.
- **The repository is public.** Never add personal details, city, passwords, calendar links or books.
- Text in the app is short, plain British English.

## Making a new version

Run these in Git Bash from this folder.

1. Make the change in `kindle/` or `native-src/`.
2. If a `.c` or `.h` file changed, build the helper: `sh native-src/build.sh`. It needs `pip install ziglang` and a working `python3`.
3. Check the JavaScript: `for f in kindle/app/*.js; do node --check "$f"; done`. This finds mistakes in syntax, but not code that is too new for ES5.
4. Raise the number in `kindle/version.txt`. Kindles ignore an update without a higher number.
5. Run `sh make-release.sh`. It needs `zip`.
6. Test on the real Kindle: copy the two folders inside `release/BookDay-Kindle.zip` to it by USB, eject, and tap BookDay.
7. Commit as `1.12.2: what changed`. Push only when the user agrees.

There are no automated tests.

On the computer where this was written, `node`, `zip`, `tar` and `fonttools` were present. `ziglang` and the GitHub tool `gh` were not. The build steps have not been tried there yet.

## To do

Planned in the README:

- [ ] Events and tasks from Google Calendar, read only
- [ ] Your own pictures as lock screens

Suggested by Claude on 1 January 2027, not yet agreed:

- [ ] `update.sh`: keep a backup and go back to it if an update fails
- [ ] `update.sh`: signed updates. The checksum comes from the same place as the download, so it only finds damaged files
- [ ] `remove.sh`: also remove the library icon and the `bookday` folder, and turn Amazon's lock screen back on at once
- [ ] Add simple automated tests
- [ ] Support other screen sizes. 1072 x 1448 is fixed in several places

## Work log

Newest first: date, what changed, what is unfinished.

- **1 January 2027:** Fresh copy made from GitHub at 1.12.1. This file added. No app code changed.
