"""Idempotent seed script for default textile & stitching categories and units."""

from sqlalchemy import or_

from app.db.database import SessionLocal
from app.models.category import Category
from app.models.supplier import Supplier
from app.models.unit import Unit

DEFAULT_CATEGORIES = [
    ("Cotton Fabrics", "Pure cotton, poplin, cambric, and voile fabrics"),
    ("Silk & Satin", "Silk, art silk, brocade, and satin materials"),
    ("Linen & Khadi", "Handloom khadi, linen, and blended weaves"),
    ("Denim & Canvas", "Heavyweight denim, twill, and canvas fabrics"),
    ("Lining & Interfacing", "Butter crepe, taffeta lining, and fusible interfacing"),
    ("Sewing Threads", "Polyester, cotton, silk, and embroidery thread spools"),
    ("Lace & Trims", "Crochet lace, gota patti, piping, and decorative borders"),
    ("Buttons & Fasteners", "Shirt buttons, snap buttons, hooks, and eyelets"),
    ("Zippers", "Invisible, metal, and nylon coil zippers"),
    ("Elastics & Tapes", "Braided elastic, twill tape, and bias binding"),
    ("Needles & Tools", "Sewing machine needles, hand needles, bobbins, and chalk"),
    ("Embroidery & Beads", "Sequins, zari, pearls, and patchwork appliques"),
]

DEFAULT_UNITS = [
    ("Meter", "m", "length"),
    ("Yard", "yd", "length"),
    ("Piece", "pcs", "count"),
    ("Spool", "spl", "count"),
    ("Roll", "rl", "count"),
    ("Packet", "pkt", "count"),
    ("Dozen", "doz", "count"),
]

DEFAULT_SUPPLIERS = [
    (
        "Surat Textile Mills",
        "+91 98250 11223",
        "orders@suratmills.example",
        "Ring Road Textile Market, Surat, Gujarat 395002",
        "24AABCS1429B1Z5",
    ),
    (
        "Lakshmi Silk & Saree House",
        "+91 98401 44556",
        "sales@lakshmisilk.example",
        "Gandhi Road, Kanchipuram, Tamil Nadu 631501",
        "33AAACL2890C1Z8",
    ),
    (
        "Ahmedabad Cotton Looms",
        "+91 98980 77889",
        "dispatch@ahmlooms.example",
        "Maskati Cloth Market, Kalupur, Ahmedabad, Gujarat 380002",
        "24AAACA4512D1Z2",
    ),
    (
        "Coimbatore Thread & Twine Co.",
        "+91 94430 33445",
        "supply@cbethreads.example",
        "Avinashi Road, Tiruppur-Coimbatore, Tamil Nadu 641018",
        "33AABCC9102E1Z4",
    ),
    (
        "Jaipur Lace & Zari Emporium",
        "+91 98290 66778",
        "hello@jaipurlace.example",
        "Johari Bazaar, Jaipur, Rajasthan 302003",
        "08AAADJ5543F1Z1",
    ),
    (
        "Mumbai Fasteners & Zippers",
        "+91 98201 99001",
        "b2b@mumbaizips.example",
        "Kalbadevi Road, Bhuleshwar, Mumbai, Maharashtra 400002",
        "27AABCM7761G1Z9",
    ),
]


def seed_defaults(include_suppliers: bool = False) -> None:
    db = SessionLocal()
    try:
        added_categories = 0
        for name, description in DEFAULT_CATEGORIES:
            exists = db.query(Category.id).filter(Category.name == name).first()
            if not exists:
                db.add(Category(name=name, description=description, is_active=True))
                added_categories += 1

        added_units = 0
        for name, abbreviation, unit_type in DEFAULT_UNITS:
            exists = (
                db.query(Unit.id)
                .filter(or_(Unit.name == name, Unit.abbreviation == abbreviation))
                .first()
            )
            if not exists:
                db.add(
                    Unit(
                        name=name,
                        abbreviation=abbreviation,
                        unit_type=unit_type,
                        is_active=True,
                    )
                )
                added_units += 1

        added_suppliers = 0
        if include_suppliers:
            for name, phone, email, address, gst_number in DEFAULT_SUPPLIERS:
                exists = db.query(Supplier.id).filter(Supplier.name == name).first()
                if not exists:
                    db.add(
                        Supplier(
                            name=name,
                            phone=phone,
                            email=email,
                            address=address,
                            gst_number=gst_number,
                            is_active=True,
                        )
                    )
                    added_suppliers += 1

        db.commit()
        print(
            f"Seed complete: added {added_categories} categories, "
            f"{added_units} units, and {added_suppliers} suppliers."
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_defaults(include_suppliers=True)
