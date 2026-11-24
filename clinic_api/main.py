from datetime import datetime
from fastapi import FastAPI, HTTPException
from mysql.connector import Error
from pydantic import BaseModel, EmailStr
from db import get_connection

app = FastAPI(title="Clinic Management System")

