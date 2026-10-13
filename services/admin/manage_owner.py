"""Explicit owner provisioning for an existing database; never runs on startup."""
import argparse
import os
from pathlib import Path

from dotenv import load_dotenv


def configure_owner(db, username, password, *, remove_user=None, reset_password=False):
    from sqlalchemy import delete, select
    from .models import Activity, Staff, LoginSession
    from .db import Base
    from .security import passwords
    from argon2.exceptions import VerificationError

    username = username.strip().lower()
    old_username = remove_user.strip().lower() if remove_user else None
    if not username or len(username) > 100 or not 14 <= len(password) <= 512:
        raise ValueError("Provide ADMIN_BOOTSTRAP_USER and a password of 14–512 characters.")
    if old_username == username:
        raise ValueError("The replacement owner and removed account must be different.")
    owner = db.scalar(select(Staff).where(Staff.username == username).with_for_update())
    created = owner is None
    if owner is None:
        owner = Staff(username=username, name="مدیر اصلی قسطی‌رو", role="owner",
                      active=True, password_hash=passwords.hash(password))
        db.add(owner)
        db.flush()
    else:
        try:
            matches = passwords.verify(owner.password_hash, password)
        except VerificationError:
            matches = False
        if not matches and not reset_password:
            raise ValueError("The account exists with another password; use --reset-password explicitly.")
        if reset_password:
            owner.password_hash = passwords.hash(password)
        owner.role, owner.active = "owner", True
        db.execute(delete(LoginSession).where(LoginSession.staff_id == owner.id))

    removed = False
    if old_username:
        old = db.scalar(select(Staff).where(Staff.username == old_username).with_for_update())
        if old:
            # Preserve operational records and their original reviewers. Do not reassign them.
            for table in Base.metadata.sorted_tables:
                if table.name == LoginSession.__tablename__:
                    continue
                for column in table.columns:
                    if any(fk.target_fullname == "admin_staff.id" for fk in column.foreign_keys):
                        if db.scalar(select(column).where(column == old.id).limit(1)):
                            raise ValueError("The old account has operational references; deactivate it in the panel instead.")
            db.execute(delete(LoginSession).where(LoginSession.staff_id == old.id))
            db.add(Activity(actor="deployment", action="staff.removed", target=old.id, detail=old.username))
            db.delete(old)
            removed = True
    db.add(Activity(actor="deployment", action="staff.owner_provisioned", target=owner.id,
                    detail="created" if created else "updated"))
    db.flush()
    return {"created": created, "removed": removed}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path, help="Read owner credentials from a private dotenv file.")
    parser.add_argument("--remove-user", help="Remove this login and its sessions, preserving audit history.")
    parser.add_argument("--reset-password", action="store_true", help="Explicitly reset an existing owner's password.")
    args = parser.parse_args()
    if args.env_file:
        if not args.env_file.is_file():
            parser.error("The env file does not exist.")
        load_dotenv(args.env_file, override=True)
    from .db import SessionLocal
    from .initialize import verify_schema
    verify_schema()
    try:
        with SessionLocal.begin() as db:
            result = configure_owner(db, os.getenv("ADMIN_BOOTSTRAP_USER", ""),
                                     os.getenv("ADMIN_BOOTSTRAP_PASSWORD", ""),
                                     remove_user=args.remove_user, reset_password=args.reset_password)
    except ValueError as error:
        parser.exit(1, str(error) + "\n")
    print("Owner created." if result["created"] else "Owner configured.")
    if args.remove_user:
        print("Old account and sessions removed; audit history preserved." if result["removed"] else "Old account was already absent.")


if __name__ == "__main__":
    main()
