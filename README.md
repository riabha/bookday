# BookDay

**Your books and your day.** A calm home screen for a jailbroken Kindle.

BookDay is a KOReader add-on. It is new, so expect small problems.

| Home | Books | Today |
|---|---|---|
| ![Home page](design/home.png) | ![Books page](design/books.png) | ![Today page](design/today.png) |

## 14 screens

Each one works as a screen saver or as a desk dashboard.

![All fourteen screens](design/all-screens.png)

Mountains, City, River, Big clock, Analog clock, Time in words, Weather, Sun and moon, Month, World clock, Year in dots, Big date, My book and My shelf. Or let BookDay show a different one each day.

## What it does

- Kindle books open in the Kindle's own viewer. EPUB copies open in KOReader.
- Time and weather are fetched online, by themselves or when you ask
- Can wake the sleeping Kindle every 15 minutes to 3 hours to correct a clock (new, please report problems)
- Celsius or Fahrenheit, 12-hour or 24-hour clock, any city
- Optional prayer times and Hijri date, off by default
- Updates over Wi-Fi, installed only when you choose, with a way back

## Installing

[Step-by-step guide](docs/INSTALL.md), from an ordinary Kindle to BookDay.

## Planned

- Events and tasks from Google Calendar (read only)
- Your own cities on the world clock
- Highlights, and your own pictures as screen savers

## Good to know

- BookDay's screen saver shows while BookDay or KOReader is open. In the Kindle's own viewer, the Kindle shows its own.
- Designed for the Kindle Paperwhite 3 (7th generation), 1072 x 1448. Other sizes are scaled but untested.

## Privacy

Your city and other settings stay on the Kindle. Your city's position is sent to Open-Meteo to get the weather, and nothing else is sent.

## Without KOReader (test version)

From 1.2.0, **Settings, General, Without KOReader** sets up a BookDay that runs directly on a jailbroken Kindle. Books open without closing anything first, and BookDay comes back when a book is closed. It is an early test: it has the clock, weather, bookshelf and lock picture, and the other pages follow if it works well.

- The page is plain HTML and JavaScript in `bookday.koplugin/native/app`, shown by the Kindle's own web view.
- `native-src/bookdayd.c` is a small helper. It listens only on the Kindle itself, opens books, watches for a book closing and draws the lock picture. Build it with `native-src/build.sh`.
- None of Amazon's files are replaced. `remove.sh` takes BookDay's own copy off again.
- The app settings file follows the one in [KindleForge](https://github.com/KindleTweaks/KindleForge), and the [Penguins Kindle Wiki](https://github.com/penguins184/Penguins-Kindle-Wiki) explains how such apps work.
