#!/bin/sh
set -eu
APP="flora-server"
REPOSITORY="${FLORA_SERVER_REPOSITORY:-flora-suite/flora-server}"
INSTALL_DIR="${INSTALL_DIR:-$HOME/.local/bin}"
VERSION=""
TMP_DIR=""
usage() { echo "Usage: install.sh [--version vX.Y.Z]"; }
fail() { echo "Error: $*" >&2; exit 1; }
cleanup() { [ -n "$TMP_DIR" ] && rm -rf "$TMP_DIR"; }
trap cleanup EXIT INT TERM
while [ "$#" -gt 0 ]; do
  case "$1" in
    --version) [ "$#" -ge 2 ] || fail "--version requires a value"; VERSION="$2"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) fail "Unknown option: $1" ;;
  esac
done
command -v curl >/dev/null 2>&1 || fail "curl is required"
command -v tar >/dev/null 2>&1 || fail "tar is required"
case "$(uname -s)" in Linux) OS="linux" ;; Darwin) OS="darwin" ;; *) fail "Unsupported operating system: $(uname -s). Use a GitHub Release asset manually." ;; esac
case "$(uname -m)" in x86_64|amd64) ARCH="x64" ;; arm64|aarch64) ARCH="arm64" ;; *) fail "Unsupported CPU architecture: $(uname -m)" ;; esac
LIBC=""
if [ "$OS" = "linux" ] && ldd --version 2>&1 | grep -qi musl; then LIBC="-musl"; fi
TMP_DIR="$(mktemp -d 2>/dev/null || mktemp -d -t flora-server)"
if [ -z "$VERSION" ]; then
  release_json="$TMP_DIR/release.json"
  curl -fsSL "https://api.github.com/repos/$REPOSITORY/releases/latest" -o "$release_json" || fail "Could not fetch the latest release from $REPOSITORY"
  VERSION="$(tr -d '\n' < "$release_json" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
  [ -n "$VERSION" ] || fail "Latest release did not contain a tag name"
fi
ASSET="${APP}-${VERSION#v}-${OS}-${ARCH}${LIBC}.tar.gz"
BASE_URL="https://github.com/$REPOSITORY/releases/download/$VERSION"
echo "Installing $APP $VERSION ($OS-$ARCH${LIBC:-})"
curl -fsSL "$BASE_URL/checksums.txt" -o "$TMP_DIR/checksums.txt" || fail "Could not download checksums.txt for $VERSION"
curl -fsSL "$BASE_URL/$ASSET" -o "$TMP_DIR/$ASSET" || fail "Could not download $ASSET"
EXPECTED="$(awk -v asset="$ASSET" '$2 == asset { print $1 }' "$TMP_DIR/checksums.txt")"
[ -n "$EXPECTED" ] || fail "$ASSET is missing from checksums.txt"
if command -v sha256sum >/dev/null 2>&1; then ACTUAL="$(sha256sum "$TMP_DIR/$ASSET" | awk '{print $1}')"; else command -v shasum >/dev/null 2>&1 || fail "sha256sum or shasum is required"; ACTUAL="$(shasum -a 256 "$TMP_DIR/$ASSET" | awk '{print $1}')"; fi
[ "$EXPECTED" = "$ACTUAL" ] || fail "Checksum verification failed for $ASSET"
tar -xzf "$TMP_DIR/$ASSET" -C "$TMP_DIR"
[ -f "$TMP_DIR/$APP" ] || fail "Archive did not contain $APP"
mkdir -p "$INSTALL_DIR" || fail "Could not create $INSTALL_DIR"
install -m 0755 "$TMP_DIR/$APP" "$INSTALL_DIR/$APP" || fail "Could not install $APP to $INSTALL_DIR"
echo "Installed $APP to $INSTALL_DIR/$APP"
case ":$PATH:" in *":$INSTALL_DIR:"*) ;; *) echo "Add $INSTALL_DIR to PATH to run $APP from any directory." >&2 ;; esac
