from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.utils import commit_or_409, safe_delete_or_deactivate
from app.api.deps import require_owner
from app.db.database import get_db
from app.models.product import Product
from app.models.unit import Unit
from app.schemas.unit import UnitCreate, UnitResponse, UnitUpdate

OWNER_ONLY = [Depends(require_owner)]

router = APIRouter(
    prefix="/units",
    tags=["Units"]
)


@router.post("/", response_model=UnitResponse, status_code=status.HTTP_201_CREATED, dependencies=OWNER_ONLY)
def create_unit(unit: UnitCreate, db: Session = Depends(get_db)):
    existing_unit = db.query(Unit).filter(
        or_(
            Unit.name == unit.name,
            Unit.abbreviation == unit.abbreviation,
        )
    ).first()

    if existing_unit:
        detail = (
            "Unit name already exists"
            if existing_unit.name == unit.name
            else "Unit abbreviation already exists"
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=detail,
        )

    new_unit = Unit(**unit.model_dump())

    db.add(new_unit)
    commit_or_409(db, detail="Unit name or abbreviation already exists")
    db.refresh(new_unit)

    return new_unit


@router.get("/", response_model=list[UnitResponse])
def get_units(active_only: bool = False, db: Session = Depends(get_db)):
    query = db.query(Unit)
    if active_only:
        query = query.filter(Unit.is_active.is_(True))
    return query.order_by(Unit.id).all()


@router.get("/{unit_id}", response_model=UnitResponse)
def get_unit(unit_id: int, db: Session = Depends(get_db)):
    unit = db.query(Unit).filter(
        Unit.id == unit_id
    ).first()

    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unit not found"
        )

    return unit


@router.put("/{unit_id}", response_model=UnitResponse, dependencies=OWNER_ONLY)
def update_unit(
    unit_id: int,
    unit_data: UnitUpdate,
    db: Session = Depends(get_db)
):
    unit = db.query(Unit).filter(
        Unit.id == unit_id
    ).first()

    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unit not found"
        )

    update_data = unit_data.model_dump(exclude_unset=True)

    if "name" in update_data:
        existing_name = db.query(Unit).filter(
            Unit.name == update_data["name"],
            Unit.id != unit_id
        ).first()
        if existing_name:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unit name already exists"
            )

    if "abbreviation" in update_data:
        existing_abbr = db.query(Unit).filter(
            Unit.abbreviation == update_data["abbreviation"],
            Unit.id != unit_id
        ).first()
        if existing_abbr:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unit abbreviation already exists"
            )

    for key, value in update_data.items():
        setattr(unit, key, value)

    commit_or_409(db, detail="Unit name or abbreviation already exists")
    db.refresh(unit)

    return unit


@router.delete("/{unit_id}", dependencies=OWNER_ONLY)
def delete_unit(unit_id: int, db: Session = Depends(get_db)):
    unit = db.query(Unit).filter(
        Unit.id == unit_id
    ).first()

    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Unit not found"
        )

    is_referenced = db.query(Product.id).filter(
        Product.base_unit_id == unit_id
    ).first() is not None

    return safe_delete_or_deactivate(
        db=db,
        record=unit,
        is_referenced=is_referenced,
        entity_label="Unit",
    )
