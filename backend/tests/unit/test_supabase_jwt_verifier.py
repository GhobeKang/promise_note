import json
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx
import jwt
import pytest
import respx
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from jwt.algorithms import ECAlgorithm, RSAAlgorithm

from promise_archive.core.errors import ApiError
from promise_archive.integrations.supabase_jwt_verifier import (
    SupabaseJwtVerifier,
    VerifiedToken,
)

SUPABASE_URL = "https://project.supabase.co"
ISSUER = f"{SUPABASE_URL}/auth/v1"
AUDIENCE = "authenticated"
PUBLISHABLE_VALUE = "publishable-anon-value"
JWKS_URL = f"{ISSUER}/.well-known/jwks.json"
USER_URL = f"{ISSUER}/user"


@dataclass(frozen=True, slots=True)
class JwtKeyPair:
    kid: str
    algorithm: str
    private_key: rsa.RSAPrivateKey | ec.EllipticCurvePrivateKey
    public_jwk: dict[str, str]


@pytest.fixture
def rs256_key_pair() -> JwtKeyPair:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk: dict[str, str] = json.loads(
        RSAAlgorithm.to_jwk(private_key.public_key())
    )
    public_jwk["kid"] = "rsa-active"
    public_jwk["alg"] = "RS256"
    public_jwk["use"] = "sig"
    return JwtKeyPair("rsa-active", "RS256", private_key, public_jwk)


@pytest.fixture
def es256_key_pair() -> JwtKeyPair:
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_jwk: dict[str, str] = json.loads(
        ECAlgorithm.to_jwk(private_key.public_key())
    )
    public_jwk["kid"] = "ec-active"
    public_jwk["alg"] = "ES256"
    public_jwk["use"] = "sig"
    return JwtKeyPair("ec-active", "ES256", private_key, public_jwk)


def valid_claims() -> dict[str, str | int]:
    expires_at = datetime.now(UTC) + timedelta(minutes=5)
    return {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "exp": int(expires_at.timestamp()),
        "sub": "user-subject",
        "role": "authenticated",
    }


def sign_token(
    key_pair: JwtKeyPair,
    claims: Mapping[str, str | int],
    *,
    kid: str | None = None,
) -> str:
    headers = {"kid": key_pair.kid if kid is None else kid}
    return jwt.encode(
        dict(claims),
        key_pair.private_key,
        algorithm=key_pair.algorithm,
        headers=headers,
    )


def legacy_hs256_token() -> str:
    return jwt.encode(
        valid_claims(),
        "legacy-test-signing-value",
        algorithm="HS256",
        headers={"kid": "legacy"},
    )


def unsupported_none_token() -> str:
    return jwt.encode(
        valid_claims(),
        key="",
        algorithm="none",
        headers={"kid": "none"},
    )


def verifier(http_client: httpx.AsyncClient) -> SupabaseJwtVerifier:
    return SupabaseJwtVerifier(SUPABASE_URL, PUBLISHABLE_VALUE, http_client)


async def assert_rejected(
    verifier_under_test: SupabaseJwtVerifier,
    access_token: str,
    *,
    code: str = "invalid_token",
    status_code: int = 401,
    retryable: bool = False,
) -> ApiError:
    with pytest.raises(ApiError) as error_info:
        await verifier_under_test.verify(access_token)
    error = error_info.value
    assert error.code == code
    assert error.status_code == status_code
    assert error.retryable is retryable
    assert "legacy-test-signing-value" not in error.message
    assert "Bearer " not in error.message
    return error


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("key_fixture_name", "expected_algorithm"),
    [("rs256_key_pair", "RS256"), ("es256_key_pair", "ES256")],
)
async def test_verify_accepts_valid_asymmetric_token_when_claims_match(
    request: pytest.FixtureRequest, key_fixture_name: str, expected_algorithm: str
) -> None:
    # Given: Supabase publishes the matching asymmetric signing key
    key_pair = request.getfixturevalue(key_fixture_name)
    assert isinstance(key_pair, JwtKeyPair)
    access_token = sign_token(key_pair, valid_claims())
    with respx.mock(assert_all_called=True) as router:
        route = router.get(JWKS_URL).mock(
            return_value=httpx.Response(200, json={"keys": [key_pair.public_jwk]})
        )

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            result = await verifier(http_client).verify(access_token)

    # Then: the claims are accepted and JWKS is fetched once
    assert isinstance(result, VerifiedToken)
    assert result.subject == "user-subject"
    assert result.role == "authenticated"
    assert result.issuer == ISSUER
    assert result.audience == AUDIENCE
    assert route.call_count == 1
    assert key_pair.algorithm == expected_algorithm


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("claim_name", "claim_value", "expected_code", "expected_status"),
    [
        (
            "exp",
            int((datetime.now(UTC) - timedelta(minutes=1)).timestamp()),
            "invalid_token",
            401,
        ),
        ("aud", "wrong-audience", "invalid_token", 401),
        ("iss", "https://wrong.example/auth/v1", "invalid_token", 401),
        ("role", "anon", "forbidden", 403),
    ],
)
async def test_verify_rejects_invalid_registered_claim_when_claim_is_wrong(
    rs256_key_pair: JwtKeyPair,
    claim_name: str,
    claim_value: str | int,
    expected_code: str,
    expected_status: int,
) -> None:
    # Given: a signed token with one invalid registered claim
    claims = valid_claims()
    claims[claim_name] = claim_value
    access_token = sign_token(rs256_key_pair, claims)
    with respx.mock(assert_all_called=True) as router:
        router.get(JWKS_URL).mock(
            return_value=httpx.Response(200, json={"keys": [rs256_key_pair.public_jwk]})
        )

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            verifier_under_test = verifier(http_client)
            await assert_rejected(
                verifier_under_test,
                access_token,
                code=expected_code,
                status_code=expected_status,
            )

    # Then: the verifier refused the token through a typed auth error


