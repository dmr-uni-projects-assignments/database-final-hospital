from datetime import date, datetime, time
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel

from auth import get_current_user
from db import get_connection

router = APIRouter(prefix="/appointments", tags=["appointments"])


class CreateAppointmentPayload(BaseModel):
    doctor_id: int
    room_no: int
    apt_date: date
    apt_hour: time
    description: Optional[str] = None
    patient_id: Optional[int] = None


class UpdateAppointmentStatusPayload(BaseModel):
    status: Literal["COMPLETED", "CANCELLED"]


def _is_strictly_hourly(apt_hour: time) -> bool:
    return apt_hour.minute == 0 and apt_hour.second == 0 and apt_hour.microsecond == 0


@router.get("/doctors")
def list_doctors_with_fees(_current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                d.userId AS doctorId,
                u.name AS doctorName,
                u.email,
                sp.specializationId,
                sp.specializationName,
                sp.consultFee
            FROM Doctor d
            JOIN `User` u ON u.userId = d.userId
            JOIN Specialization sp ON sp.specializationId = d.specializationId
            ORDER BY u.name ASC
            """
        )
        doctors = cursor.fetchall()
        return {"count": len(doctors), "doctors": doctors}
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load doctors: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/rooms")
def list_rooms(_current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                r.roomNo,
                r.isAvailable,
                rt.roomTypeId,
                rt.roomTypeName
            FROM Room r
            JOIN RoomType rt ON rt.roomTypeId = r.roomTypeId
            ORDER BY r.roomNo ASC
            """
        )
        rooms = cursor.fetchall()
        return {"count": len(rooms), "rooms": rooms}
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load rooms: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/availability")
def check_slot_availability(
    doctor_id: int = Query(...),
    room_no: int = Query(...),
    apt_date: date = Query(...),
    apt_hour: time = Query(...),
    _current_user: dict = Depends(get_current_user),
):
    if not _is_strictly_hourly(apt_hour):
        raise HTTPException(
            status_code=422,
            detail="Appointments must be on 1-hour boundaries (MM=00, SS=00)",
        )

    hour_str = apt_hour.strftime("%H:%M:%S")
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                d.userId AS doctorId,
                u.name AS doctorName,
                sp.specializationName,
                sp.consultFee
            FROM Doctor d
            JOIN `User` u ON u.userId = d.userId
            JOIN Specialization sp ON sp.specializationId = d.specializationId
            WHERE d.userId = %s
            """,
            (doctor_id,),
        )
        doctor = cursor.fetchone()
        if not doctor:
            raise HTTPException(status_code=404, detail="Doctor not found")

        cursor.execute(
            """
            SELECT r.roomNo, r.isAvailable, rt.roomTypeName
            FROM Room r
            JOIN RoomType rt ON rt.roomTypeId = r.roomTypeId
            WHERE r.roomNo = %s
            """,
            (room_no,),
        )
        room = cursor.fetchone()
        if not room:
            raise HTTPException(status_code=404, detail="Room not found")

        cursor.execute(
            """
            SELECT aptId, doctorId, roomNo
            FROM Appointment
            WHERE status = 'SCHEDULED'
              AND aptDate = %s
              AND aptHour = %s
              AND (doctorId = %s OR roomNo = %s)
            """,
            (apt_date, hour_str, doctor_id, room_no),
        )
        conflicts = cursor.fetchall()
        doctor_busy = any(row["doctorId"] == doctor_id for row in conflicts)
        room_busy = any(row["roomNo"] == room_no for row in conflicts)

        return {
            "aptDate": str(apt_date),
            "aptHour": hour_str,
            "doctor": {
                **doctor,
                "isAvailableForSlot": not doctor_busy,
            },
            "room": {
                **room,
                "isAvailableForSlot": bool(room["isAvailable"]) and not room_busy,
            },
            "canBook": bool(room["isAvailable"]) and not doctor_busy and not room_busy,
        }
    except HTTPException:
        raise
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to check availability: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/active")
def get_active_appointments(
    patient_id: Optional[int] = Query(default=None),
    doctor_id: Optional[int] = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        base_query = """
            SELECT
                a.aptId,
                a.patientId,
                pat_user.name AS patientName,
                a.doctorId,
                doc_user.name AS doctorName,
                sp.specializationName,
                sp.consultFee,
                a.roomNo,
                rt.roomTypeName,
                a.aptDate,
                a.aptHour,
                a.description,
                a.status
            FROM Appointment a
            JOIN `User` pat_user ON pat_user.userId = a.patientId
            JOIN `User` doc_user ON doc_user.userId = a.doctorId
            JOIN Doctor d ON d.userId = a.doctorId
            JOIN Specialization sp ON sp.specializationId = d.specializationId
            JOIN Room r ON r.roomNo = a.roomNo
            JOIN RoomType rt ON rt.roomTypeId = r.roomTypeId
            WHERE a.status = 'SCHEDULED'
        """
        conditions = []
        params = []

        if current_user.get("is_staff"):
            if patient_id is not None:
                conditions.append("a.patientId = %s")
                params.append(patient_id)
            if doctor_id is not None:
                conditions.append("a.doctorId = %s")
                params.append(doctor_id)
        else:
            conditions.append("a.patientId = %s")
            params.append(current_user["userId"])

        if conditions:
            base_query += " AND " + " AND ".join(conditions)

        base_query += " ORDER BY a.aptDate ASC, a.aptHour ASC, a.aptId ASC"

        cursor.execute(base_query, tuple(params))
        appointments = cursor.fetchall()
        return {"count": len(appointments), "appointments": appointments}
    except Error as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch active appointments: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()


@router.post("", status_code=201)
def create_appointment(
    body: CreateAppointmentPayload,
    current_user: dict = Depends(get_current_user),
):
    if not _is_strictly_hourly(body.apt_hour):
        raise HTTPException(
            status_code=422,
            detail="Appointments must be booked on 1-hour boundaries (MM=00, SS=00)",
        )

    if current_user.get("is_staff"):
        target_patient_id = body.patient_id
        if target_patient_id is None:
            raise HTTPException(
                status_code=422,
                detail="patient_id is required when staff creates an appointment",
            )
    elif current_user.get("is_patient"):
        target_patient_id = current_user["userId"]
    else:
        raise HTTPException(status_code=403, detail="Only patients or staff can book appointments")

    hour_str = body.apt_hour.strftime("%H:%M:%S")

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute("SELECT userId FROM Patient WHERE userId = %s", (target_patient_id,))
        if not cursor.fetchone():
            conn.rollback()
            raise HTTPException(status_code=404, detail="Target patient not found")

        cursor.execute(
            """
            SELECT
                d.userId AS doctorId,
                u.name AS doctorName,
                sp.specializationName,
                sp.consultFee
            FROM Doctor d
            JOIN `User` u ON u.userId = d.userId
            JOIN Specialization sp ON sp.specializationId = d.specializationId
            WHERE d.userId = %s
            """,
            (body.doctor_id,),
        )
        doctor = cursor.fetchone()
        if not doctor:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Doctor not found")

        cursor.execute(
            """
            SELECT r.roomNo, r.isAvailable, rt.roomTypeName
            FROM Room r
            JOIN RoomType rt ON rt.roomTypeId = r.roomTypeId
            WHERE r.roomNo = %s
            """,
            (body.room_no,),
        )
        room = cursor.fetchone()
        if not room:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Room not found")
        if not room["isAvailable"]:
            conn.rollback()
            raise HTTPException(status_code=409, detail="Room is currently unavailable")

        cursor.execute(
            """
            SELECT aptId
            FROM Appointment
            WHERE status = 'SCHEDULED'
              AND aptDate = %s
              AND aptHour = %s
              AND (doctorId = %s OR roomNo = %s)
            LIMIT 1
            FOR UPDATE
            """,
            (body.apt_date, hour_str, body.doctor_id, body.room_no),
        )
        if cursor.fetchone():
            conn.rollback()
            raise HTTPException(
                status_code=409,
                detail="Doctor or room is already booked for a SCHEDULED appointment at this hour",
            )

        cursor.execute(
            """
            INSERT INTO Appointment (
                patientId, doctorId, roomNo, aptDate, aptHour, description, status, cancelledAt
            )
            VALUES (%s, %s, %s, %s, %s, %s, 'SCHEDULED', NULL)
            """,
            (
                target_patient_id,
                body.doctor_id,
                body.room_no,
                body.apt_date,
                hour_str,
                body.description,
            ),
        )
        new_apt_id = cursor.lastrowid
        conn.commit()

        return {
            "message": "Appointment scheduled",
            "appointment": {
                "aptId": new_apt_id,
                "patientId": target_patient_id,
                "doctorId": doctor["doctorId"],
                "doctorName": doctor["doctorName"],
                "specializationName": doctor["specializationName"],
                "consultFee": doctor["consultFee"],
                "roomNo": room["roomNo"],
                "roomTypeName": room["roomTypeName"],
                "aptDate": str(body.apt_date),
                "aptHour": hour_str,
                "description": body.description,
                "status": "SCHEDULED",
            },
        }
    except HTTPException:
        conn.rollback()
        raise
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Slot conflict or constraint violation: {exc}",
        ) from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to book appointment: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/{apt_id}/status")
def update_appointment_status(
    apt_id: int,
    body: UpdateAppointmentStatusPayload,
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute(
            "SELECT aptId, patientId, doctorId, status FROM Appointment WHERE aptId = %s FOR UPDATE",
            (apt_id,),
        )
        apt = cursor.fetchone()
        if not apt:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Appointment not found")

        is_owner_patient = current_user.get("is_patient") and apt["patientId"] == current_user["userId"]
        is_staff = bool(current_user.get("is_staff"))

        if not is_staff and not is_owner_patient:
            conn.rollback()
            raise HTTPException(status_code=403, detail="Not authorized to modify this appointment")

        if is_owner_patient and not is_staff and body.status != "CANCELLED":
            conn.rollback()
            raise HTTPException(
                status_code=403, detail="Patients can only cancel their own appointments"
            )

        cancelled_at = datetime.now() if body.status == "CANCELLED" else None
        cursor.execute(
            """
            UPDATE Appointment
            SET status = %s, cancelledAt = %s
            WHERE aptId = %s
            """,
            (body.status, cancelled_at, apt_id),
        )
        conn.commit()

        return {
            "message": f"Appointment marked as {body.status}; doctor and room slot are now open",
            "aptId": apt_id,
            "status": body.status,
            "cancelledAt": cancelled_at.isoformat() if cancelled_at else None,
        }
    except HTTPException:
        conn.rollback()
        raise
    except Error as exc:
        conn.rollback()
        raise HTTPException(
            status_code=500, detail=f"Failed to update appointment status: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()