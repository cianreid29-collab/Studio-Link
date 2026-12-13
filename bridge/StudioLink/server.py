"""Local Live bridge. All work is done in short non-blocking display ticks."""
import hashlib
import hmac
import json
import math
import os
import re
import socket
import time


PORT = 39171
TRACK_LIMIT = 64
MAX_LINE = 65536
MAX_COMMAND = 1024
MAX_PER_TICK = 8
_HEX = re.compile("[0-9a-f]{64}")
_UNSAFE = re.compile("[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]")


def read_key(path):
    with open(path, "rb") as stream:
        text = stream.read(67).decode("ascii")
    if text.endswith("\n"):
        text = text[:-1]
        if text.endswith("\r"):
            text = text[:-1]
    if not _HEX.fullmatch(text):
        raise ValueError("key")
    return bytes.fromhex(text)


def _label(raw, fallback):
    # Never include a path in a title, including one pasted from another OS.
    text = str(raw or "").replace("\\", "/").rsplit("/", 1)[-1]
    text = _UNSAFE.sub("", text).strip()
    # JS string limits count UTF-16 code units.
    result, size = [], 0
    for char in text:
        size += 2 if ord(char) > 0xFFFF else 1
        if size > 64:
            break
        result.append(char)
    return "".join(result) or fallback


def _writable(song, track):
    param = track.mixer_device.volume
    try:
        return bool(
            track.has_audio_output and not track.is_frozen
            and not song.record_mode and not song.session_record
            and param.is_enabled and int(param.automation_state) == 0
            and param.min < param.max
        )
    except (AttributeError, RuntimeError, TypeError, ValueError):
        # If a particular Live build cannot report a protection, never write.
        return False


def _describe(song, track, track_id, index):
    mixer = track.mixer_device
    param = mixer.volume
    span = param.max - param.min
    volume = float((param.value - param.min) / span) if span > 0 else 0.0
    return {
        "id": track_id,
        "name": _label(track.name, "Piste %d" % (index + 1)),
        "color": "#%06x" % (int(track.color) & 0xFFFFFF),
        "volume": round(min(max(volume, 0.0), 1.0), 6),
        "pan": round(min(max(float(mixer.panning.value), -1.0), 1.0), 6),
        "solo": bool(track.solo),
        "mute": bool(track.mute),
        "writable": _writable(song, track),
    }


def _same_object(left, right):
    if left is right:
        return True
    try:
        # Live may issue fresh Python proxies for the same underlying object.
        # A plain value comparison would accept a newly created identical track.
        pointer = left._live_ptr
        return bool(pointer and pointer == right._live_ptr)
    except (AttributeError, RuntimeError, ValueError, ReferenceError):
        return False


class _Tracks:
    """IDs belong to one client, one song and one object at one position."""

    def __init__(self):
        self._song = None
        self._rows = []

    def snapshot(self, song):
        if self._song is not None and not _same_object(self._song, song):
            # The student app revokes the write grant on disconnect.
            raise ConnectionError("changed set")
        tracks = song.tracks
        previous = self._rows
        rows, data = [], []
        for index, track in enumerate(tracks[:TRACK_LIMIT]):
            if index < len(previous) and _same_object(previous[index][0], track):
                track_id = previous[index][1]
            else:
                track_id = os.urandom(8).hex()
            rows.append((track, track_id))
            data.append(_describe(song, track, track_id, index))
        self._rows, self._song = rows, song
        return {
            "name": _label(getattr(song, "name", ""), "Sans titre"),
            "tempo": float(song.tempo),
            "playing": bool(song.is_playing),
            "tracks": data,
            "truncated": len(tracks) > TRACK_LIMIT,
        }

    def set_volume(self, song, track_id, value):
        if not _same_object(self._song, song):
            return "track"
        for index, (track, token) in enumerate(self._rows):
            if token != track_id:
                continue
            current = song.tracks
            if index >= len(current) or not _same_object(track, current[index]):
                return "track"
            track = current[index]
            if not _writable(song, track):
                return "locked"
            param = track.mixer_device.volume
            target = param.min + value * (param.max - param.min)
            param.value = target
            if not math.isclose(float(param.value), target, abs_tol=0.0001):
                return "failed"
            return None
        return "track"


def _strict_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate key")
    return result


