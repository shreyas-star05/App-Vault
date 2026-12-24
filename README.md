# App Vault

An Android app that puts groups of apps away (Android's own *archive*, so logins stay) and brings them back with one
button, and shows every app on the phone sorted by type and by how often it's used.

- **Vault:** 77 popular Indian apps in 8 groups, plus any app you add. Raised means on the phone, pressed in means put away.
- **All apps:** eight big folders on one screen; tap an app right inside its folder. The most-opened come first.
- **Widget:** the same eight folders on the home screen. Tap an icon to open the app, or the folder to see everything in it.
  Add it with the button at the top of All apps, or from the phone's widget list. It follows the phone's light or dark mode.
- **No internet and no usage-access permission.** Only apps opened from App Vault or its widget are counted.
- Needs Android 15 or newer.

`./build.sh` builds it. `python3 test/ui.py <chrome>` checks the screens on a pretend phone; every push also runs the
real app on an Android 15 emulator (`test/emulator.py`). The signing key is kept outside this repo.

Font: Onest, SIL Open Font License 1.1.
