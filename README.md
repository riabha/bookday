<img src="design/icon.png" width="130" align="right" alt="BookDay icon">

# BookDay

**Your books and your day.** A calm home screen for a jailbroken Kindle.

BookDay runs directly on the Kindle. Your books open in the Kindle's own viewer, and BookDay comes back when you close them. It is new, so expect small problems.

![Home, drop-down menu, Books, Apps, Today and Settings](design/screens.png)

## What it does

- **Home:** clock, weather, the book you are reading and your last books
- **Books:** everything in your Kindle library as covers or a list, with a page slider, search, sorting, favourites and finished books
- **Apps:** Calendar, Weather, To do, Highlights, My reading, Calculator, and links to the Kindle Store, browser and settings
- **Today:** weather, reading time, a daily goal, days in a row and a line from your own highlights
- **Lock screens:** Calendar, Today, Weather week, Highlight, My reading, Mountains, Moon, To do, or a different one each day
- **Drop-down menu:** tap or swipe down at the top for light, Wi-Fi, sleep, clean screen, search, lock screen, Kindle settings and exit
- **Full screen:** Amazon's bar is hidden in BookDay, and can be turned back on
- **Settings:** Wi-Fi, display and light, lock screen, home page, reading, date, time and city, battery and storage, system and updates, help

## Installing

[Step-by-step guide](docs/INSTALL.md), from an ordinary Kindle to BookDay.

## Good to know

- Reading time is counted only for books opened from BookDay.
- The lock screen is a still picture. BookDay redraws it while it is open, so it does not show a clock.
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
