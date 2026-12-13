"""Loopback integration fixture only. No Live API or LAN access."""
import json
import os
import sys
import time
from types import SimpleNamespace


def parameter(value=0.5):
    return SimpleNamespace(
        min=0.0, max=1.0, value=value, is_enabled=True, automation_state=0
    )


def track(name="Basse", volume=0.5):
    return SimpleNamespace(
        name=name,
        color=0x00D6B0,
        solo=False,
        mute=False,
        is_frozen=False,
        has_audio_output=True,
        mixer_device=SimpleNamespace(volume=parameter(volume), panning=parameter(0.0)),
    )


def song():
    return SimpleNamespace(
        name="Set de test",
        tempo=120.0,
        is_playing=False,
        record_mode=False,
        session_record=False,
        tracks=[track(), track("Batterie", 0.6)],
    )


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from StudioLink.server import Server

    key = os.urandom(32)
    fixture = song()
    server = Server(key, port=0)
    try:
        # Temporary secret used only by the parent test, never a user's key.
        print(json.dumps({"port": server.port, "key": key.hex()}), flush=True)
        end = time.monotonic() + 60
        while time.monotonic() < end:
            server.tick(lambda: fixture)
            time.sleep(0.05)
    finally:
        server.close()
