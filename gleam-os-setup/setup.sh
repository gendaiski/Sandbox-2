#!/usr/bin/env bash
# GleamOS developer setup: toolchain -> source -> build -> checks -> staged install tree.
#
#   ./setup.sh all                 everything below, in order
#   ./setup.sh deps [--wayland]    install build tools (apt only; asks sudo once)
#   ./setup.sh fetch               clone or fast-forward Spidermonkey1234/gleam-os
#   ./setup.sh build               compile the native C binaries out of tree
#   ./setup.sh check               static and build checks (PASS / FAIL / SKIP)
#   ./setup.sh stage               assemble a root-file-system overlay in a staging folder
#   ./setup.sh clean               remove the build and staging folders
#
# Options (before or after the command), or environment variables:
#   --dir PATH     where the repository lives   (GLEAM_DIR,   default ~/gleam-os)
#   --work PATH    build + staging folder       (GLEAM_WORK,  default ~/gleam-os-work)
#   --repo URL     repository to clone          (GLEAM_REPO)
#
# Safe by design: nothing here writes to / or edits system settings. "deps" is the only step that
# installs packages. "stage" refuses to target / and only copies into the staging folder.
set -euo pipefail

REPO="${GLEAM_REPO:-https://github.com/Spidermonkey1234/gleam-os}"
DIR="${GLEAM_DIR:-$HOME/gleam-os}"
WORK="${GLEAM_WORK:-$HOME/gleam-os-work}"
WAYLAND=0
CMD=""

while (($#)); do
  case "$1" in
    --dir) DIR="${2:?--dir needs a path}"; shift 2 ;;
    --work) WORK="${2:?--work needs a path}"; shift 2 ;;
    --repo) REPO="${2:?--repo needs a URL}"; shift 2 ;;
    --wayland) WAYLAND=1; shift ;;
    -h|--help) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    all|deps|fetch|build|check|stage|clean) CMD="$1"; shift ;;
    *) echo "unknown argument: $1 (try --help)" >&2; exit 2 ;;
  esac
done
[[ -n "$CMD" ]] || { echo "usage: $0 {all|deps|fetch|build|check|stage|clean} [--dir P] [--work P] [--wayland]" >&2; exit 2; }

BUILD="$WORK/build"
STAGE="$WORK/stage"
FAILS=0; PASSES=0; SKIPS=0

say()  { printf '\n== %s\n' "$*"; }
pass() { printf '  [PASS] %s\n' "$*"; PASSES=$((PASSES + 1)); }
fail() { printf '  [FAIL] %s\n' "$*" >&2; FAILS=$((FAILS + 1)); }
skip() { printf '  [SKIP] %s\n' "$*"; SKIPS=$((SKIPS + 1)); }
have() { command -v "$1" >/dev/null 2>&1; }

# The binaries the repo's own Makefile builds, and the three it does not.
MAKE_BINS=(gleamd gleam-glass-ui gleam-store-ui gleam-update-ui gleam-webapps-ui gleam-boot-ui gleam-bench-ui gleam-welcome-ui)
WAYLAND_BINS=(cf-spotlight-ui gleam-wallpaper-daemon gleam-wallpaper-ui)

# ---------------------------------------------------------------------------------------------------
do_deps() {
  say "Build dependencies"
  local pkgs=(build-essential pkg-config libgtk-3-dev shellcheck git file)
  ((WAYLAND)) && pkgs+=(libwayland-dev wayland-protocols libegl-dev libgles-dev libmpv-dev)
  if ! have apt-get; then
    echo "This step needs apt (Debian, Ubuntu, GleamOS itself). Install the equivalents of:"
    echo "  ${pkgs[*]}"
    return 0
  fi
  local sudo=""
  if [[ $EUID -ne 0 ]]; then have sudo && sudo="sudo" || { echo "need root or sudo to install: ${pkgs[*]}" >&2; return 1; }; fi
  $sudo apt-get update -qq
  DEBIAN_FRONTEND=noninteractive $sudo apt-get install -y -qq "${pkgs[@]}"
  pass "installed: ${pkgs[*]}"
}

do_fetch() {
  say "Source: $REPO"
  have git || { echo "git is required" >&2; return 1; }
  if [[ -d "$DIR/.git" ]]; then
    local url; url="$(git -C "$DIR" config --get remote.origin.url || true)"
    case "${url,,}" in
      "${REPO,,}"|"${REPO,,}.git") ;;
      *) echo "$DIR is a git repository for '$url', not '$REPO'. Refusing to touch it." >&2; return 1 ;;
    esac
    git -C "$DIR" fetch --depth 1 origin
    git -C "$DIR" merge --ff-only FETCH_HEAD
  elif [[ -e "$DIR" ]]; then
    echo "$DIR exists and is not a git checkout. Refusing to overwrite it; pick another --dir." >&2; return 1
  else
    GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 "$REPO" "$DIR"
  fi
  pass "checkout at $(git -C "$DIR" rev-parse --short HEAD): $(git -C "$DIR" log -1 --format=%s | cut -c1-70)"
}

