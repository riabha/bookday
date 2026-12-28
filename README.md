<img src="design/icon.png" width="130" align="right" alt="BookDay icon">

# BookDay

**Your books and your day.** A calm home screen for a jailbroken Kindle.

BookDay runs directly on the Kindle. Your books open in the Kindle's own viewer, and BookDay comes back when you close them. It is new, so expect small problems.

![Home, drop-down menu, Books, Apps, Today and Settings](design/screens.png)

## What it does

- **Home:** clock, weather, the book you are reading and your last books
- **Books:** everything in your Kindle library as covers or a list, with a page slider, search, sorting, favourites and finished books
- **Apps:** Calendar, Weather, World clock, To do, Notes, Highlights, My words, My reading, Timer, Calculator, Converter, 2048, a random book, and links to the Kindle Store, browser and settings
- **Today:** weather, reading time, a daily goal, days in a row and a line from your own highlights
- **Lock screens:** fifteen choices, such as Calendar, Weather week, Highlight, City, River, Year in dots and To do. Tap one and save it.
- **Dashboard:** a screen that stays on, with clocks, a family board and all the lock screens
- **Drop-down menu:** tap or swipe down at the top for light, Wi-Fi, aeroplane mode, Amazon sync, sleep, clean screen, lock screen, Kindle settings and Amazon home
- **Full screen:** Amazon's bar is hidden in BookDay, and can be turned back on
- **Settings:** Wi-Fi, display and light, lock screen, dashboard, home page, reading, date, time and city, battery and storage, privacy, system and updates, help

## Start here

**New Kindle?** Follow the [step-by-step guide](docs/INSTALL.md): it takes an ordinary Kindle to BookDay in four parts, with every download linked to its official source.

**Already have BookDay?** Update over Wi-Fi: **Settings, System and updates, New version, Check**.

## Requirements

- A **jailbroken** Kindle. BookDay runs on top of the jailbreak and cannot work without it. The install guide links to the official [WinterBreak](https://github.com/KindleModding/WinterBreak) jailbreak and the [KindleModding Hotfix](https://github.com/KindleModding/Hotfix).
- Tested on a **Kindle Paperwhite 3 (7th generation), firmware 5.16.2.1.1**. Other models of the same screen size (1072 x 1448) may work; other sizes are untested.

## Good to know

- Reading time is counted only for books opened from BookDay.
- The lock screen is a still picture. BookDay draws the next days ahead and the Kindle can wake at midnight to change the date. Clocks are in the dashboard.
- BookDay lists KFX, AZW3, MOBI, PRC and PDF files in the `documents` folder. Send EPUB files with Amazon's Send to Kindle and they arrive in a format the Kindle can open.
- Made for the Kindle Paperwhite 3 (7th generation), 1072 x 1448. Other sizes are untested.

## How it works

- `kindle/app` is the page, plain HTML and JavaScript, shown by the Kindle's own web view.
- `native-src/bookdayd.c` is a small helper that only listens on the Kindle itself. Build it with `native-src/build.sh`.
- `native-src/fullscreen.h` hides Amazon's bar by changing BookDay's own window title. The idea comes from [this KPomo report](https://github.com/crizmo/KPomo/issues/3).
- While BookDay's lock screen is on, the Kindle's own lock screen part is switched off. Choosing Amazon's own, or restarting the Kindle, brings it back.
- None of Amazon's files are replaced.
- `make-release.sh` builds the downloads in `release`.

## Planned

- Events and tasks from Google Calendar (read only)
- Your own pictures as lock screens

## Privacy

Your city, reading time and other settings stay on the Kindle. Your city's position is sent to Open-Meteo to get the weather, and nothing else is sent.

## Credits

BookDay is by Riaz Bhanbhro and is **not** connected to Amazon. It stands on the work of others, each under its own licence:

- [WinterBreak](https://github.com/KindleModding/WinterBreak) and [Mesquito](https://github.com/KindleModding/Mesquito), the jailbreak BookDay runs on
- [KindleModding](https://kindlemodding.org/), for the guides, the Hotfix and the package manager
- [Kindle-Filler-Disk](https://github.com/bastianmarin/Kindle-Filler-Disk), used while jailbreaking
- [FBInk](https://github.com/NiLuJe/FBInk) (GPL-3.0-or-later), which draws the lock screen; see [docs/licenses/GPL-3.0.txt](docs/licenses/GPL-3.0.txt)
- [KindleForge](https://github.com/KindleTweaks/KindleForge) and the [Penguins Kindle Wiki](https://github.com/penguins184/Penguins-Kindle-Wiki), which show how such apps work
- [Open-Meteo](https://open-meteo.com/) for the weather and city search
- [Gelasio](https://github.com/SorkinType/Gelasio) (SIL Open Font License), the font BookDay Serif is made from

## Licence

BookDay's own code is under the [MIT licence](LICENSE).
