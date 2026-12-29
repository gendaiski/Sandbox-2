# GleamOS developer setup

A one-command setup for working on [GleamOS](https://github.com/Spidermonkey1234/gleam-os) (a Debian 13 Wayland desktop):
install the toolchain, fetch the source, build its native C programs, run checks, and assemble a staging folder.

```bash
./setup.sh all                          # deps -> fetch -> build -> check -> stage
./setup.sh all --dir ~/src/gleam-os     # choose where the repository lives (default ~/gleam-os)
```

| Step | What it does | Changes outside its own folders? |
| --- | --- | --- |
| `deps` | `apt-get install build-essential pkg-config libgtk-3-dev shellcheck git file` (add `--wayland` for the Wayland/EGL/mpv headers) | Installs packages (needs root or sudo) |
| `fetch` | Shallow clone, or fast-forward an existing clone. Refuses a folder that is not this repository | No |
| `build` | Copies `src/` to `~/gleam-os-work/build` and runs the repository's own `make` | No |
| `check` | Shell syntax and shellcheck (errors only) on every script, CRLF line endings, the repo's own `GDK_BACKEND` rule, version consistency, `visudo` on the sudoers drop-in, linkage of every built binary | No |
| `stage` | Builds a root-file-system overlay in `~/gleam-os-work/stage` (binaries in `usr/libexec/cutefish-compat`, sudoers files `0440`) | No. It refuses to stage into `/` |
| `clean` | Deletes the work folder | Only the work folder |

`./setup.sh --help` lists the options. The scripts never edit your system settings and never install the overlay for you.

## What was verified

Run on Ubuntu 24.04 x86_64 against commit `e60b214` (GleamOS 1.2.4): 8 of 8 native programs from the repository's Makefile build with
0 compiler warnings and link cleanly; 15 checks pass, 1 is skipped on purpose; the staged overlay has 67 files.

## What this cannot do, and why

- **Not run: the programs themselves.** The GTK apps need a display and `gleamd` is a daemon that grabs the keyboard, so `check`
  only verifies they build and link. Try them on a GleamOS desktop.
- **Three programs are not built:** `cf-spotlight-ui`, `gleam-wallpaper-daemon`, `gleam-wallpaper-ui`. They need the compositor
  protocol files `protocols/cutefish-*.xml`, which the public repository does not contain. `./setup.sh build --wayland` builds them
  if you put those files in `<repo>/protocols/`.
- **The ISO cannot be built from the repository.** `scripts/*.sh` are hard-wired to the author's private tree
  (`/mnt/d/cutefish-flow/iso`, `/root/trixie-builder`), and the `iso/`, `protocols/` and `updates/` folders they use are not published.
  Building an ISO needs those folders from the author.
- **Not tested: booting.** No ISO was downloaded or booted here.

## Install GleamOS on a PC (from the project's README, not tested here)

1. Download `gleam-os-1.2.4-amd64.iso` from the project's releases page.
2. Put it on a [Ventoy](https://www.ventoy.net/) USB drive, or flash it with Rufus or balenaEtcher.
3. Boot from USB. Try the live desktop, or run **Install GleamOS** (clean install or dual boot beside Windows).
4. After installing, run `gleam doctor --fix`, then open **Gleam Updater** for updates.

To try it without hardware, a VM such as QEMU or VirtualBox with 2 GB RAM and UEFI should work. That is a suggestion, not something checked here.

## Things noticed in the repository (for the author)

- Source banners and the daemon log line still say 1.2.3 while `system/etc/gleam/version` says 1.2.4.
- The README lists `src/gleam-clip-ui.c`, which is not in the repository, and `verify-release.sh` treats `gleam-clip-ui` as retired.
- The Makefile builds 8 of the 11 programs the release scripts expect.

This setup is separate from GleamOS, which is MIT licensed; nothing in the repository was modified.
