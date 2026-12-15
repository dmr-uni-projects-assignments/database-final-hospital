import os
import time
import zlib
from typing import Optional
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, Header, HTTPException
from mysql.connector import Error
from pydantic import BaseModel, EmailStr
from fastapi.security import APIKeyHeader

from db import get_connection

load_dotenv()

STARTUP_TS = int(time.time())
AUTH_SALT = os.getenv("AUTH_SALT", "clinic67")

router = APIRouter(prefix="/auth", tags=["auth"])

auth_header_scheme = APIKeyHeader(name="Authorization", auto_error=False)

class RequestCodePayload(BaseModel):
    email: EmailStr


class VerifyCodePayload(BaseModel):
    user_id: int
    code: str


def generate_pass(user_id: int) -> str:
    payload = f"{STARTUP_TS}:{user_id}:{AUTH_SALT}".encode("utf-8")
    crc_val = zlib.crc32(payload) & 0xFFFFFFFF
    return f"{crc_val:08x}"


def fetch_user_with_roles(user_id: int) -> Optional[dict]:
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                u.userId,
                u.name,
                u.email,
                u.telNum,
                (p.userId IS NOT NULL) AS is_patient,
                (s.userId IS NOT NULL) AS is_staff,
                (d.userId IS NOT NULL) AS is_doctor,
                (n.userId IS NOT NULL) AS is_nurse,
                (m.userId IS NOT NULL) AS is_management,
                m.roleTitle AS management_role
            FROM `User` u
            LEFT JOIN Patient p ON p.userId = u.userId
            LEFT JOIN Staff s ON s.userId = u.userId
            LEFT JOIN Doctor d ON d.userId = u.userId
            LEFT JOIN Nurse n ON n.userId = u.userId
            LEFT JOIN Management m ON m.userId = u.userId
            WHERE u.userId = %s
            """,
            (user_id,),
        )
        return cursor.fetchone()
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Database error: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.post("/request-code")
def request_2fa_code(body: RequestCodePayload):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT userId, name, email FROM `User` WHERE email = %s",
            (body.email,),
        )
        user = cursor.fetchone()

        if not user:
            default_name = body.email.split("@")[0]
            cursor.execute(
                "INSERT INTO `User` (name, email, telNum) VALUES (%s, %s, NULL)",
                (default_name, body.email),
            )
            new_user_id = cursor.lastrowid
            cursor.execute(
                """
                INSERT INTO Patient (userId, dob, gender, address, emergencyContact)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (new_user_id, "2000-01-01", "Unspecified", "TBD", 628000000000),
            )
            conn.commit()
            user_id = new_user_id
        else:
            user_id = user["userId"]

        code = generate_pass(user_id)
        return {
            "user_id": user_id,
            "email": body.email,
            "code": code,
        }
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Auth request failed: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.post("/verify-code")
def verify_2fa_code(body: VerifyCodePayload):
    user = fetch_user_with_roles(body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    expected = generate_pass(body.user_id)
    if body.code.strip().lower() != expected:
        raise HTTPException(status_code=401, detail="Invalid or expired 2FA code")

    token = f"{body.user_id}:{expected}"
    return {
        "token": token,
        "user": user,
    }


def get_current_user(authorization: Optional[str] = Depends(auth_header_scheme)) -> dict:
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization header")

    raw_token = authorization.removeprefix("Bearer ").strip()
    if ":" not in raw_token:
        raise HTTPException(status_code=401, detail="Invalid token format; expected userid:pass")

    user_id_str, provided_pass = raw_token.split(":", 1)
    try:
        user_id = int(user_id_str)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid user ID in token") from exc

    expected_pass = generate_pass(user_id)
    if provided_pass.strip().lower() != expected_pass:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user = fetch_user_with_roles(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists")

    return user