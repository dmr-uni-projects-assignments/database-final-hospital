from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel

from auth import get_current_user
from db import get_connection

router = APIRouter(prefix="/doctors", tags=["doctors"])


class CreateMedicalRecordPayload(BaseModel):
    patient_id: int
    appointment_id: Optional[int] = None
    created_date: Optional[date] = None
    diagnosis: str
    notes: Optional[str] = None


class AssignAppointmentPayload(BaseModel):
    appointment_id: Optional[int] = None


class UpdateMedicalRecordPayload(BaseModel):
    diagnosis: Optional[str] = None
    notes: Optional[str] = None
    appointment_id: Optional[int] = None


def require_doctor(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_doctor"):
        raise HTTPException(status_code=403, detail="Doctor access required")
    return current_user


def _verify_appointment_for_patient(cursor, appointment_id: int, patient_id: int) -> None:
    cursor.execute(
        "SELECT aptId, patientId FROM Appointment WHERE aptId = %s",
        (appointment_id,),
    )
    apt = cursor.fetchone()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if apt["patientId"] != patient_id:
        raise HTTPException(
            status_code=400,
            detail="Appointment belongs to a different patient than the medical record",
        )


@router.get("/patients/{patient_id}/medical-records")
def view_patient_medical_records(
    patient_id: int,
    _doctor: dict = Depends(require_doctor),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT p.userId, u.name, u.email
            FROM Patient p
            JOIN `User` u ON u.userId = p.userId
            WHERE p.userId = %s
            """,
            (patient_id,),
        )
        patient = cursor.fetchone()
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not found")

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
                a.roomNo,
                a.status AS appointmentStatus
            FROM MedicalRecord mr
            LEFT JOIN Appointment a ON a.aptId = mr.appointmentId
            WHERE mr.patientId = %s
            ORDER BY mr.createdDate DESC, mr.recordId DESC
            """,
            (patient_id,),
        )
        records = cursor.fetchall()
        return {
            "patient": patient,
            "count": len(records),
            "medical_records": records,
        }
    except HTTPException:
        raise
    except Error as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch patient medical records: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()


@router.post("/medical-records", status_code=201)
def create_medical_record(
    body: CreateMedicalRecordPayload,
    _doctor: dict = Depends(require_doctor),
):
    record_date = body.created_date or date.today()
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute("SELECT userId FROM Patient WHERE userId = %s", (body.patient_id,))
        if not cursor.fetchone():
            conn.rollback()
            raise HTTPException(status_code=404, detail="Patient not found")

        if body.appointment_id is not None:
            _verify_appointment_for_patient(cursor, body.appointment_id, body.patient_id)

        cursor.execute(
            """
            INSERT INTO MedicalRecord (patientId, appointmentId, createdDate, diagnosis, notes)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                body.patient_id,
                body.appointment_id,
                record_date,
                body.diagnosis,
                body.notes,
            ),
        )
        new_record_id = cursor.lastrowid
        conn.commit()

        return {
            "message": "Medical record created",
            "medical_record": {
                "recordId": new_record_id,
                "patientId": body.patient_id,
                "appointmentId": body.appointment_id,
                "createdDate": str(record_date),
                "diagnosis": body.diagnosis,
                "notes": body.notes,
            },
        }
    except HTTPException:
        conn.rollback()
        raise
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail=f"Constraint error: {exc}") from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(
            status_code=500, detail=f"Failed to create medical record: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/medical-records/{record_id}/assign-appointment")
def assign_record_to_appointment(
    record_id: int,
    body: AssignAppointmentPayload,
    _doctor: dict = Depends(require_doctor),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute(
            "SELECT recordId, patientId, appointmentId FROM MedicalRecord WHERE recordId = %s FOR UPDATE",
            (record_id,),
        )
        record = cursor.fetchone()
        if not record:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Medical record not found")

        if body.appointment_id is not None:
            _verify_appointment_for_patient(cursor, body.appointment_id, record["patientId"])

        cursor.execute(
            "UPDATE MedicalRecord SET appointmentId = %s WHERE recordId = %s",
            (body.appointment_id, record_id),
        )
        conn.commit()

        return {
            "message": "Medical record appointment assignment updated",
            "recordId": record_id,
            "patientId": record["patientId"],
            "appointmentId": body.appointment_id,
        }
    except HTTPException:
        conn.rollback()
        raise
    except Error as exc:
        conn.rollback()
        raise HTTPException(
            status_code=500, detail=f"Failed to assign appointment: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/medical-records/{record_id}")
def update_medical_record(
    record_id: int,
    body: UpdateMedicalRecordPayload,
    _doctor: dict = Depends(require_doctor),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute(
            """
            SELECT recordId, patientId, appointmentId, createdDate, diagnosis, notes
            FROM MedicalRecord
            WHERE recordId = %s
            FOR UPDATE
            """,
            (record_id,),
        )
        record = cursor.fetchone()
        if not record:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Medical record not found")

        updates = []
        params = []

        if "diagnosis" in body.model_fields_set and body.diagnosis is not None:
            updates.append("diagnosis = %s")
            params.append(body.diagnosis)
        if "notes" in body.model_fields_set:
            updates.append("notes = %s")
            params.append(body.notes)
        if "appointment_id" in body.model_fields_set:
            if body.appointment_id is not None:
                _verify_appointment_for_patient(cursor, body.appointment_id, record["patientId"])
            updates.append("appointmentId = %s")
            params.append(body.appointment_id)

        if not updates:
            conn.rollback()
            raise HTTPException(status_code=400, detail="No fields provided to update")

        params.append(record_id)
        cursor.execute(
            f"UPDATE MedicalRecord SET {', '.join(updates)} WHERE recordId = %s",
            tuple(params),
        )
        conn.commit()

        cursor.execute(
            """
            SELECT recordId, patientId, appointmentId, createdDate, diagnosis, notes
            FROM MedicalRecord
            WHERE recordId = %s
            """,
            (record_id,),
        )
        updated = cursor.fetchone()
        return {"message": "Medical record updated", "medical_record": updated}
    except HTTPException:
        conn.rollback()
        raise
    except Error as exc:
        conn.rollback()
        raise HTTPException(
            status_code=500, detail=f"Failed to update medical record: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()
        
@router.get("/me/appointments")
def get_my_appointments(doctor: dict = Depends(require_doctor)):
    doctor_id = doctor["userId"]
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                a.aptId,
                a.patientId,
                a.doctorId,
                a.roomNo,
                a.aptDate,
                a.aptHour,
                a.status,
                a.description,
                pat_user.name AS patientName,
                pat_user.email AS patientEmail,
                rt.roomTypeName
            FROM Appointment a
            JOIN `User` pat_user ON pat_user.userId = a.patientId
            LEFT JOIN Room r ON r.roomNo = a.roomNo
            LEFT JOIN RoomType rt ON rt.roomTypeId = r.roomTypeId
            WHERE a.doctorId = %s
            ORDER BY a.aptDate DESC, a.aptHour DESC, a.aptId DESC
            """,
            (doctor_id,),
        )
        appointments = cursor.fetchall()

        if appointments:
            apt_ids = [apt["aptId"] for apt in appointments]
            placeholders = ", ".join(["%s"] * len(apt_ids))
            cursor.execute(
                f"""
                SELECT appointmentId, recordId
                FROM MedicalRecord
                WHERE appointmentId IN ({placeholders})
                ORDER BY recordId ASC
                """,
                tuple(apt_ids),
            )
            records_by_apt = {}
            for row in cursor.fetchall():
                records_by_apt.setdefault(row["appointmentId"], []).append(row["recordId"])

            for apt in appointments:
                apt["recordIds"] = records_by_apt.get(apt["aptId"], [])
        else:
            for apt in appointments:
                apt["recordIds"] = []

        return {
            "doctor_id": doctor_id,
            "count": len(appointments),
            "appointments": appointments,
        }
    except Error as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch assigned appointments: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()