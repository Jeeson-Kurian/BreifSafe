#!/usr/bin/env python3
"""
Smoke test for the Android test APK on an emulator (run by CI).

Drives the real app through adb and reads the screen with uiautomator, which
works although the app blocks screenshots:

  1. the start screen appears and the app does not crash
  2. a typed letter is redacted on the device (placeholders listed)
  3. the privacy tab shows the ledger, with nothing sent to the cloud
  4. leaving the app (home button) ends the session
  5. "End session" clears a loaded letter

Usage: smoke_android.py path/to/app.apk
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "ai.frischgeist.briefsafe"
LETTER = (
    "Sehr geehrte Frau Ayse Yilmaz, bitte bezahlen Sie bis 15.12.2026. "
    "IBAN AT61 1904 3002 3457 3201, Tel. 0664 1234567"
)


def adb(*args: str, check: bool = True) -> str:
    result = subprocess.run(["adb", *args], capture_output=True, text=True, timeout=120)
    if check and result.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def raw_screen() -> ET.Element:
    for _ in range(5):
        adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", check=False)
        raw = adb("shell", "cat", "/sdcard/ui.xml", check=False)
        if raw.strip().startswith("<?xml"):
            return ET.fromstring(raw[raw.index("<hierarchy"):])
        time.sleep(1)
    raise RuntimeError("uiautomator dump failed")


def screen() -> ET.Element:
    """The current screen, after dismissing "… isn't responding" dialogs of
    other apps, which slow CI emulators show now and then."""
    for _ in range(5):
        root = raw_screen()
        anr = any("isn't responding" in n.get("text", "") for n in root.iter("node"))
        if not anr:
            return root
        wait = next((n for n in root.iter("node") if n.get("resource-id") == "android:id/aerr_wait" or n.get("text") == "Wait"), None)
        if wait is None:
            return root
        print("Dismissing a system 'not responding' dialog.", flush=True)
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", wait.get("bounds", "")))
        adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
        time.sleep(2)
    return raw_screen()


def texts(root: ET.Element) -> list[str]:
    return [n.get("text", "") for n in root.iter("node") if n.get("text")]


def find(root: ET.Element, pattern: str) -> ET.Element | None:
    regex = re.compile(pattern)
    for node in root.iter("node"):
        if regex.search(node.get("text", "")) or regex.search(node.get("content-desc", "")):
            return node
    return None


def wait_for(pattern: str, timeout: float = 30) -> ET.Element:
    deadline = time.time() + timeout
    while time.time() < deadline:
        assert_alive()
        root = screen()
        if find(root, pattern) is not None:
            return root
        time.sleep(1.5)
    raise AssertionError(f"'{pattern}' did not appear. Screen text: {texts(screen())}")


def tap_node(node: ET.Element) -> None:
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
    time.sleep(1.2)


def tap(pattern: str) -> None:
    node = find(screen(), pattern)
    if node is None:
        raise AssertionError(f"Nothing to tap for '{pattern}'. Screen text: {texts(screen())}")
    tap_node(node)


def tap_where(attribute: str, value: str) -> None:
    root = screen()
    node = next((n for n in root.iter("node") if n.get(attribute) == value), None)
    if node is None:
        raise AssertionError(f"No element with {attribute}={value}. Screen text: {texts(root)}")
    tap_node(node)


def hide_keyboard() -> None:
    # BACK closes the keyboard; without a keyboard it would leave the app.
    shown = "mInputShown=true" in adb("shell", "dumpsys", "input_method", check=False)
    if shown:
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        time.sleep(1)


def assert_alive() -> None:
    if not adb("shell", "pidof", PACKAGE, check=False).strip():
        raise AssertionError("The app is not running.")


def type_text(text: str) -> None:
    # `input text` needs spaces as %s, and slow emulators drop characters from
    # long strings, so the text goes in a few words at a time.
    words = text.split(" ")
    for i in range(0, len(words), 3):
        chunk = " ".join(words[i : i + 3]) + (" " if i + 3 < len(words) else "")
        adb("shell", "input", "text", chunk.replace(" ", "%s"))
        time.sleep(0.6)
    time.sleep(1)
    field = next((n for n in screen().iter("node") if n.get("class") == "android.widget.EditText"), None)
    typed = field.get("text", "") if field is not None else ""
    if typed != text:
        raise AssertionError(f"Typing failed. Expected {text!r}, the field holds {typed!r}")


def launch() -> None:
    adb("shell", "monkey", "-p", PACKAGE, "-c", "android.intent.category.LAUNCHER", "1")
    # The process starts asynchronously; give it time before checking on it.
    deadline = time.time() + 30
    while time.time() < deadline:
        if adb("shell", "pidof", PACKAGE, check=False).strip():
            return
        time.sleep(1)
    raise AssertionError("The app process did not start within 30 s.")


def step(name: str) -> None:
    print(f"\n== {name}", flush=True)


def app_log() -> str:
    """Logcat lines from the app, React Native and crashes only."""
    log = adb("logcat", "-d", check=False)
    keep = [
        line
        for line in log.splitlines()
        if "ReactNativeJS" in line or "FATAL" in line or "briefsafe" in line.lower() or " E AndroidRuntime" in line
    ]
    return "\n".join(keep[-200:])


def main() -> None:
    apk = sys.argv[1]
    step("Install and launch")
    # Let the freshly booted emulator settle on the home screen first.
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    time.sleep(10)
    screen()
    adb("install", "-r", apk)
    adb("logcat", "-c")
    launch()
    wait_for(r"^New session$", timeout=120)
    print("Start screen shown.")

    step("Type a letter and check the redaction")
    tap(r"^Type or paste the text$")
    tap_where("class", "android.widget.EditText")
    type_text(LETTER)
    hide_keyboard()
    tap(r"^Use this text$")
    root = wait_for(r"^Removed on this phone \(\d+\)$")
    shown = " | ".join(texts(root))
    for expected in (r"\[PERSON_1\] · Name", r"\[IBAN_1\] · IBAN", r"\[PHONE_1\] · Phone"):
        if not re.search(expected, shown):
            raise AssertionError(f"Expected '{expected}' on the review screen. Screen text: {shown}")
    print("Name, IBAN and phone number are listed as removed.")

    step("Privacy tab")
    tap(r"^Privacy$")
    root = wait_for(r"Nothing has left this phone")
    if find(root, r"Redact \(rules\)") is None:
        raise AssertionError(f"Ledger entry missing. Screen text: {texts(root)}")
    print("Ledger shows the local redaction and nothing sent.")

    step("Leaving the app ends the session")
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    time.sleep(3)
    launch()
    wait_for(r"^New session$")
    print("Session was cleared after going to the home screen.")

    step("End session button")
    tap(r"^Type or paste the text$")
    tap_where("class", "android.widget.EditText")
    type_text("Sehr geehrter Herr Huber, bitte melden Sie sich.")
    hide_keyboard()
    tap(r"^Use this text$")
    wait_for(r"^Removed on this phone")
    tap(r"^End session$")
    time.sleep(1)
    # React Native puts the last of two alert buttons ("End session") on the positive button.
    tap_where("resource-id", "android:id/button1")
    wait_for(r"^New session$")
    print("End session returns to the start screen.")

    step("Crash check")
    assert_alive()
    log = adb("logcat", "-d", check=False)
    fatal = [line for line in log.splitlines() if "FATAL EXCEPTION" in line or ("ReactNativeJS" in line and " E " in line)]
    if fatal:
        raise AssertionError("Errors in logcat:\n" + "\n".join(fatal[:40]))
    print("No crashes or JavaScript errors in logcat.")
    print("\nSMOKE TEST PASSED")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # print logcat context for any failure
        print(f"\nSMOKE TEST FAILED: {error}", flush=True)
        print("\n--- app log ---")
        print(app_log())
        sys.exit(1)
