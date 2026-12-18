"""The host lease and snapshot store in canvas_server.py.

A pane that hosts the room holds a 15 s lease and renews it by beats; once it lapses another pane
takes over under a new epoch, and the old holder's beats and snapshot uploads are refused.
"""
import json
import stat
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from hermes_ripple.canvas_tools import canvas_server

cs = canvas_server()

T0 = 1_000_000.0


class LeaseTest(unittest.TestCase):
    def setUp(self):
        self.store = cs.Store(Path(tempfile.mkdtemp()))

    def test_first_claim_wins_and_later_claims_are_refused_while_it_beats(self):
        a = self.store.claim_host("A", now=T0)
        self.assertEqual(a, {"granted": True, "hostPeerId": "A", "epoch": 1, "leaseUntil": T0 + cs.HOST_LEASE})
        b = self.store.claim_host("B", now=T0 + 5)
        self.assertEqual((b["granted"], b["hostPeerId"], b["epoch"]), (False, "A", 1))
        self.assertTrue(self.store.beat_host("A", 1, now=T0 + 10)["granted"])
        self.assertFalse(self.store.claim_host("B", now=T0 + 20)["granted"])  # renewed to T0+25

    def test_same_peer_reclaims_without_a_new_epoch(self):
        self.store.claim_host("A", now=T0)
        again = self.store.claim_host("A", now=T0 + 3)
        self.assertEqual((again["granted"], again["epoch"], again["leaseUntil"]), (True, 1, T0 + 3 + cs.HOST_LEASE))

    def test_a_lapsed_lease_goes_to_the_next_claimant_and_fences_the_old_holder(self):
        self.store.claim_host("A", now=T0)
        self.assertTrue(self.store.put_snapshot("A", 1, b"a-state"))
        b = self.store.claim_host("B", now=T0 + cs.HOST_LEASE)  # expiry is inclusive
        self.assertEqual((b["granted"], b["hostPeerId"], b["epoch"]), (True, "B", 2))
        stale = self.store.beat_host("A", 1, now=T0 + cs.HOST_LEASE + 1)
        self.assertEqual((stale["granted"], stale["hostPeerId"], stale["epoch"]), (False, "B", 2))
        self.assertFalse(self.store.put_snapshot("A", 1, b"stale"))
        self.assertEqual(self.store.snapshot(), b"a-state")  # what B starts from
        self.assertTrue(self.store.put_snapshot("B", 2, b"b-state"))
        self.assertEqual(self.store.snapshot(), b"b-state")
        # A comes back: a fresh claim makes it a guest, not a second host
        self.assertFalse(self.store.claim_host("A", now=T0 + cs.HOST_LEASE + 2)["granted"])

    def test_beat_after_lapse_renews_when_nobody_took_over(self):
        self.store.claim_host("A", now=T0)
        late = self.store.beat_host("A", 1, now=T0 + 60)
        self.assertEqual((late["granted"], late["epoch"], late["leaseUntil"]), (True, 1, T0 + 60 + cs.HOST_LEASE))

    def test_beat_needs_the_matching_epoch(self):
        self.store.claim_host("A", now=T0)
        self.assertFalse(self.store.beat_host("A", 2, now=T0 + 1)["granted"])
        self.assertFalse(self.store.beat_host("B", 1, now=T0 + 1)["granted"])

    def test_state_files_are_private(self):
        self.store.claim_host("A", now=T0)
        self.store.put_snapshot("A", 1, b"x")
        for name in ("host.json", "snapshot.bin"):
            self.assertEqual(stat.S_IMODE((self.store.root / name).stat().st_mode), 0o600, name)


class HttpTest(unittest.TestCase):
    """The same lease through the routes the canvas calls, with the per-launch token."""

    @classmethod
    def setUpClass(cls):
        dist = Path(tempfile.mkdtemp())
        (dist / "index.html").write_text("<html><head></head></html>")
        cls.srv = cs.CanvasServer(dist, cs.Store(Path(tempfile.mkdtemp()))).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.stop()

    def call(self, method, path, body=None, *, token=True, ripple=True, raw=None):
        headers = {"authorization": f"Bearer {self.srv.token}"} if token else {}
        if ripple:
            headers["x-ripple"] = "1"
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        req = urllib.request.Request(self.srv.origin + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def test_lease_and_snapshot_routes(self):
        self.assertEqual(self.call("POST", "/api/host/claim", {"peerId": "A"}, token=False)[0], 401)
        self.assertEqual(self.call("POST", "/api/host/claim", {"peerId": "A"}, ripple=False)[0], 403)
        self.assertEqual(self.call("GET", "/api/snapshot")[0], 204)

        code, body = self.call("POST", "/api/host/claim", {"peerId": "A"})
        lease = json.loads(body)
        self.assertEqual((code, lease["granted"], lease["hostPeerId"]), (200, True, "A"))
        epoch = lease["epoch"]
        self.assertFalse(json.loads(self.call("POST", "/api/host/claim", {"peerId": "B"})[1])["granted"])
        self.assertTrue(json.loads(self.call("POST", "/api/host/beat", {"peerId": "A", "epoch": epoch})[1])["granted"])
        self.assertFalse(json.loads(self.call("POST", "/api/host/beat", {"peerId": "B", "epoch": epoch})[1])["granted"])

        self.assertEqual(self.call("PUT", f"/api/snapshot?peerId=A&epoch={epoch}", raw=b"\x00loro")[0], 200)
        self.assertEqual(self.call("PUT", f"/api/snapshot?peerId=B&epoch={epoch}", raw=b"nope")[0], 409)
        self.assertEqual(self.call("GET", "/api/snapshot"), (200, b"\x00loro"))


if __name__ == "__main__":
    unittest.main()
