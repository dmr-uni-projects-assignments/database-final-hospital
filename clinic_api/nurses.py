from fastapi import APIRouter, Depends, HTTPException
from mysql.connector import Error

from auth import get_current_user
from db import get_connection

router = APIRouter(prefix="/nurses", tags=["nurses"])


def require_nurse(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_nurse"):
        raise HTTPException(status_code=403, detail="Nurse access required")
    return current_user


@router.get("/me/assignment")
def get_my_ward_and_shift(current_user: dict = Depends(require_nurse)):
    nurse_id = current_user["userId"]
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                n.userId AS nurseId,
                u.name AS nurseName,
                u.email,
                n.shiftHours,
                w.wardNo,
                w.wardName,
                w.floor
            FROM Nurse n
            JOIN `User` u ON u.userId = n.userId
            JOIN Ward w ON w.wardNo = n.wardNo
            WHERE n.userId = %s
            """,
            (nurse_id,),
        )
        assignment = cursor.fetchone()
        if not assignment:
            raise HTTPException(status_code=404, detail="Nurse assignment not found")

        return {"assignment": assignment}
    except HTTPException:
        raise
    except Error as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to fetch nurse assignment: {exc}"
        ) from exc
    finally:
        cursor.close()
        conn.close()