@pytest.mark.asyncio
async def test_verify_rejects_missing_kid_when_token_header_has_no_key_id(
    rs256_key_pair: JwtKeyPair,
) -> None:
    # Given: a signed token without a key identifier
    access_token = jwt.encode(
        valid_claims(),
        rs256_key_pair.private_key,
        algorithm="RS256",
        headers={"typ": "JWT"},
    )
    with respx.mock(assert_all_called=False) as router:
        route = router.get(JWKS_URL)

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            await assert_rejected(verifier(http_client), access_token)

    # Then: JWKS was not fetched for an unrouteable token
    assert route.call_count == 0


@pytest.mark.asyncio
async def test_verify_refreshes_jwks_once_when_kid_is_unknown(
    rs256_key_pair: JwtKeyPair,
) -> None:
    # Given: Supabase does not publish the token key even after refresh
    unknown_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    unknown_pair = JwtKeyPair(
        "unknown-rsa", "RS256", unknown_key, rs256_key_pair.public_jwk
    )
    access_token = sign_token(unknown_pair, valid_claims())
    with respx.mock(assert_all_called=True) as router:
        route = router.get(JWKS_URL).mock(
            side_effect=[
                httpx.Response(200, json={"keys": [rs256_key_pair.public_jwk]}),
                httpx.Response(200, json={"keys": [rs256_key_pair.public_jwk]}),
            ]
        )

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            await assert_rejected(verifier(http_client), access_token)

    # Then: the verifier performed the initial fetch plus exactly one refresh
    assert route.call_count == 2


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "access_token", [unsupported_none_token(), legacy_hs256_token()]
)
async def test_verify_rejects_unsupported_algorithm_when_legacy_mode_is_disabled(
    access_token: str,
) -> None:
    # Given: a token using an algorithm outside the production asymmetric allowlist
    with respx.mock(assert_all_called=False) as router:
        jwks_route = router.get(JWKS_URL)
        user_route = router.get(USER_URL)

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            await assert_rejected(verifier(http_client), access_token)

    # Then: neither JWKS nor legacy user verification is called
    assert jwks_route.call_count == 0
    assert user_route.call_count == 0


@pytest.mark.asyncio
async def test_verify_refreshes_jwks_when_rotation_introduces_new_kid(
    rs256_key_pair: JwtKeyPair,
) -> None:
    # Given: the verifier cached an old key set and Supabase rotates to a new kid
    new_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    new_public_jwk: dict[str, str] = json.loads(
        RSAAlgorithm.to_jwk(new_private_key.public_key())
    )
    new_public_jwk["kid"] = "rsa-rotated"
    new_public_jwk["alg"] = "RS256"
    new_public_jwk["use"] = "sig"
    rotated_pair = JwtKeyPair("rsa-rotated", "RS256", new_private_key, new_public_jwk)
    old_access_token = sign_token(rs256_key_pair, valid_claims())
    new_access_token = sign_token(rotated_pair, valid_claims())
    with respx.mock(assert_all_called=True) as router:
        route = router.get(JWKS_URL).mock(
            side_effect=[
                httpx.Response(200, json={"keys": [rs256_key_pair.public_jwk]}),
                httpx.Response(200, json={"keys": [new_public_jwk]}),
            ]
        )

        # When: a new token kid appears before cache expiry
        async with httpx.AsyncClient() as http_client:
            verifier_under_test = SupabaseJwtVerifier(
                SUPABASE_URL,
                PUBLISHABLE_VALUE,
                http_client,
                jwks_ttl_seconds=999,
            )
            old_result = await verifier_under_test.verify(old_access_token)
            new_result = await verifier_under_test.verify(new_access_token)

    # Then: exactly one refresh resolves the rotated key within the bounded TTL
    assert old_result.subject == "user-subject"
    assert new_result.subject == "user-subject"
    assert route.call_count == 2


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("network_error", "expected_code", "expected_status", "expected_message"),
    [
        (
            httpx.ConnectTimeout("jwks timed out"),
            "upstream_timeout",
            504,
            "Authentication service timed out.",
        ),
        (
            httpx.ConnectError("jwks transport failed"),
            "upstream_unavailable",
            502,
            "Authentication service is unavailable.",
        ),
    ],
)
async def test_verify_returns_retryable_auth_error_when_jwks_fetch_fails(
    rs256_key_pair: JwtKeyPair,
    network_error: httpx.HTTPError,
    expected_code: str,
    expected_status: int,
    expected_message: str,
) -> None:
    # Given: the token is asymmetric but the auth JWKS endpoint is unavailable
    access_token = sign_token(rs256_key_pair, valid_claims())
    with respx.mock(assert_all_called=True) as router:
        router.get(JWKS_URL).mock(side_effect=network_error)

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            error = await assert_rejected(
                verifier(http_client),
                access_token,
                code=expected_code,
                status_code=expected_status,
                retryable=True,
            )

    # Then: the public error is typed and redacted
    assert error.message == expected_message
    assert error.details is None


