from fastapi import Depends, FastAPI
from auth import get_current_user, router as auth_router
from patients import router as patients_router

app = FastAPI(title="Clinic Management System")
app.include_router(auth_router)
app.include_router(patients_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/me")
def read_current_user(current_user: dict = Depends(get_current_user)):
    return current_user