from datetime import date, datetime, time
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException
from mysql.connector import Error, IntegrityError
from pydantic import BaseModel, EmailStr

from auth import get_current_user
from db import get_connection

router = APIRouter(prefix="/management", tags=["management"])


class UpdateNurseShiftWardPayload(BaseModel):
    ward_no: Optional[int] = None
    shift_hours: Optional[str] = None


class AdminUpdateUserPayload(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    tel_num: Optional[int] = None

    dob: Optional[date] = None
    gender: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[int] = None

    salary: Optional[float] = None
    hire_date: Optional[date] = None
    boss_id: Optional[int] = None

    specialization_id: Optional[int] = None
    ward_no: Optional[int] = None
    shift_hours: Optional[str] = None
    department_id: Optional[int] = None


class AdminUpdateAppointmentPayload(BaseModel):
    doctor_id: Optional[int] = None
    room_no: Optional[int] = None
    apt_date: Optional[date] = None
    apt_hour: Optional[time] = None
    description: Optional[str] = None
    status: Optional[Literal["SCHEDULED", "COMPLETED", "CANCELLED"]] = None


class AdminUpdateMedicalRecordPayload(BaseModel):
    diagnosis: Optional[str] = None
    notes: Optional[str] = None
    appointment_id: Optional[int] = None
    created_date: Optional[date] = None


def require_management_user(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_management"):
        raise HTTPException(status_code=403, detail="Management access required")
    return current_user


def require_shift_manager(current_user: dict = Depends(require_management_user)) -> dict:
    dept = (current_user.get("management_department") or "").strip().lower()
    if dept != "shift manager":
        raise HTTPException(
            status_code=403,
            detail="Only Shift Manager department staff can assign or modify nurse shifts/wards",
        )
    return current_user


def require_non_shift_manager(current_user: dict = Depends(require_management_user)) -> dict:
    dept = (current_user.get("management_department") or "").strip().lower()
    if dept == "shift manager":
        raise HTTPException(
            status_code=403,
            detail="Shift Manager department staff only manage nurse shifts and wards",
        )
    return current_user


def _is_strictly_hourly(apt_hour: time) -> bool:
    return apt_hour.minute == 0 and apt_hour.second == 0 and apt_hour.microsecond == 0


@router.get("/wards")
def list_wards(_manager: dict = Depends(require_management_user)):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT wardNo, wardName, floor FROM Ward ORDER BY wardNo ASC")
        wards = cursor.fetchall()
        return {"count": len(wards), "wards": wards}
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list wards: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/nurses")
def list_nurses_and_shifts(_manager: dict = Depends(require_management_user)):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                n.userId AS nurseId,
                u.name AS nurseName,
                u.email,
                u.telNum,
                n.shiftHours,
                w.wardNo,
                w.wardName,
                w.floor
            FROM Nurse n
            JOIN `User` u ON u.userId = n.userId
            JOIN Ward w ON w.wardNo = n.wardNo
            ORDER BY u.userId ASC
            """
        )
        nurses = cursor.fetchall()
        return {"count": len(nurses), "nurses": nurses}
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list nurses: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/nurses/{nurse_user_id}/assignment")
def assign_nurse_ward_and_shift(
    nurse_user_id: int,
    body: UpdateNurseShiftWardPayload,
    _shift_mgr: dict = Depends(require_shift_manager),
):
    if body.ward_no is None and body.shift_hours is None:
        raise HTTPException(status_code=400, detail="Provide ward_no or shift_hours to update")

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute("SELECT userId, shiftHours, wardNo FROM Nurse WHERE userId = %s FOR UPDATE", (nurse_user_id,))
        nurse = cursor.fetchone()
        if not nurse:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Nurse not found")

        updates = []
        params = []

        if body.ward_no is not None:
            cursor.execute("SELECT wardNo FROM Ward WHERE wardNo = %s", (body.ward_no,))
            if not cursor.fetchone():
                conn.rollback()
                raise HTTPException(status_code=404, detail="Ward not found")
            updates.append("wardNo = %s")
            params.append(body.ward_no)

        if body.shift_hours is not None:
            updates.append("shiftHours = %s")
            params.append(body.shift_hours)

        params.append(nurse_user_id)
        cursor.execute(f"UPDATE Nurse SET {', '.join(updates)} WHERE userId = %s", tuple(params))
        conn.commit()

        cursor.execute(
            """
            SELECT
                n.userId AS nurseId,
                u.name AS nurseName,
                n.shiftHours,
                w.wardNo,
                w.wardName,
                w.floor
            FROM Nurse n
            JOIN `User` u ON u.userId = n.userId
            JOIN Ward w ON w.wardNo = n.wardNo
            WHERE n.userId = %s
            """,
            (nurse_user_id,),
        )
        updated = cursor.fetchone()
        return {"message": "Nurse ward and shift updated", "assignment": updated}
    except HTTPException:
        conn.rollback()
        raise
    except Error as exc:
        conn.rollback()
        raise HTTPException(
            status_code=500, detail=f"Failed to update nurse assignment: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/users")
def list_all_users(_manager: dict = Depends(require_non_shift_manager)):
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
                p.dob,
                p.gender,
                p.address,
                p.emergencyContact,
                s.salary,
                s.hireDate,
                s.bossId,
                d.specializationId,
                sp.specializationName,
                n.shiftHours,
                n.wardNo,
                w.wardName,
                m.departmentId,
                dept.departmentName
            FROM `User` u
            LEFT JOIN Patient p ON p.userId = u.userId
            LEFT JOIN Staff s ON s.userId = u.userId
            LEFT JOIN Doctor d ON d.userId = u.userId
            LEFT JOIN Specialization sp ON sp.specializationId = d.specializationId
            LEFT JOIN Nurse n ON n.userId = u.userId
            LEFT JOIN Ward w ON w.wardNo = n.wardNo
            LEFT JOIN Management m ON m.userId = u.userId
            LEFT JOIN Department dept ON dept.departmentId = m.departmentId
            ORDER BY u.userId ASC
            """
        )
        users = cursor.fetchall()
        return {"count": len(users), "users": users}
    except Error as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list users: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/users/{user_id}")
def update_user_details(
    user_id: int,
    body: AdminUpdateUserPayload,
    _manager: dict = Depends(require_non_shift_manager),
):
    if "shift_hours" in body.model_fields_set and body.shift_hours is not None:
        raise HTTPException(
            status_code=403,
            detail="Editing nurse shifts is restricted to the Shift Manager department",
        )

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute("SELECT userId FROM `User` WHERE userId = %s", (user_id,))
        if not cursor.fetchone():
            conn.rollback()
            raise HTTPException(status_code=404, detail="User not found")

        user_updates, user_params = [], []
        if body.name is not None:
            user_updates.append("name = %s")
            user_params.append(body.name)
        if body.email is not None:
            user_updates.append("email = %s")
            user_params.append(body.email)
        if "tel_num" in body.model_fields_set:
            user_updates.append("telNum = %s")
            user_params.append(body.tel_num)

        if user_updates:
            user_params.append(user_id)
            cursor.execute(
                f"UPDATE `User` SET {', '.join(user_updates)} WHERE userId = %s",
                tuple(user_params),
            )

        pat_updates, pat_params = [], []
        if body.dob is not None:
            pat_updates.append("dob = %s")
            pat_params.append(body.dob)
        if body.gender is not None:
            pat_updates.append("gender = %s")
            pat_params.append(body.gender)
        if body.address is not None:
            pat_updates.append("address = %s")
            pat_params.append(body.address)
        if body.emergency_contact is not None:
            pat_updates.append("emergencyContact = %s")
            pat_params.append(body.emergency_contact)
        if pat_updates:
            pat_params.append(user_id)
            cursor.execute(
                f"UPDATE Patient SET {', '.join(pat_updates)} WHERE userId = %s",
                tuple(pat_params),
            )

        staff_updates, staff_params = [], []
        if body.salary is not None:
            staff_updates.append("salary = %s")
            staff_params.append(body.salary)
        if body.hire_date is not None:
            staff_updates.append("hireDate = %s")
            staff_params.append(body.hire_date)
        if "boss_id" in body.model_fields_set:
            staff_updates.append("bossId = %s")
            staff_params.append(body.boss_id)
        if staff_updates:
            staff_params.append(user_id)
            cursor.execute(
                f"UPDATE Staff SET {', '.join(staff_updates)} WHERE userId = %s",
                tuple(staff_params),
            )

        if body.specialization_id is not None:
            cursor.execute(
                "UPDATE Doctor SET specializationId = %s WHERE userId = %s",
                (body.specialization_id, user_id),
            )

        if body.ward_no is not None:
            cursor.execute(
                "UPDATE Nurse SET wardNo = %s WHERE userId = %s",
                (body.ward_no, user_id),
            )

        if body.department_id is not None:
            cursor.execute(
                "UPDATE Management SET departmentId = %s WHERE userId = %s",
                (body.department_id, user_id),
            )

        conn.commit()
        return {"message": "User updated", "userId": user_id}
    except HTTPException:
        conn.rollback()
        raise
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail=f"Constraint violation: {exc}") from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update user: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.delete("/users/{user_id}")
def delete_user_account(
    user_id: int,
    _manager: dict = Depends(require_non_shift_manager),
):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.start_transaction()

        cursor.execute("DELETE FROM MedicalRecord WHERE patientId = %s", (user_id,))
        cursor.execute("DELETE FROM Appointment WHERE patientId = %s", (user_id,))
        cursor.execute("DELETE FROM `User` WHERE userId = %s", (user_id,))
        if cursor.rowcount == 0:
            conn.rollback()
            raise HTTPException(status_code=404, detail="User not found")

        conn.commit()
        return {"message": "User account deleted", "userId": user_id}
    except HTTPException:
        conn.rollback()
        raise
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete user while referenced by active records (e.g., doctor/room appointments): {exc}",
        ) from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to delete user: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/appointments/{apt_id}")
