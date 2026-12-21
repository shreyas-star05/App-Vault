# App Vault

An Android app that puts groups of apps away (Android's own *archive*, so logins stay) and brings them back with one
button, and shows every app on the phone sorted by type and by how often it's used.

- **Vault:** 77 popular Indian apps in 8 groups, plus any app you add. Raised means on the phone, pressed in means put away.
- **All apps:** similar apps together, most used first, with your own groups.
- **No internet permission.** Usage access is optional and what it shows never leaves the phone.
- Needs Android 15 or newer.

`./build.sh` builds it. `python3 test/ui.py <chrome>` checks the screens on a pretend phone; every push also runs the
real app on an Android 15 emulator (`test/emulator.py`). The signing key is kept outside this repo.

Font: Onest, SIL Open Font License 1.1.
