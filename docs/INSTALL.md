# Install from the start

From an ordinary Kindle to BookDay, in four parts. Every download below links to its official source, so you always get the current version.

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

## Part 4: Install BookDay

1. Restart the Kindle, then connect it by USB.
2. Download [BookDay-Kindle.zip](https://github.com/riabha/bookday/raw/main/release/BookDay-Kindle.zip) and extract it.
3. Copy both folders inside, `bookday` and `documents`, to the Kindle's main folder. Choose to merge `documents` if asked. Your books stay.
4. Eject the Kindle and unplug it.
5. Tap BookDay in the Kindle library and wait up to 20 seconds. If you briefly see "Application error", keep waiting.
6. Turn on Wi-Fi, open Settings in BookDay and choose your city.

Later versions install over Wi-Fi: Settings, New version, Check. After restarting the Kindle, tap BookDay once to start it again.

To remove BookDay, run `sh /mnt/us/bookday/remove.sh` in a terminal app on the Kindle, then delete the `bookday` folder and `documents/BookDay.sh`.

## Thanks to

- [KindleModding](https://kindlemodding.org/) for the guides, WinterBreak and the package manager
- [KindleForge](https://github.com/KindleTweaks/KindleForge) and the [Penguins Kindle Wiki](https://github.com/penguins184/Penguins-Kindle-Wiki), which show how such apps work. The app settings file follows KindleForge.
- [Kindle-Filler-Disk](https://github.com/bastianmarin/Kindle-Filler-Disk/)

These are separate projects with their own licences. BookDay is not connected to them or to Amazon.

BookDay also uses:

- [Open-Meteo](https://open-meteo.com/) for weather and city search
- [FBInk](https://github.com/NiLuJe/FBInk) to draw the lock screen (GPL 3 or later, [licence text](licenses/GPL-3.0.txt), source at that link)
- [Gelasio](https://github.com/SorkinType/Gelasio), the font BookDay Serif is made from (SIL Open Font License)
