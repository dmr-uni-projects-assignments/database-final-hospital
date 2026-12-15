from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from appointments import router as appointments_router
from auth import get_current_user, router as auth_router
from doctors import router as doctors_router
from management import router as management_router
from nurses import router as nurses_router
from patients import router as patients_router

app = FastAPI(title="Clinic Management System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(patients_router)
app.include_router(appointments_router)
app.include_router(doctors_router)
app.include_router(nurses_router)
app.include_router(management_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/me")
def read_current_user(current_user: dict = Depends(get_current_user)):
    return current_user