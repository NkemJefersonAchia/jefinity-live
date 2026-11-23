#!/bin/bash
# Builds "Jefinity Speech.app" (macOS 26+). Needs Xcode 26 or its command line tools.
set -e
cd "$(dirname "$0")"
APP="Jefinity Speech.app"
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS"
cat > "$APP/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.jefinity.speech</string>
<key>CFBundleName</key><string>Jefinity Speech</string>
<key>CFBundleExecutable</key><string>JefinitySpeech</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>26.0</string>
<key>LSUIElement</key><true/>
<key>NSSpeechRecognitionUsageDescription</key><string>Jefinity turns the sermon into text on this Mac to find Bible verses. The audio never leaves your computer.</string>
</dict></plist>
P
swiftc -O -target "$(uname -m)-apple-macosx26.0" main.swift -o "$APP/Contents/MacOS/JefinitySpeech"
codesign --force -s - "$APP"
echo "Built $APP"
