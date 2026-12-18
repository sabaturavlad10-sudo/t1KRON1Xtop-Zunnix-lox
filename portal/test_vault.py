from unittest import TestCase
from cryptography.exceptions import InvalidTag
from vault import BytesIO, zipfile, seal, unseal, validate


class VaultTest(TestCase):
    def test_roundtrip(self):
        data = BytesIO()
        with zipfile.ZipFile(data, "w") as z:
            z.writestr("eh.dump", b"PGDMP")
            z.writestr("rpc.sql", b"eh_api eh_roster_sample")
            z.writestr("eh-evidence/1/" + "a" * 36 + ".jpg", b"image")
        blob = seal(data.getvalue(), "offline fixture")
        self.assertEqual(validate(unseal(blob, "offline fixture")), 1)
        with self.assertRaises(InvalidTag):
            unseal(blob, "wrong")
        with self.assertRaises(InvalidTag):
            unseal(blob[:-1] + bytes([blob[-1] ^ 1]), "offline fixture")
        with zipfile.ZipFile(data, "a") as z:
            z.writestr("../unsafe", "test")
        with self.assertRaises(ValueError):
            validate(data.getvalue())
