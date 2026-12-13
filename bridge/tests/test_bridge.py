"""Remote Script tests: fake song objects, real TCP on ephemeral loopback ports."""
import hashlib
import hmac
import io
import json
import os
import socket
import sys
import time
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from StudioLink import create_instance, server
from fake_host import song, track


def frame(message):
    return json.dumps(message, separators=(",", ":")).encode() + b"\n"


class RemoteScriptTests(unittest.TestCase):
    def test_key_format(self):
        for suffix in (b"", b"\n", b"\r\n"):
            with patch("builtins.open", return_value=io.BytesIO(b"ab" * 32 + suffix)):
                self.assertEqual(server.read_key("key"), bytes.fromhex("ab" * 32))
        for bad in (b"", b"bad", b"z" * 64, b"a" * 65, b"a" * 64 + b"\r\n ", b"\xff"):
            with patch("builtins.open", return_value=io.BytesIO(bad)):
                with self.assertRaises(ValueError):
                    server.read_key("key")

    def test_control_surface_lifecycle_without_live(self):
        class FakeControlSurface:
            def __init__(self, _instance):
                self.disconnected = False
                self.updated = False

            def update_display(self):
                self.updated = True

            def show_message(self, message):
                self.message = message

            def disconnect(self):
                self.disconnected = True

        framework = SimpleNamespace(ControlSurface=FakeControlSurface)
        instance = SimpleNamespace(song=Mock(return_value=song()))
        with patch.dict(sys.modules, {"ableton.v2.control_surface": framework}), \
                patch("StudioLink.read_key", return_value=os.urandom(32)) as read_key, \
                patch("StudioLink.Server") as factory:
            surface = create_instance(instance)
            self.assertTrue(read_key.call_args[0][0].endswith("studio-link.key"))
            surface.update_display()
            factory.return_value.tick.assert_called_once_with(instance.song)
            self.assertTrue(surface.updated)
            surface.disconnect()
            self.assertTrue(surface.disconnected)
            factory.return_value.close.assert_called_once_with()
            factory.reset_mock()
            read_key.side_effect = ValueError()
            invalid = create_instance(instance)
            invalid.update_display()
            invalid.disconnect()
            factory.assert_not_called()


