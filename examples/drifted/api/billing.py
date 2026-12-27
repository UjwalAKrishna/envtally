import hashlib
import hmac
import os

STRIPE_API_KEY = os.environ["STRIPE_API_KEY"]
WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET", "")


def is_signed(payload: bytes, signature: str) -> bool:
    expected = hmac.new(WEBHOOK_SECRET.encode(), payload, hashlib.sha256)
    return hmac.compare_digest(expected.hexdigest(), signature)
