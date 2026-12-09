from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def commit_or_409(db: Session, detail: str = "Database constraint conflict") -> None:
    """Commit the current transaction or roll back and raise HTTP 409 on IntegrityError."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=detail,
        ) from exc


def safe_delete_or_deactivate(
    db: Session,
    record,
    is_referenced: bool,
    entity_label: str,
) -> dict:
    """Soft-deactivate referenced records instead of hard-deleting them."""
    if is_referenced:
        record.is_active = False
        db.commit()
        db.refresh(record)
        return {
            "message": f"{entity_label} is referenced by existing products and has been deactivated",
            "id": record.id,
            "is_active": record.is_active,
        }

    try:
        db.delete(record)
        db.commit()
        return {"message": f"{entity_label} deleted successfully"}
    except IntegrityError:
        db.rollback()
        record.is_active = False
        db.commit()
        db.refresh(record)
        return {
            "message": f"{entity_label} is referenced by existing products and has been deactivated",
            "id": record.id,
            "is_active": record.is_active,
        }
