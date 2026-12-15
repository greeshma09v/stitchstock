"""Create (or reset) a StitchStock user from the command line.

Usage:
    python -m app.db.create_owner admin
    python -m app.db.create_owner priya --role staff --name "Priya S"
"""

import argparse
import getpass
import sys

from pydantic import ValidationError

from app.db.database import SessionLocal
from app.models.user import User, UserRole
from app.schemas.user import UserCreate, UserUpdate
from app.services import user_service
from app.services.exceptions import ServiceError


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or reset a StitchStock user")
    parser.add_argument("username")
    parser.add_argument(
        "--role",
        choices=[r.value for r in UserRole],
        default=None,
        help="owner or staff (new users default to owner; existing users keep their role)",
    )
    parser.add_argument("--name", default=None, help="Full name shown in the app")
    args = parser.parse_args()

    password = getpass.getpass("Password: ")
    if password != getpass.getpass("Confirm password: "):
        print("Passwords do not match.", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.username == args.username.strip().lower()).first()
        if existing:
            # Only change what was asked for: a password reset must not wipe the name or role.
            changes = {"password": password, "is_active": True}
            if args.role is not None:
                changes["role"] = UserRole(args.role)
            if args.name is not None:
                changes["full_name"] = args.name
            updated = user_service.update_user(db, existing.id, UserUpdate(**changes))
            print(f"Updated user '{updated.username}' ({updated.role}).")
        else:
            role = UserRole(args.role or UserRole.OWNER.value)
            created = user_service.create_user(
                db,
                UserCreate(username=args.username, password=password, role=role, full_name=args.name),
            )
            print(f"Created user '{created.username}' ({created.role}).")
        return 0
    except ValidationError as exc:
        for err in exc.errors():
            print(err["msg"], file=sys.stderr)
        return 1
    except ServiceError as exc:
        print(exc.detail, file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
