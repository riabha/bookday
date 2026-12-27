# Install from the start

From an ordinary Kindle to BookDay, in five parts. Every download below links to its official source, so you always get the current version.

**Tested on:** Kindle Paperwhite 3 (7th generation), firmware 5.16.1.1.1, December 2026. Other models may need a different jailbreak in part 3.

## Before you start

- Jailbreaking is done at your own risk. A mistake can leave a Kindle unusable, and Amazon may not support a modified device.
- Only do this on a Kindle you own.
- Back up the Kindle's `documents` folder to your computer.
- Charge the Kindle well and keep it signed in to your Amazon account.
- Do not factory reset it to fix a problem unless an experienced helper tells you to.
- You need a computer, a USB cable that carries data (many only charge), Wi-Fi, and [7-Zip](https://7-zip.org/) or similar.

## Part 1: Check your Kindle

1. On the Kindle, open Settings, then the menu, then Device Info. Note the model and firmware version.
2. Enter them in the [Jailbreak Wizard](https://kindlemodding.org/jailbreak-wizard.html). It tells you which jailbreak fits.
3. Read the [jailbreaking overview](https://kindlemodding.org/jailbreaking/).

If the wizard names WinterBreak, continue here. If it names another method, follow that guide and then go to part 4. WinterBreak does not work on firmware 5.18.1 or later.

## Part 2: Stop automatic updates

An update in the middle of the process can block the jailbreak. Filling the storage prevents this.

1. Turn on Airplane Mode and connect the Kindle by USB.
2. In the Kindle's main folder, delete any file named `update...bin` or `update.bin.tmp.partial`.
3. Fill the storage with [Kindle-Filler-Disk](https://github.com/bastianmarin/Kindle-Filler-Disk/), leaving 50 to 90 MB free. The [official guide](https://kindlemodding.org/jailbreaking/prevent-auto-update/) covers Windows, macOS, Linux and newer Kindles.

## Part 3: Jailbreak with WinterBreak

Official guide: [WinterBreak](https://kindlemodding.org/jailbreaking/WinterBreak/)

1. Download [WinterBreak.tar.gz](https://github.com/KindleModding/WinterBreak/releases/latest/download/WinterBreak.tar.gz) and extract it on the computer.
2. With Airplane Mode still on, restart the Kindle. Then connect it by USB.
3. Copy everything inside the extracted folder to the Kindle's main folder, including the hidden folder `.active_content_sandbox`. Replace files if asked.
4. Eject the Kindle and unplug it.
5. Open the Kindle Store and tap Yes to turn off Airplane Mode.
6. Tap the WinterBreak icon and wait about 30 seconds. Text appears and the screen restarts.
7. Connect by USB again. Delete any `update...bin` files first, then the `fill_disk` folder.

If the normal store opens instead, turn Airplane Mode back on and see Troubleshooting in the official guide.

## Part 4: Install KOReader

Official guide: [Getting KOReader](https://kindlemodding.org/jailbreaking/whats-next/getting-koreader/)

1. Restart the Kindle and check that Wi-Fi is on.
2. In the home screen search bar, enter `;kpm update` and wait for the home screen to return.
3. Enter `;kpm install koreader` and wait a few minutes.
4. Tap the new KOReader icon, or enter `;kpm launch koreader`.

## Part 5: Install BookDay

1. Exit KOReader and connect the Kindle by USB.
2. Download [bookday.zip](https://github.com/riabha/bookday/raw/main/release/bookday.zip) and extract it.
3. Copy the `bookday.koplugin` folder into `koreader/plugins` on the Kindle.
4. Optional: copy [BookDay.sh](https://github.com/riabha/bookday/raw/main/extras/BookDay.sh) into `documents` to get a BookDay item in the Kindle library.
5. Eject the Kindle and open KOReader. BookDay appears first.
6. Turn on Wi-Fi, open Settings in BookDay and choose your city. This also loads the weather and sets the correct time.

Later versions install over Wi-Fi: Settings, New version, Check.

If you use another home screen add-on, such as SimpleUI, turn it off first.

To remove BookDay, delete `koreader/plugins/bookday.koplugin`.

## Thanks to

- [KindleModding](https://kindlemodding.org/) for the guides, WinterBreak and the package manager
- [KOReader](https://github.com/koreader/koreader)
- [Kindle-Filler-Disk](https://github.com/bastianmarin/Kindle-Filler-Disk/)

These are separate projects with their own licences. BookDay is not connected to them or to Amazon.

BookDay also uses:

- [Open-Meteo](https://open-meteo.com/) for weather and city search
- [Gelasio](https://github.com/SorkinType/Gelasio), the font BookDay Serif is made from (SIL Open Font License)