class LoopbackTests(unittest.TestCase):
    def setUp(self):
        self.key = os.urandom(32)
        self.app = server.Server(self.key, port=0)
        self.addCleanup(self.app.close)
        self.fixture = song()
        self.provider = Mock(return_value=self.fixture)
        self.start = time.monotonic()
        now = patch.object(server.time, "monotonic", return_value=self.start)
        self.clock = now.start()
        self.addCleanup(now.stop)
        self.connect()

    def connect(self):
        self.socket = socket.create_connection(("127.0.0.1", self.app.port), timeout=1)
        self.socket.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        self.addCleanup(self.socket.close)
        self.reader = self.socket.makefile("rb")
        self.addCleanup(self.reader.close)
        self.tick()
        message = self.read()
        self.assertEqual(set(message), {"type", "v", "nonce"})
        self.assertEqual(message["type"], "hello")
        self.assertEqual(message["v"], 1)
        self.assertRegex(message["nonce"], r"^[0-9a-f]{64}$")
        self.challenge = message["nonce"]

    def tick(self):
        self.app.tick(self.provider)

    def send(self, message):
        self.socket.sendall(message if isinstance(message, bytes) else frame(message))
        self.tick()

    def read(self):
        line = self.reader.readline()
        self.assertLessEqual(len(line), 65536)
        return json.loads(line.decode())

    def assert_closed(self):
        try:
            self.assertEqual(self.reader.readline(), b"")
        except ConnectionResetError:
            pass

    def authenticate(self):
        nonce = os.urandom(32).hex()

        def mac(role):
            data = (role + ":" + self.challenge + ":" + nonce).encode()
            return hmac.new(self.key, data, hashlib.sha256).hexdigest()

        self.auth = {"type": "auth", "nonce": nonce, "proof": mac("client")}
        self.send(self.auth)
        self.assertEqual(self.read(), {"type": "ready", "proof": mac("server")})
        snapshot = self.read()
        self.assertEqual(snapshot["type"], "snapshot")
        self.track_id = snapshot["data"]["tracks"][0]["id"]
        self.assertRegex(self.track_id, r"^[0-9a-f]{16}$")
        return snapshot["data"]

    def command(self, seq=1, **fields):
        message = {"type": "volume", "seq": seq, "value": 0.3,
                   "id": self.track_id, "at": int(time.time() * 1000)}
        message.update(fields)
        return message

    def test_loopback_only_and_no_read_before_authentication(self):
        self.assertEqual(self.app._listener.getsockname()[0], "127.0.0.1")
        self.tick()
        self.provider.assert_not_called()
        self.send({"type": "ping"})
        self.assert_closed()
        self.provider.assert_not_called()

    def test_failed_authentication_never_touches_song(self):
        self.send({"type": "auth", "nonce": "1" * 64, "proof": "2" * 64})
        self.assert_closed()
        self.provider.assert_not_called()

    def test_replay_rejected_after_reconnect(self):
        self.authenticate()
        original = self.challenge
        self.socket.shutdown(socket.SHUT_RDWR)
        self.tick()
        self.provider.reset_mock()
        self.connect()
        self.assertNotEqual(self.challenge, original)
        self.send(self.auth)
        self.assert_closed()
        self.provider.assert_not_called()

    def test_other_client_cannot_replace_the_first(self):
        with socket.create_connection(("127.0.0.1", self.app.port), timeout=1) as other:
            self.tick()
            self.assertEqual(other.recv(1024), b"")
        self.authenticate()

    def test_late_authentication_rejected(self):
        self.clock.return_value += 3
        self.tick()
        self.assert_closed()
        self.provider.assert_not_called()

    def test_heartbeat_timeout(self):
        self.authenticate()
        self.clock.return_value += 5
        self.send({"type": "ping"})
        self.assertEqual(self.read()["type"], "snapshot")
        self.clock.return_value += 5
        self.tick()
        self.assertEqual(self.read()["type"], "snapshot")
        self.clock.return_value += 1
        self.tick()
        self.assert_closed()

    def test_unknown_automation_keeps_tracks_visible_but_volume_readonly(self):
        del self.fixture.tracks[0].mixer_device.volume.automation_state
        snapshot = self.authenticate()
        self.assertFalse(snapshot["tracks"][0]["writable"])
        self.assertTrue(snapshot["tracks"][1]["writable"])
        self.send(self.command())
        self.assertEqual(self.read()["error"], "locked")
        self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, 0.5)

    def test_snapshot_bounds_paths_and_utf16(self):
        self.fixture.tracks = [track("🎸" * 200) for _ in range(65)]
        self.fixture.name = "C:\\Users\\Private\\Set\u202e.als"
        self.fixture.tracks[0].name = "/home/person/Voix"
        snapshot = self.authenticate()
        self.assertEqual(snapshot["name"], "Set.als")
        self.assertEqual(snapshot["tracks"][0]["name"], "Voix")
        self.assertEqual(snapshot["tracks"][1]["name"], "🎸" * 32)
        self.assertEqual(len(snapshot["tracks"]), 64)
        self.assertTrue(snapshot["truncated"])
        self.assertEqual(len({t["id"] for t in snapshot["tracks"]}), 64)
        self.assertNotIn("_live_ptr", json.dumps(snapshot))

    def test_snapshot_and_real_write_on_fake_song(self):
        self.fixture.name = ""
        self.fixture.tracks[0].mixer_device.volume.min = -1
        self.assertEqual(self.authenticate(), {
            "name": "Sans titre", "tempo": 120.0, "playing": False,
            "tracks": [
                {"id": self.track_id, "name": "Basse", "color": "#00d6b0", "volume": 0.75,
                 "pan": 0.0, "solo": False, "mute": False, "writable": True},
                {"id": unittest.mock.ANY, "name": "Batterie", "color": "#00d6b0",
                 "volume": 0.6, "pan": 0.0, "solo": False, "mute": False, "writable": True},
            ], "truncated": False
        })
        wire = frame(self.command(value=0.25))
        self.send(wire[:16])
        self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, 0.5)
        self.send(wire[16:] + frame({"type": "ping"}))
        self.assertEqual(self.read(), {"type": "result", "seq": 1, "ok": True})
        self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, -0.5)
        self.assertEqual(self.fixture.tracks[1].mixer_device.volume.value, 0.6)
        self.clock.return_value += 0.5
        self.tick()
        first = self.read()["data"]["tracks"][0]
        self.assertEqual((first["id"], first["volume"]), (self.track_id, 0.25))

    def test_replaced_same_name_and_moved_track_invalidated(self):
        self.authenticate()
        original = self.fixture.tracks[0]
        self.fixture.tracks[0] = track()
        self.send(self.command())
        self.assertEqual(self.read()["error"], "track")
        self.fixture.tracks[:] = [self.fixture.tracks[1], original]
        self.send(self.command(seq=2))
        self.assertEqual(self.read()["error"], "track")
        self.assertEqual(original.mixer_device.volume.value, 0.5)
        self.clock.return_value += 0.5
        self.tick()
        self.assertNotIn(self.track_id, [t["id"] for t in self.read()["data"]["tracks"]])

    def test_changed_set_disallows_prior_track(self):
        self.authenticate()
        self.provider.return_value = song()
        self.send(self.command())
        self.assertEqual(self.read()["error"], "track")
        self.clock.return_value += 0.5
        self.tick()
        self.assert_closed()

    def test_permission_reset_reconnects_with_new_ids_in_one_tick(self):
        self.authenticate()
        original = self.track_id
        self.socket.shutdown(socket.SHUT_RDWR)
        self.connect()
        self.authenticate()
        self.assertNotEqual(self.track_id, original)
        self.send(self.command(id=original))
        self.assertEqual(self.read()["error"], "track")

    def test_fresh_live_proxy_keeps_id_without_exposing_pointer(self):
        self.fixture._live_ptr = 10373
        self.fixture.tracks[0]._live_ptr = 49282
        self.authenticate()
        replacement_proxy = song()
        replacement_proxy._live_ptr = 10373
        replacement_proxy.tracks[0]._live_ptr = 49282
        self.provider.return_value = replacement_proxy
        self.clock.return_value += 0.5
        self.tick()
        new_row = self.read()["data"]["tracks"][0]
        self.assertEqual(new_row["id"], self.track_id)
        self.assertNotIn("_live_ptr", new_row)

    def test_automation_recording_frozen_or_disabled_faders_lock_at_write(self):
        self.authenticate()
        target = self.fixture.tracks[0]
        volume = target.mixer_device.volume
        restrictions = [(volume, "automation_state", 1), (volume, "automation_state", 2),
                        (volume, "is_enabled", False), (target, "is_frozen", True),
                        (self.fixture, "record_mode", True), (self.fixture, "session_record", True),
                        (target, "has_audio_output", False)]
        for seq, (obj, attr, value) in enumerate(restrictions, 1):
            with patch.object(obj, attr, value):
                self.clock.return_value += 0.5
                self.send(self.command(seq=seq))
                self.assertEqual(self.read()["error"], "locked")
                self.assertFalse(self.read()["data"]["tracks"][0]["writable"])
        self.assertEqual(volume.value, 0.5)

    def test_expired_future_replayed_and_rate_limited(self):
        self.authenticate()
        self.send(self.command(at=0))
        self.assertEqual(self.read()["error"], "stale")
        self.send(self.command(seq=2, at=int(time.time() * 1000) + 6000))
        self.assertEqual(self.read()["error"], "stale")
        self.send(self.command(seq=2))
        self.assertEqual(self.read()["error"], "stale")
        self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, 0.5)
        self.send(b"".join(frame(self.command(seq=seq)) for seq in range(3, 7)))
        for seq in range(3, 6):
            self.assertEqual(self.read(), {"type": "result", "seq": seq, "ok": True})
        self.assertEqual(self.read()["error"], "rate")

    def test_invalid_commands_and_oversized_input_cut_the_session(self):
        self.authenticate()
        bad_frames = [self.command(value=x) for x in (-0.1, 1.1, "0.5", True, float("nan"))]
        bad_frames.extend([
            self.command(type="play"), self.command(path="name"), self.command(seq=True),
            self.command(id="0"), b'{"type":"ping","type":"ping"}\n', b'\xff\n',
            b'{' + b'x' * 1024, frame({"type": "ping"}) * 9, b"[" * 1024 + b"\n"
        ])
        for bad in bad_frames:
            with self.subTest(bad=repr(bad)[:40]):
                self.send(bad)
                self.assert_closed()
                self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, 0.5)
                self.connect()
                self.authenticate()

    def test_closed_socket_discards_last_queued_command(self):
        self.authenticate()
        self.socket.sendall(frame(self.command()))
        self.socket.shutdown(socket.SHUT_WR)
        self.tick()
        self.assert_closed()
        self.assertEqual(self.fixture.tracks[0].mixer_device.volume.value, 0.5)

    def test_transient_live_error_drops_connection_without_details(self):
        self.authenticate()
        self.provider.side_effect = RuntimeError("sensitive local information")
        self.clock.return_value += 0.5
        self.tick()
        self.assert_closed()
        self.provider.side_effect = None
        self.connect()
        self.authenticate()


if __name__ == "__main__":
    unittest.main()