def admin_update_appointment(
    apt_id: int,
    body: AdminUpdateAppointmentPayload,
    _manager: dict = Depends(require_non_shift_manager),
):
    if body.apt_hour is not None and not _is_strictly_hourly(body.apt_hour):
        raise HTTPException(
            status_code=422,
            detail="Appointments must be on 1-hour boundaries (MM=00, SS=00)",
        )

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute(
            """
            SELECT aptId, doctorId, roomNo, aptDate, aptHour, description, status
            FROM Appointment
            WHERE aptId = %s
            FOR UPDATE
            """,
            (apt_id,),
        )
        current = cursor.fetchone()
        if not current:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Appointment not found")

        next_doctor_id = body.doctor_id if body.doctor_id is not None else current["doctorId"]
        next_room_no = body.room_no if body.room_no is not None else current["roomNo"]
        next_date = body.apt_date if body.apt_date is not None else current["aptDate"]
        next_hour = (
            body.apt_hour.strftime("%H:%M:%S")
            if body.apt_hour is not None
            else str(current["aptHour"])
        )
        next_status = body.status if body.status is not None else current["status"]
        next_desc = (
            body.description
            if "description" in body.model_fields_set
            else current["description"]
        )
        cancelled_at = datetime.now() if next_status == "CANCELLED" else None

        if next_status == "SCHEDULED":
            cursor.execute(
                """
                SELECT aptId
                FROM Appointment
                WHERE status = 'SCHEDULED'
                  AND aptId != %s
                  AND aptDate = %s
                  AND aptHour = %s
                  AND (doctorId = %s OR roomNo = %s)
                LIMIT 1
                FOR UPDATE
                """,
                (apt_id, next_date, next_hour, next_doctor_id, next_room_no),
            )
            if cursor.fetchone():
                conn.rollback()
                raise HTTPException(
                    status_code=409,
                    detail="Doctor or room already has a SCHEDULED appointment at that hour",
                )

        cursor.execute(
            """
            UPDATE Appointment
            SET doctorId = %s,
                roomNo = %s,
                aptDate = %s,
                aptHour = %s,
                description = %s,
                status = %s,
                cancelledAt = %s
            WHERE aptId = %s
            """,
            (
                next_doctor_id,
                next_room_no,
                next_date,
                next_hour,
                next_desc,
                next_status,
                cancelled_at,
                apt_id,
            ),
        )
        conn.commit()
        return {"message": "Appointment updated", "aptId": apt_id}
    except HTTPException:
        conn.rollback()
        raise
    except IntegrityError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail=f"Slot or constraint conflict: {exc}") from exc
    except Error as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update appointment: {exc}") from exc
    finally:
        cursor.close()
        conn.close()


