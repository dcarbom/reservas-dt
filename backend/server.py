from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, date
from passlib.context import CryptContext
import jwt
from jwt.exceptions import InvalidTokenError

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()
SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Models
class AdminModel(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    password_hash: str
    email: Optional[EmailStr] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AdminLogin(BaseModel):
    username: str
    password: str

class AdminSettings(BaseModel):
    email: Optional[EmailStr] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

class ReservationModel(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_name: str
    reservation_date: str  # YYYY-MM-DD format
    status: str = "pending"  # pending, approved, rejected
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None

class ReservationCreate(BaseModel):
    customer_name: str
    reservation_date: str  # YYYY-MM-DD format

class ReservationUpdate(BaseModel):
    status: str

class CalendarDay(BaseModel):
    date: str
    status: str  # available, pending, occupied

# Helper functions
def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except InvalidTokenError:
        raise credentials_exception
    
    admin = await db.admins.find_one({"username": username}, {"_id": 0})
    if admin is None:
        raise credentials_exception
    return admin

# Initialize default admin on startup
@app.on_event("startup")
async def startup_event():
    # Create default admin if not exists
    existing_admin = await db.admins.find_one({"username": "admin"})
    if not existing_admin:
        default_admin = AdminModel(
            username="admin",
            password_hash=get_password_hash("admin123"),
            email=None
        )
        doc = default_admin.model_dump()
        doc['created_at'] = doc['created_at'].isoformat()
        await db.admins.insert_one(doc)
        logger.info("Default admin created: username=admin, password=admin123")

# Auth routes
@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: AdminLogin):
    admin = await db.admins.find_one({"username": credentials.username}, {"_id": 0})
    if not admin or not verify_password(credentials.password, admin["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password"
        )
    
    access_token = create_access_token(data={"sub": admin["username"]})
    return TokenResponse(access_token=access_token)

@api_router.get("/auth/me")
async def get_me(admin: dict = Depends(get_current_admin)):
    return {"username": admin["username"], "email": admin.get("email")}

# Admin settings routes
@api_router.get("/admin/settings")
async def get_admin_settings(admin: dict = Depends(get_current_admin)):
    return {"email": admin.get("email")}

@api_router.put("/admin/settings")
async def update_admin_settings(settings: AdminSettings, admin: dict = Depends(get_current_admin)):
    await db.admins.update_one(
        {"username": admin["username"]},
        {"$set": {"email": settings.email}}
    )
    return {"message": "Settings updated successfully", "email": settings.email}

# Reservation routes
@api_router.post("/reservations", response_model=ReservationModel, status_code=status.HTTP_201_CREATED)
async def create_reservation(reservation: ReservationCreate):
    # Check if date already has an approved reservation
    existing = await db.reservations.find_one({
        "reservation_date": reservation.reservation_date,
        "status": "approved"
    })
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This date is already occupied"
        )
    
    # Check if date has a pending reservation
    pending = await db.reservations.find_one({
        "reservation_date": reservation.reservation_date,
        "status": "pending"
    })
    
    if pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This date already has a pending reservation"
        )
    
    reservation_obj = ReservationModel(**reservation.model_dump())
    doc = reservation_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.reservations.insert_one(doc)
    return reservation_obj

@api_router.get("/reservations", response_model=List[ReservationModel])
async def get_reservations(admin: dict = Depends(get_current_admin)):
    reservations = await db.reservations.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    for res in reservations:
        if isinstance(res['created_at'], str):
            res['created_at'] = datetime.fromisoformat(res['created_at'])
        if res.get('updated_at') and isinstance(res['updated_at'], str):
            res['updated_at'] = datetime.fromisoformat(res['updated_at'])
    
    return reservations

@api_router.get("/reservations/calendar/{year}/{month}")
async def get_calendar(year: int, month: int):
    # Get all reservations for the given month
    start_date = f"{year}-{month:02d}-01"
    if month == 12:
        end_date = f"{year + 1}-01-01"
    else:
        end_date = f"{year}-{month + 1:02d}-01"
    
    reservations = await db.reservations.find({
        "reservation_date": {"$gte": start_date, "$lt": end_date}
    }, {"_id": 0}).to_list(1000)
    
    # Create a map of dates to status
    date_status_map = {}
    for res in reservations:
        res_date = res['reservation_date']
        if res['status'] == 'approved':
            date_status_map[res_date] = 'occupied'
        elif res['status'] == 'pending' and res_date not in date_status_map:
            date_status_map[res_date] = 'pending'
    
    return {"dates": date_status_map}

@api_router.put("/reservations/{reservation_id}/approve")
async def approve_reservation(reservation_id: str, admin: dict = Depends(get_current_admin)):
    reservation = await db.reservations.find_one({"id": reservation_id}, {"_id": 0})
    
    if not reservation:
        raise HTTPException(status_code=404, detail="Reservation not found")
    
    if reservation['status'] != 'pending':
        raise HTTPException(status_code=400, detail="Reservation is not pending")
    
    await db.reservations.update_one(
        {"id": reservation_id},
        {"$set": {
            "status": "approved",
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {"message": "Reservation approved successfully"}

@api_router.put("/reservations/{reservation_id}/reject")
async def reject_reservation(reservation_id: str, admin: dict = Depends(get_current_admin)):
    reservation = await db.reservations.find_one({"id": reservation_id}, {"_id": 0})
    
    if not reservation:
        raise HTTPException(status_code=404, detail="Reservation not found")
    
    if reservation['status'] != 'pending':
        raise HTTPException(status_code=400, detail="Reservation is not pending")
    
    await db.reservations.update_one(
        {"id": reservation_id},
        {"$set": {
            "status": "rejected",
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {"message": "Reservation rejected successfully"}

@api_router.delete("/reservations/{reservation_id}")
async def delete_reservation(reservation_id: str, admin: dict = Depends(get_current_admin)):
    reservation = await db.reservations.find_one({"id": reservation_id}, {"_id": 0})
    
    if not reservation:
        raise HTTPException(status_code=404, detail="Reservation not found")
    
    result = await db.reservations.delete_one({"id": reservation_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Reservation not found")
    
    return {"message": "Reservation deleted successfully"}

@api_router.get("/")
async def root():
    return {"message": "Booking System API"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()