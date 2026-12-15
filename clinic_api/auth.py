from datetime import date
import os
import time
import zlib
from typing import Literal, Optional
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel, EmailStr

from db import get_connection

load_dotenv()

STARTUP_TS = int(time.time())
AUTH_SALT = os.getenv("AUTH_SALT", "dev-clinic-salt")

router = APIRouter(prefix="/auth", tags=["auth"])
bearer_scheme = HTTPBearer(auto_error=False)


class RequestCodePayload(BaseModel):
    email: EmailStr


class VerifyCodePayload(BaseModel):
    user_id: int
    code: str


class GuestRegisterPayload(BaseModel):
    name: str
    email: EmailStr
    tel_num: Optional[int] = None
    dob: date
    gender: str
    address: str
    emergency_contact: int


class AdminRegisterPayload(BaseModel):
    name: str
    email: EmailStr
    tel_num: Optional[int] = None
    role: Literal["patient", "doctor", "nurse", "management"]

    dob: Optional[date] = None
    gender: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[int] = None

    salary: Optional[float] = None
    hire_date: Optional[date] = None
    boss_id: Optional[int] = None

    specialization_id: Optional[int] = None

    shift_hours: Optional[str] = None
    ward_no: Optional[int] = None

    department_id: Optional[int] = None

def send_email(to_email: str, code: str) -> None:
    print(f"Email sent to {to_email}: Your CMS code is {code}")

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
                m.departmentId,
                dept.departmentName AS management_department
            FROM `User` u
            LEFT JOIN Patient p ON p.userId = u.userId
            LEFT JOIN Staff s ON s.userId = u.userId
            LEFT JOIN Doctor d ON d.userId = u.userId
            LEFT JOIN Nurse n ON n.userId = u.userId
            LEFT JOIN Management m ON m.userId = u.userId
            LEFT JOIN Department dept ON dept.departmentId = m.departmentId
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


def _validate_admin_payload(body: AdminRegisterPayload) -> None:
    if body.role == "patient":
        missing = [
            field
            for field, val in [
                ("dob", body.dob),
                ("gender", body.gender),
                ("address", body.address),
                ("emergency_contact", body.emergency_contact),
            ]
            if val is None
        ]
        if missing:
            raise HTTPException(
                status_code=422,
                detail=f"Missing required patient fields: {', '.join(missing)}",
            )
        return

    missing_staff = [
        field
        for field, val in [("salary", body.salary), ("hire_date", body.hire_date)]
        if val is None
    ]
    if missing_staff:
        raise HTTPException(
            status_code=422,
            detail=f"Missing required staff fields: {', '.join(missing_staff)}",
        )

    if body.role == "doctor" and body.specialization_id is None:
        raise HTTPException(status_code=422, detail="Missing specialization_id for doctor")
    if body.role == "nurse" and (body.shift_hours is None or body.ward_no is None):
        raise HTTPException(status_code=422, detail="Missing shift_hours or ward_no for nurse")
    if body.role == "management" and body.department_id is None:
        raise HTTPException(status_code=422, detail="Missing department_id for management")


@router.post("/register", status_code=201)
def register_guest(body: GuestRegisterPayload):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute(
            "INSERT INTO `User` (name, email, telNum) VALUES (%s, %s, %s)",
            (body.name, body.email, body.tel_num),
        )
        user_id = cursor.lastrowid
        cursor.execute(
            """
            INSERT INTO Patient (userId, dob, gender, address, emergencyContact)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (user_id, body.dob, body.gender, body.address, body.emergency_contact),
        )
        conn.commit()

        code = generate_pass(user_id)
        send_email(body.email, code)

        return {
            "user_id": user_id,
            "name": body.name,
            "email": body.email,
            "role": "patient",
            "code": code,
        }
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=409, detail=f"Email already exists or invalid data: {exc}"
        ) from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Registration failed: {exc}") from exc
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
            raise HTTPException(
                status_code=404,
                detail="User not found. Please register first via /auth/register.",
            )

        user_id = user["userId"]
        code = generate_pass(user_id)
        send_email(body.email, code)

        return {
            "user_id": user_id,
            "email": body.email,
            "code": code,
        }
    except HTTPException:
        raise
    except Error as exc:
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

    return {
        "token": f"{body.user_id}:{expected}",
        "user": user,
    }


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> dict:
    if credentials is None or not credentials.credentials:
        raise HTTPException(status_code=401, detail="Missing Authorization token")

    raw_token = credentials.credentials.strip()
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


def require_management(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_management"):
        raise HTTPException(status_code=403, detail="Management access required")
    return current_user


@router.post("/admin/register", status_code=201)
def register_by_admin(
    body: AdminRegisterPayload,
    _admin: dict = Depends(require_management),
):
    _validate_admin_payload(body)

    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute(
            "INSERT INTO `User` (name, email, telNum) VALUES (%s, %s, %s)",
            (body.name, body.email, body.tel_num),
        )
        new_user_id = cursor.lastrowid

        if body.role == "patient":
            cursor.execute(
                """
                INSERT INTO Patient (userId, dob, gender, address, emergencyContact)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (new_user_id, body.dob, body.gender, body.address, body.emergency_contact),
            )
        else:
            cursor.execute(
                """
                INSERT INTO Staff (userId, salary, hireDate, bossId)
                VALUES (%s, %s, %s, %s)
                """,
                (new_user_id, body.salary, body.hire_date, body.boss_id),
            )
            if body.role == "doctor":
                cursor.execute(
                    "INSERT INTO Doctor (userId, specializationId) VALUES (%s, %s)",
                    (new_user_id, body.specialization_id),
                )
            elif body.role == "nurse":
                cursor.execute(
                    "INSERT INTO Nurse (userId, shiftHours, wardNo) VALUES (%s, %s, %s)",
                    (new_user_id, body.shift_hours, body.ward_no),
                )
            elif body.role == "management":
                cursor.execute(
                    """
                    INSERT INTO Management (userId, departmentId)
                    VALUES (%s, %s)
                    """,
                    (new_user_id, body.department_id),
                )

        conn.commit()
        code = generate_pass(new_user_id)
        send_email(body.email, code)

        return {
            "user_id": new_user_id,
            "name": body.name,
            "email": body.email,
            "role": body.role,
            "code": code,
        }
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate email or invalid foreign key reference: {exc}",
        ) from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Admin registration failed: {exc}") from exc
    finally:
        cursor.close()
        conn.close()