need_repo() { [[ -f "$DIR/src/Makefile" ]] || { echo "no GleamOS checkout at $DIR (run: $0 fetch --dir $DIR)" >&2; exit 1; }; }

do_build() {
  need_repo
  say "Build native binaries -> $BUILD"
  have pkg-config && pkg-config --exists gtk+-3.0 || { echo "GTK3 development files missing: run '$0 deps'" >&2; return 1; }
  rm -rf "$BUILD"; mkdir -p "$BUILD"
  cp -r "$DIR/src" "$BUILD/src"
  # Same flags as the repo's Makefile, plus -Werror=format-security would be stricter than upstream: not added.
  make -C "$BUILD/src" -j"$(nproc 2>/dev/null || echo 2)" >"$BUILD/make.log" 2>&1 || { tail -30 "$BUILD/make.log" >&2; fail "make failed (log: $BUILD/make.log)"; return 1; }
  local warn; warn="$(grep -c 'warning:' "$BUILD/make.log" || true)"
  for b in "${MAKE_BINS[@]}"; do
    [[ -x "$BUILD/src/$b" ]] && pass "built $b ($(stat -c %s "$BUILD/src/$b") bytes)" || fail "missing $b"
  done
  echo "  compiler warnings: $warn (see $BUILD/make.log)"
  if ((WAYLAND)); then try_wayland; else
    skip "${WAYLAND_BINS[*]}: need the compositor protocol XML files that are not in the public repo (see README)"
  fi
}

# Only attempted with --wayland, and only succeeds if the three protocol XML files are present next to the sources.
try_wayland() {
  local p="$DIR/protocols"
  if [[ ! -f "$p/cutefish-shell-v1.xml" ]]; then
    skip "${WAYLAND_BINS[*]}: $p/cutefish-*.xml not found (the repo does not ship them)"; return 0
  fi
  local o="$BUILD/wayland"; mkdir -p "$o"
  have wayland-scanner || { skip "wayland-scanner missing"; return 0; }
  local x
  for x in cutefish-shell-v1 cutefish-surface-blur-v1 cutefish-window-hints-v1; do
    wayland-scanner client-header "$p/$x.xml" "$o/$x-client-protocol.h"
    wayland-scanner private-code "$p/$x.xml" "$o/$x-client-protocol.c"
  done
  local xdg=/usr/share/wayland-protocols/stable/xdg-shell/xdg-shell.xml
  wayland-scanner client-header "$xdg" "$o/xdg-shell-client-protocol.h"
  wayland-scanner private-code "$xdg" "$o/xdg-shell-client-protocol.c"
  local gtk wl wp
  gtk="$(pkg-config --cflags --libs gtk+-3.0)"; wl="$(pkg-config --cflags --libs gtk+-3.0 wayland-client)"; wp="$(pkg-config --cflags --libs wayland-client wayland-egl egl glesv2 mpv)"
  # shellcheck disable=SC2086
  { cc -O2 -Wall -Wextra -I"$o" -o "$o/cf-spotlight-ui" "$DIR/src/cf-spotlight-ui.c" "$o/cutefish-surface-blur-v1-client-protocol.c" "$o/cutefish-window-hints-v1-client-protocol.c" $wl \
      && cc -O2 -Wall -Wextra -I"$o" -o "$o/gleam-wallpaper-daemon" "$DIR/src/gleam-wallpaper-daemon.c" "$o/xdg-shell-client-protocol.c" "$o/cutefish-shell-v1-client-protocol.c" $wp -lm \
      && cc -O2 -Wall -Wextra -I"$o" -o "$o/gleam-wallpaper-ui" "$DIR/src/gleam-wallpaper-ui.c" $gtk -lm; } \
    && pass "built ${WAYLAND_BINS[*]}" || fail "Wayland binaries failed to build"
}