class _Session:
    """One local client. The key never travels over the socket."""

    def __init__(self, conn, key, now):
        self.conn = conn
        self.key = key
        self.challenge = os.urandom(32).hex()
        self.ready = False
        self.tracks = _Tracks()
        self.received = bytearray()
        self.pending = bytearray()
        self.expires = now + 3
        self.next_snapshot = now
        self.seq = 0
        self.credits = 3.0
        self.refill = now
        self._queue(type="hello", v=1, nonce=self.challenge)

    def _queue(self, **message):
        wire = json.dumps(message, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        frame = wire.encode("utf-8") + b"\n"
        if len(frame) > MAX_LINE or len(self.pending) + len(frame) > MAX_LINE:
            raise ValueError("output limit")
        self.pending.extend(frame)

    def _authenticate(self, message):
        if set(message) != {"type", "nonce", "proof"} or message["type"] != "auth":
            raise ValueError("expected auth")
        nonce, proof = message["nonce"], message["proof"]
        if not _HEX.fullmatch(nonce) or not _HEX.fullmatch(proof):
            raise ValueError("invalid auth")
        context = (":" + self.challenge + ":" + nonce).encode("ascii")
        client = hmac.new(self.key, b"client" + context, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(client, proof):
            raise ValueError("invalid auth")
        server = hmac.new(self.key, b"server" + context, hashlib.sha256).hexdigest()
        self.ready = True
        self._queue(type="ready", proof=server)

    def _volume(self, message, song_provider, now):
        if set(message) != {"type", "id", "seq", "at", "value"} or message["type"] != "volume":
            raise ValueError("unsupported operation")
        track_id, seq, at, value = (message[k] for k in ("id", "seq", "at", "value"))
        if (
            not re.fullmatch("[0-9a-f]{16}", track_id)
            or type(seq) is not int or not 1 <= seq < 2**53
            or type(at) is not int or not 0 <= at < 2**53
            or type(value) not in (int, float) or not 0 <= value <= 1
        ):
            raise ValueError("invalid command")
        self.credits = min(3.0, self.credits + 10 * (now - self.refill))
        self.refill = now
        if seq <= self.seq or abs(int(time.time() * 1000) - at) > 2000:
            error = "stale"
        elif self.credits < 1:
            error = "rate"
        else:
            self.credits -= 1
            try:
                error = self.tracks.set_volume(song_provider(), track_id, value)
            except Exception:
                # Live can invalidate a previously valid parameter between ticks.
                error = "failed"
        self.seq = max(self.seq, seq)
        if error:
            self._queue(type="result", seq=seq, ok=False, error=error)
        else:
            self._queue(type="result", seq=seq, ok=True)

    def poll(self, song_provider, now):
        if now >= self.expires:
            raise TimeoutError()
        try:
            chunk = self.conn.recv(4096)
        except BlockingIOError:
            pass
        else:
            if not chunk:
                raise ConnectionError()
            # A local permission revocation closes the socket. Discard its
            # last queued operations when the FIN is already observable.
            try:
                if not self.conn.recv(1, socket.MSG_PEEK):
                    raise ConnectionError()
            except BlockingIOError:
                pass
            self.received.extend(chunk)
            if self.received.count(b"\n") > MAX_PER_TICK:
                raise ValueError("input limit")
        for _ in range(MAX_PER_TICK):
            end = self.received.find(b"\n")
            if end < 0:
                break
            if end > MAX_COMMAND:
                raise ValueError("command limit")
            raw = self.received[:end].decode("utf-8")
            del self.received[:end + 1]
            message = json.loads(raw, object_pairs_hook=_strict_object)
            if type(message) is not dict:
                raise ValueError("object required")
            if not self.ready:
                self._authenticate(message)
            elif message != {"type": "ping"}:
                self._volume(message, song_provider, now)
            self.expires = now + 6
        if len(self.received) > MAX_COMMAND or b"\n" in self.received:
            raise ValueError("input limit")
        if self.ready and now >= self.next_snapshot:
            self._queue(type="snapshot", data=self.tracks.snapshot(song_provider()))
            self.next_snapshot = now + 0.5
        if self.pending:
            try:
                sent = self.conn.send(self.pending)
            except BlockingIOError:
                return
            if sent == 0:
                raise ConnectionError()
            del self.pending[:sent]


class Server:
    def __init__(self, key, port=PORT):
        if not isinstance(key, bytes) or len(key) != 32:
            raise ValueError("invalid key")
        self._key = key
        self._session = None
        self._listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            # Do not use SO_REUSEADDR on Windows, where it allows port sharing.
            if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                self._listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            else:
                self._listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            self._listener.bind(("127.0.0.1", port))
            self._listener.listen(1)
            self._listener.setblocking(False)
            self.port = self._listener.getsockname()[1]
        except Exception:
            self._listener.close()
            raise

    def tick(self, song_provider):
        now = time.monotonic()
        # A permission change may close a connection and open a fresh one
        # before this tick. Process the old close before accepting its successor.
        if self._session is not None:
            self._poll(song_provider, now)
        try:
            conn, _ = self._listener.accept()
        except OSError:
            return
        if self._session is not None:
            conn.close()
            return
        try:
            conn.setblocking(False)
            conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            self._session = _Session(conn, self._key, now)
        except Exception:
            conn.close()
            return
        self._poll(song_provider, now)

    def _poll(self, song_provider, now):
        try:
            self._session.poll(song_provider, now)
        except Exception:
            # Invalid data, disconnects and transient Live errors end this
            # session. Never send exceptions, keys or paths to the client.
            self._drop_session()

    def _drop_session(self):
        if self._session is not None:
            self._session.conn.close()
            self._session = None

    def close(self):
        self._drop_session()
        self._listener.close()
