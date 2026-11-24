"""Forward organization applications for authenticated, phone-verified storefront accounts."""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .avina_orders import Avina
from .db import SessionLocal
from .models import WebsiteUser
from .security import bridge_customer

router = APIRouter(prefix="/internal/avina/website-agencies")


class AgencyApplication(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    legalName: str = Field(min_length=2, max_length=160)
    nationalId: str = Field(default="", max_length=24)
    economicCode: str = Field(default="", max_length=80)
    registrationNumber: str = Field(default="", max_length=80)
    licenseNumber: str = Field(default="", max_length=80)
    city: str = Field(default="", max_length=100)
    address: str = Field(default="", max_length=1000)
    postalCode: str = Field(default="", max_length=20)

    @model_validator(mode="after")
    def require_business_identity(self):
        if not self.nationalId and not self.economicCode:
            raise ValueError("شناسهٔ ملی یا کد اقتصادی را وارد کنید.")
        return self


@router.post("")
def submit(request: Request, application: AgencyApplication):
    user_id = bridge_customer(request)
    with SessionLocal() as db:
        user = db.get(WebsiteUser, user_id)
        if not user or not user.phone or not user.email:
            raise HTTPException(403, "ابتدا شماره تماس حساب را تأیید کنید.")
        data = {
            **application.model_dump(),
            "username": user.email,
            "email": user.email,
            "phone": user.phone,
            "managerName": user.name,
            "approved": False,
        }
    with Avina() as erp:
        result = erp.call("POST", f"agency-accounts/{user_id}", data)
    if not isinstance(result, dict) or result.get("status") not in ("LINKED", "REVIEW"):
        raise HTTPException(502, "پاسخ بررسی آوینا معتبر نبود.")
    return result


@router.get("/terms")
def terms(request: Request):
    user_id = bridge_customer(request)
    with Avina() as erp:
        return erp.call("GET", f"agency-terms/{user_id}", missing_ok=True)
