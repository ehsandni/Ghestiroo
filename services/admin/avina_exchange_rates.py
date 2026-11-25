"""Read the current Avina sell rates from the site-commerce API."""

from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import AwareDatetime, BaseModel, Field, ValidationError

from .avina_orders import Avina

router = APIRouter()


class AvinaSellRate(BaseModel):
    currencyCode: Literal["USD", "EUR", "TRY"]
    quoteCurrencyCode: Literal["IRR"]
    rateType: Literal["SELL"]
    rate: Decimal = Field(gt=0, max_digits=25, decimal_places=10)
    validFrom: AwareDatetime
    validTo: AwareDatetime | None


class AvinaExchangeRates(BaseModel):
    data: list[AvinaSellRate] = Field(max_length=3)


def fetch_avina_rates() -> AvinaExchangeRates:
    try:
        with Avina() as erp:
            return AvinaExchangeRates.model_validate(
                {"data": erp.call("GET", "exchange-rates")}
            )
    except (HTTPException, ValidationError) as error:
        raise HTTPException(503, "نرخ فروش ارز آوینا در دسترس نیست.") from error


@router.get("/api/public/avina-exchange-rates")
def avina_exchange_rates(response: Response) -> AvinaExchangeRates:
    response.headers["Cache-Control"] = "no-store"
    return fetch_avina_rates()