# ---------------------------------------------------------------------------------------------------
do_check() {
  need_repo
  say "Checks on $DIR"

  # 1. shell scripts: syntax, then shellcheck at error level (the repo is the author's, so only real errors count)
  local f n=0 bad=0 sh_files=()
  while IFS= read -r f; do
    head -1 "$f" | grep -qE '^#!.*\b(ba)?sh\b' && sh_files+=("$f")
  done < <(find "$DIR/scripts" "$DIR/system/usr/bin" "$DIR/system/usr/libexec" "$DIR/system/usr/lib" "$DIR/system/etc" -type f 2>/dev/null)
  for f in "${sh_files[@]}"; do n=$((n + 1)); bash -n "$f" 2>/dev/null || { fail "syntax error: ${f#"$DIR"/}"; bad=1; }; done
  ((bad)) || pass "bash -n clean on $n shell scripts"
  if have shellcheck; then
    local sc_bad=0
    for f in "${sh_files[@]}"; do
      shellcheck -S error -s bash "$f" >/dev/null 2>&1 || { fail "shellcheck error: ${f#"$DIR"/}"; sc_bad=1; }
    done
    ((sc_bad)) || pass "shellcheck (errors only) clean on $n shell scripts"
  else skip "shellcheck not installed (run '$0 deps')"; fi

  # 2. line endings: CRLF in a script or config breaks it on Linux (the author builds on Windows/WSL)
  local crlf=()
  while IFS= read -r f; do grep -Iq . "$f" 2>/dev/null && grep -q $'\r' "$f" && crlf+=("${f#"$DIR"/}"); done < <(find "$DIR/system" "$DIR/scripts" "$DIR/src" -type f)
  ((${#crlf[@]} == 0)) && pass "no CRLF line endings in system/, scripts/, src/" || fail "CRLF line endings: ${crlf[*]}"

  # 3. the rule the repo's own release gate enforces: no forced GDK_BACKEND=wayland in C sources
  if grep -n 'setenv("GDK_BACKEND", "wayland"' "$DIR"/src/*.c >/dev/null 2>&1; then fail "forced GDK_BACKEND=wayland found in src/*.c"; else pass "no forced GDK_BACKEND=wayland in src/*.c"; fi

  # 4. version string consistency
  local v; v="$(tr -d '[:space:]' <"$DIR/system/etc/gleam/version")"
  if grep -q "v$v" "$DIR/README.md" && grep -q "$v" "$DIR/CHANGELOG.md"; then pass "version $v matches README and CHANGELOG"; else fail "version $v not found in README or CHANGELOG"; fi

  # 5. sudoers drop-ins must parse (a broken one can lock sudo out of a machine)
  local sd_bad=0 sd_n=0
  if have visudo; then
    for f in "$DIR"/system/etc/sudoers.d/*; do
      [[ -f "$f" ]] || continue; sd_n=$((sd_n + 1))
      visudo -cf "$f" >/dev/null 2>&1 || { fail "sudoers syntax: ${f#"$DIR"/}"; sd_bad=1; }
    done
    ((sd_bad)) || pass "visudo accepts $sd_n sudoers drop-in(s)"
  else skip "visudo not installed"; fi

  # 6. update signing key present and plausible
  if [[ -s "$DIR/system/etc/gleam/release-signing.pub" ]]; then pass "release-signing.pub present ($(wc -c <"$DIR/system/etc/gleam/release-signing.pub") bytes)"; else fail "release-signing.pub missing"; fi

  # 7. built binaries: ELF, and no missing shared libraries
  if [[ -d "$BUILD/src" ]]; then
    local b missing
    for b in "${MAKE_BINS[@]}"; do
      [[ -x "$BUILD/src/$b" ]] || { fail "not built: $b (run '$0 build')"; continue; }
      if have ldd; then
        missing="$(ldd "$BUILD/src/$b" 2>&1 | grep -c 'not found' || true)"
        ((missing == 0)) && pass "$b links cleanly" || fail "$b has $missing missing shared libraries"
      fi
    done
    skip "not executed: gleamd is a daemon that grabs keyboards and the GTK apps need a display; test them on a GleamOS desktop"
  else skip "binaries not built yet (run '$0 build')"; fi

  say "Summary: $PASSES passed, $FAILS failed, $SKIPS skipped"
  ((FAILS == 0))
}

# ---------------------------------------------------------------------------------------------------
do_stage() {
  need_repo
  [[ -d "$BUILD/src" ]] || { echo "build first: $0 build" >&2; return 1; }
  case "$(readlink -f "$STAGE" 2>/dev/null || echo "$STAGE")" in /|"") echo "refusing to stage into /" >&2; return 1 ;; esac
  say "Staging a file-system overlay -> $STAGE"
  rm -rf "$STAGE"; mkdir -p "$STAGE"
  cp -a "$DIR/system/." "$STAGE/"
  local libexec="$STAGE/usr/libexec/cutefish-compat"; mkdir -p "$libexec"
  local b; for b in "${MAKE_BINS[@]}"; do install -m 0755 "$BUILD/src/$b" "$libexec/$b"; done
  [[ -d "$STAGE/etc/sudoers.d" ]] && chmod 0440 "$STAGE"/etc/sudoers.d/*
  pass "staged $(find "$STAGE" -type f | wc -l) files; sudoers.d files are 0440"
  echo "  This is only a folder. To use it on a GleamOS machine you would copy it over / as root;"
  echo "  that is deliberately not automated here. Inspect it first:  (cd $STAGE && find . -type f | sort)"
}

do_clean() { say "Removing $WORK"; rm -rf "$WORK"; pass "removed"; }

case "$CMD" in
  deps) do_deps ;;
  fetch) do_fetch ;;
  build) do_build ;;
  check) do_check ;;
  stage) do_stage ;;
  clean) do_clean ;;
  all) do_deps; do_fetch; do_build; do_check; do_stage ;;
esac
