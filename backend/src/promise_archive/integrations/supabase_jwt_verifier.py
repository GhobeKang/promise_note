"""Supabase JWT verification with bounded JWKS caching."""

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Final

import httpx
import jwt
from jwt import InvalidTokenError

from promise_archive.core.errors import ApiError

ALLOWED_ALGORITHMS: Final[frozenset[str]] = frozenset({"ES256", "RS256"})


@dataclass(frozen=True, slots=True)
class VerifiedToken:
    """Claims accepted at the authentication boundary."""

    subject: str
    role: str
    issuer: str
    audience: str
    expires_at: int
    access_token: str


class SupabaseJwtVerifier:
    """Verify asymmetric Supabase tokens and optional legacy HS256 sessions."""

    def __init__(
        self,
        supabase_url: str,
        publishable_key: str,
        http_client: httpx.AsyncClient,
        *,
        issuer: str | None = None,
        audience: str = "authenticated",
        allow_legacy_hs256: bool = False,
        jwks_ttl_seconds: int = 600,
    ) -> None:
        self._base_url = supabase_url.rstrip("/")
        self._publishable_key = publishable_key
        self._http_client = http_client
        self._issuer = issuer or f"{self._base_url}/auth/v1"
        self._audience = audience
        self._allow_legacy_hs256 = allow_legacy_hs256
        self._jwks_ttl_seconds = min(max(jwks_ttl_seconds, 1), 600)
        self._jwks: tuple[dict[str, object], ...] = ()
        self._jwks_loaded_at = 0.0

    async def verify(self, access_token: str) -> VerifiedToken:
        """Verify one bearer token, refreshing once for an unknown key id."""
        header = self._decode_header(access_token)
        algorithm = header.get("alg")
        if algorithm == "HS256":
            if not self._allow_legacy_hs256:
                raise ApiError("invalid_token", "Authentication failed.", 401)
            return await self._verify_legacy(access_token)
        if not isinstance(algorithm, str) or algorithm not in ALLOWED_ALGORITHMS:
            raise ApiError("invalid_token", "Authentication failed.", 401)
        key_id = header.get("kid")
        if not isinstance(key_id, str) or not key_id:
            raise ApiError("invalid_token", "Authentication failed.", 401)
        keys = await self._get_jwks()
        key = self._find_key(keys, key_id, algorithm)
        if key is None:
            keys = await self._refresh_jwks()
            key = self._find_key(keys, key_id, algorithm)
        if key is None:
            raise ApiError("invalid_token", "Authentication failed.", 401)
        try:
            signing_key = jwt.algorithms.get_default_algorithms()[algorithm].from_jwk(
                json.dumps(key)
            )
            claims = jwt.decode(
                access_token,
                signing_key,
                algorithms=[algorithm],
                audience=self._audience,
                issuer=self._issuer,
                options={"require": ["exp", "sub", "role", "iss", "aud"]},
            )
        except (InvalidTokenError, KeyError, ValueError, TypeError) as error:
            raise ApiError("invalid_token", "Authentication failed.", 401) from error
        return self._claims(access_token, claims)

    def _decode_header(self, access_token: str) -> dict[str, object]:
        try:
            header = jwt.get_unverified_header(access_token)
        except InvalidTokenError as error:
            raise ApiError("invalid_token", "Authentication failed.", 401) from error
        return {str(key): value for key, value in header.items()}

    async def _get_jwks(self) -> tuple[dict[str, object], ...]:
        now = datetime.now(UTC).timestamp()
        if self._jwks and now - self._jwks_loaded_at < self._jwks_ttl_seconds:
            return self._jwks
        return await self._refresh_jwks()

    async def _refresh_jwks(self) -> tuple[dict[str, object], ...]:
        try:
            response = await self._http_client.get(
                f"{self._base_url}/auth/v1/.well-known/jwks.json",
                headers={"apikey": self._publishable_key},
            )
            response.raise_for_status()
            body = response.json()
            raw_keys = body.get("keys") if isinstance(body, dict) else None
            if not isinstance(raw_keys, list):
                raise ValueError("invalid jwks")
            keys = tuple(item for item in raw_keys if isinstance(item, dict))
        except httpx.TimeoutException as error:
            raise ApiError(
                "upstream_timeout", "Authentication service timed out.", 504, True
            ) from error
        except httpx.HTTPError as error:
            raise ApiError(
                "upstream_unavailable",
                "Authentication service is unavailable.",
                502,
                True,
            ) from error
        except ValueError as error:
            raise ApiError(
                "upstream_unavailable",
                "Authentication service is unavailable.",
                502,
                True,
            ) from error
        self._jwks = keys
        self._jwks_loaded_at = datetime.now(UTC).timestamp()
        return keys

    @staticmethod
    def _find_key(
        keys: tuple[dict[str, object], ...], key_id: str, algorithm: str
    ) -> dict[str, str] | None:
        for key in keys:
            if (
                key.get("kid") == key_id
                and key.get("alg") == algorithm
                and isinstance(key.get("kty"), str)
            ):
                return {
                    str(name): str(value)
                    for name, value in key.items()
                    if isinstance(value, (str, int))
                }
        return None

    async def _verify_legacy(self, access_token: str) -> VerifiedToken:
        try:
            response = await self._http_client.get(
                f"{self._base_url}/auth/v1/user",
                headers={
                    "apikey": self._publishable_key,
                    "Authorization": f"Bearer {access_token}",
                },
            )
            response.raise_for_status()
            body = response.json()
            subject = body.get("id") if isinstance(body, dict) else None
            role = body.get("role", "authenticated") if isinstance(body, dict) else None
            if not isinstance(subject, str) or not isinstance(role, str):
                raise ValueError("invalid user response")
        except httpx.TimeoutException as error:
            raise ApiError(
                "upstream_timeout", "Authentication service timed out.", 504, True
            ) from error
        except httpx.HTTPStatusError as error:
            if error.response.status_code in {401, 403}:
                raise ApiError(
                    "invalid_token", "Authentication failed.", 401
                ) from error
            raise ApiError(
                "upstream_unavailable",
                "Authentication service is unavailable.",
                502,
                True,
            ) from error
        except httpx.HTTPError as error:
            raise ApiError(
                "upstream_unavailable",
                "Authentication service is unavailable.",
                502,
                True,
            ) from error
        except ValueError as error:
            raise ApiError("invalid_token", "Authentication failed.", 401) from error
        return VerifiedToken(
            subject, role, self._issuer, self._audience, 0, access_token
        )

    def _claims(
        self, access_token: str, claims: dict[str, str | int | bool | None]
    ) -> VerifiedToken:
        subject_value = claims.get("sub")
        role_value = claims.get("role")
        issuer_value = claims.get("iss")
        audience_value = claims.get("aud")
        expires_at = claims.get("exp")
        if (
            not isinstance(subject_value, str)
            or not isinstance(role_value, str)
            or not isinstance(issuer_value, str)
            or not isinstance(audience_value, str)
            or not isinstance(expires_at, int)
            or not subject_value.strip()
        ):
            raise ApiError("invalid_token", "Authentication failed.", 401)
        if role_value != "authenticated":
            raise ApiError("forbidden", "Insufficient permissions.", 403)
        return VerifiedToken(
            subject_value,
            role_value,
            issuer_value,
            audience_value,
            expires_at,
            access_token,
        )