@router.patch("/medical-records/{record_id}")
def admin_update_medical_record(
    record_id: int,
    body: AdminUpdateMedicalRecordPayload,
    _manager: dict = Depends(require_non_shift_manager),
):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute(
            "SELECT recordId, patientId FROM MedicalRecord WHERE recordId = %s FOR UPDATE",
            (record_id,),
        )
        record = cursor.fetchone()
        if not record:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Medical record not found")

        updates, params = [], []
        if body.diagnosis is not None:
            updates.append("diagnosis = %s")
            params.append(body.diagnosis)
        if "notes" in body.model_fields_set:
            updates.append("notes = %s")
            params.append(body.notes)
        if body.created_date is not None:
            updates.append("createdDate = %s")
            params.append(body.created_date)
        if "appointment_id" in body.model_fields_set:
            if body.appointment_id is not None:
                cursor.execute(
                    "SELECT aptId, patientId FROM Appointment WHERE aptId = %s",
                    (body.appointment_id,),
                )
                apt = cursor.fetchone()
                if not apt:
                    conn.rollback()
                    raise HTTPException(status_code=404, detail="Appointment not found")
                if apt["patientId"] != record["patientId"]:
                    conn.rollback()
                    raise HTTPException(
                        status_code=400, detail="Appointment belongs to a different patient"
                    )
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
        return {"message": "Medical record updated", "recordId": record_id}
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