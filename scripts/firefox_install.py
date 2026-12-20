"""Check Xfit with Firefox's native add-on installer in a fresh profile."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time


def install(archive, extension_id, *, signed):
    with tempfile.TemporaryDirectory(prefix="xfit-firefox-") as tmp:
        profile = Path(tmp)
        package = profile / "xfit.xpi"
        shutil.copyfile(archive, package)
        (profile / "user.js").write_text('user_pref("marionette.port", 0);\n')
        proc = subprocess.Popen([
            os.getenv("FIREFOX_PATH", "firefox"), "--headless", "--no-remote",
            "--profile", tmp, "--marionette",
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            deadline = time.monotonic() + 25
            while time.monotonic() < deadline and proc.poll() is None:
                try:
                    port = int((profile / "MarionetteActivePort").read_text())
                    client = socket.create_connection(("127.0.0.1", port), timeout=25)
                    break
                except (OSError, ValueError):
                    time.sleep(0.1)
            else:
                raise RuntimeError("Firefox did not start. Set FIREFOX_PATH to Firefox 147+.")
            with client, client.makefile("rb") as stream:
                def receive():
                    size = bytearray()
                    while (char := stream.read(1)) != b":":
                        if not char.isdigit() or len(size) >= 9:
                            raise RuntimeError("Invalid Marionette response")
                        size.extend(char)
                    return json.loads(stream.read(int(size)))

                def command(index, name, params):
                    payload = json.dumps([0, index, name, params]).encode()
                    client.sendall(str(len(payload)).encode() + b":" + payload)
                    kind, number, error, result = receive()
                    if error or (kind, number) != (1, index):
                        raise RuntimeError(f"Firefox {name} failed: {error}")
                    return result

                receive()
                command(1, "WebDriver:NewSession", {"capabilities": {"alwaysMatch": {}}})
                result = command(2, "Addon:Install", {"path": str(package), "temporary": not signed})
                if result.get("value") != extension_id:
                    raise ValueError(f"Unexpected Firefox installation result: {result}")
                command(3, "Marionette:Quit", {"flags": ["eForceQuit"]})
                proc.wait(timeout=20)
            if signed:
                addons = json.loads((profile / "extensions.json").read_text())["addons"]
                if not any(a["id"] == extension_id and a.get("signedState") == 2
                           and a.get("active") for a in addons):
                    raise ValueError("Firefox did not confirm an active Mozilla-signed extension")
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