@pytest.mark.asyncio
async def test_legacy_hs256_accepts_when_enabled_and_auth_user_accepts() -> None:
    # Given: legacy mode is enabled and Supabase Auth accepts the bearer token
    access_token = legacy_hs256_token()
    with respx.mock(assert_all_called=True) as router:
        route = router.get(USER_URL).mock(
            return_value=httpx.Response(
                200, json={"id": "legacy-user-subject", "role": "authenticated"}
            )
        )

        # When: the bearer token is verified through /auth/v1/user
        async with httpx.AsyncClient() as http_client:
            result = await SupabaseJwtVerifier(
                SUPABASE_URL,
                PUBLISHABLE_VALUE,
                http_client,
                allow_legacy_hs256=True,
            ).verify(access_token)

    # Then: the publishable key and user bearer token were forwarded
    assert result.subject == "legacy-user-subject"
    assert result.role == "authenticated"
    request = route.calls.last.request
    assert request.headers["apikey"] == PUBLISHABLE_VALUE
    assert request.headers["authorization"] == f"Bearer {access_token}"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("response", "expected_code", "expected_status", "retryable"),
    [
        (
            httpx.Response(401, json={"message": "invalid bearer"}),
            "invalid_token",
            401,
            False,
        ),
        (
            httpx.Response(500, json={"message": "temporary"}),
            "upstream_unavailable",
            502,
            True,
        ),
    ],
)
async def test_verify_rejects_legacy_hs256_when_user_endpoint_rejects(
    response: httpx.Response,
    expected_code: str,
    expected_status: int,
    retryable: bool,
) -> None:
    # Given: legacy mode is enabled but Supabase Auth rejects the bearer token
    access_token = legacy_hs256_token()
    with respx.mock(assert_all_called=True) as router:
        router.get(USER_URL).mock(return_value=response)

        # When: the bearer token is verified through /auth/v1/user
        async with httpx.AsyncClient() as http_client:
            verifier_under_test = SupabaseJwtVerifier(
                SUPABASE_URL,
                PUBLISHABLE_VALUE,
                http_client,
                allow_legacy_hs256=True,
            )
            await assert_rejected(
                verifier_under_test,
                access_token,
                code=expected_code,
                status_code=expected_status,
                retryable=retryable,
            )

    # Then: the legacy token is not accepted


@pytest.mark.asyncio
async def test_legacy_hs256_returns_timeout_when_auth_user_times_out() -> None:
    # Given: legacy mode is enabled and the Supabase Auth user endpoint times out
    access_token = legacy_hs256_token()
    with respx.mock(assert_all_called=True) as router:
        router.get(USER_URL).mock(side_effect=httpx.ReadTimeout("legacy user timeout"))

        # When: the bearer token is verified through /auth/v1/user
        async with httpx.AsyncClient() as http_client:
            verifier_under_test = SupabaseJwtVerifier(
                SUPABASE_URL,
                PUBLISHABLE_VALUE,
                http_client,
                allow_legacy_hs256=True,
            )
            await assert_rejected(
                verifier_under_test,
                access_token,
                code="upstream_timeout",
                status_code=504,
                retryable=True,
            )

    # Then: the timeout is reported without exposing token material


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "claims_override",
    [
        {"exp": None},
        {"sub": None},
        {"role": None},
        {"sub": ""},
    ],
)
async def test_verify_rejects_missing_required_claims_and_blank_subject(
    rs256_key_pair: JwtKeyPair, claims_override: dict[str, None | str]
) -> None:
    # Given: a signed token missing a required auth claim or valid subject
    claims = valid_claims()
    for claim_name, claim_value in claims_override.items():
        if claim_value is None:
            del claims[claim_name]
        else:
            claims[claim_name] = claim_value
    access_token = sign_token(rs256_key_pair, claims)
    with respx.mock(assert_all_called=True) as router:
        router.get(JWKS_URL).mock(
            return_value=httpx.Response(200, json={"keys": [rs256_key_pair.public_jwk]})
        )

        # When: the bearer token is verified
        async with httpx.AsyncClient() as http_client:
            await assert_rejected(verifier(http_client), access_token)

    # Then: the token is rejected before a request context can be created
