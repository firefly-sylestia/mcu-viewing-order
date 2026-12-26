#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
ANDROID_DIR="$REPO_ROOT/android"

export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export PATH="$JAVA_HOME/bin:$PATH"

cd "$REPO_ROOT"
npm run build
npx cap sync android

# Keep plugin and app Gradle toolchains compatible with the configured Java runtime.
find "$REPO_ROOT/node_modules/@capacitor" "$REPO_ROOT/node_modules/@capacitor-community" -name "*.gradle" -type f -exec sed -i \
  -e 's/JavaVersion.VERSION_21/JavaVersion.VERSION_17/g' \
  -e 's/jvmTarget = "21"/jvmTarget = "17"/g' \
  -e "s/jvmTarget = '21'/jvmTarget = '17'/g" \
  -e 's/jvmToolchain(21)/jvmToolchain(17)/g' {} \;
find "$ANDROID_DIR" -name "*.gradle" -type f -exec sed -i \
  -e 's/JavaVersion.VERSION_21/JavaVersion.VERSION_17/g' \
  -e 's/jvmToolchain(21)/jvmToolchain(17)/g' {} \;

cd "$ANDROID_DIR"
./gradlew assembleDebug
