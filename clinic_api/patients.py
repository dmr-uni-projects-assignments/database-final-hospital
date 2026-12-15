from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel, EmailStr

from auth import get_current_user
from db import get_connection

router = APIRouter(prefix="/patients", tags=["patients"])


class UpdatePatientProfilePayload(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    tel_num: Optional[int] = None
    dob: Optional[date] = None
    gender: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[int] = None


def require_patient(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_patient"):
        raise HTTPException(status_code=403, detail="Patient access required")
    return current_user


@router.get("/me/medical-records")
def get_my_medical_records(current_user: dict = Depends(require_patient)):
    user_id = current_user["userId"]
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                mr.recordId,
                mr.patientId,
                mr.appointmentId,
                mr.createdDate,
                mr.diagnosis,
                mr.notes,
                a.aptDate,
                a.aptHour,
                a.status AS appointmentStatus,
                doc_user.name AS doctorName
            FROM MedicalRecord mr
            LEFT JOIN Appointment a ON a.aptId = mr.appointmentId
            LEFT JOIN `User` doc_user ON doc_user.userId = a.doctorId
            WHERE mr.patientId = %s
            ORDER BY mr.createdDate DESC, mr.recordId DESC
            """,
            (user_id,),
        )
        records = cursor.fetchall()
        return {
            "patient_id": user_id,
            "count": len(records),
            "medical_records": records,
        }
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to fetch medical records: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/me")
def update_my_account(
    body: UpdatePatientProfilePayload,
    current_user: dict = Depends(require_patient),
):
    user_id = current_user["userId"]

    user_updates = []
    user_params = []
    if body.name is not None:
        user_updates.append("name = %s")
        user_params.append(body.name)
    if body.email is not None:
        user_updates.append("email = %s")
        user_params.append(body.email)
    if body.tel_num is not None:
        user_updates.append("telNum = %s")
        user_params.append(body.tel_num)

    patient_updates = []
    patient_params = []
    if body.dob is not None:
        patient_updates.append("dob = %s")
        patient_params.append(body.dob)
    if body.gender is not None:
        patient_updates.append("gender = %s")
        patient_params.append(body.gender)
    if body.address is not None:
        patient_updates.append("address = %s")
        patient_params.append(body.address)
    if body.emergency_contact is not None:
        patient_updates.append("emergencyContact = %s")
        patient_params.append(body.emergency_contact)

    if not user_updates and not patient_updates:
        raise HTTPException(status_code=400, detail="No fields provided to update")

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        if user_updates:
            user_params.append(user_id)
            cursor.execute(
                f"UPDATE `User` SET {', '.join(user_updates)} WHERE userId = %s",
                tuple(user_params),
            )

        if patient_updates:
            patient_params.append(user_id)
            cursor.execute(
                f"UPDATE Patient SET {', '.join(patient_updates)} WHERE userId = %s",
                tuple(patient_params),
            )

        conn.commit()

        cursor.execute(
            """
            SELECT
                u.userId,
                u.name,
                u.email,
                u.telNum,
                p.dob,
                p.gender,
                p.address,
                p.emergencyContact
            FROM `User` u
            JOIN Patient p ON p.userId = u.userId
            WHERE u.userId = %s
            """,
            (user_id,),
        )
        updated = cursor.fetchone()
        return {"message": "Account updated", "profile": updated}
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Update violates a constraint (such as duplicate email): {exc}",
        ) from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update account: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.delete("/me")
def delete_my_account(current_user: dict = Depends(require_patient)):
    user_id = current_user["userId"]
    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.start_transaction()

        cursor.execute("DELETE FROM MedicalRecord WHERE patientId = %s", (user_id,))
        deleted_records = cursor.rowcount
        cursor.execute("DELETE FROM Appointment WHERE patientId = %s", (user_id,))
        deleted_appointments = cursor.rowcount

        cursor.execute("DELETE FROM `User` WHERE userId = %s", (user_id,))
        if cursor.rowcount == 0:
            conn.rollback()
            raise HTTPException(status_code=404, detail="User not found")

        conn.commit()
        return {
            "message": "Account and all associated records deleted",
            "user_id": user_id,
            "deleted_appointments": deleted_appointments,
            "deleted_medical_records": deleted_records,
        }
    except HTTPException:
        conn.rollback()
        raise
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to delete account: {exc}") from exc
    finally:
        cursor.close()
        conn.close()