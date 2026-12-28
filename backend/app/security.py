import hashlib
import hmac
import secrets
from base64 import urlsafe_b64encode

from cryptography.fernet import Fernet, MultiFernet
from pydantic import SecretStr


def new_token() -> str:
    """256 random bits. Also a valid PKCE verifier."""
    return secrets.token_urlsafe(32)


def digest(value: str) -> bytes:
    """Fast hash, suitable only because every input is a 256-bit random token."""
    return hashlib.sha256(value.encode()).digest()


def pkce_challenge(verifier: str) -> str:
    return urlsafe_b64encode(digest(verifier)).rstrip(b"=").decode()


def verify_pkce(verifier: str, challenge: str) -> bool:
    return hmac.compare_digest(pkce_challenge(verifier), challenge)


class TokenCipher:
    """Encrypts GitHub tokens at rest."""

    def __init__(self, keys: list[SecretStr]) -> None:
        self._fernet = MultiFernet([Fernet(key.get_secret_value()) for key in keys])

    def encrypt(self, token: str) -> bytes:
        return self._fernet.encrypt(token.encode())

    def decrypt(self, token: bytes) -> str:
        return self._fernet.decrypt(token).decode()
