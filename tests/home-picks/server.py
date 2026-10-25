"""Isolated catalog for the home route editor's browser tests."""
import runpy
from pathlib import Path

# Reuse the search manager's temporary SQLite setup, never the local Docker DB.
runpy.run_path(str(Path(__file__).resolve().parents[1] / 'search_boxes' / 'preview.py'))
from services.admin.initialize import initialize
from services.admin.db import SessionLocal
from services.admin.models import Catalog

initialize()
with SessionLocal.begin() as db:
    for origin, destinations, scope, currencies in [
        ('تهران', ['کیش', 'مشهد', 'شیراز', 'تبریز', 'اصفهان'], 'domestic', ['IRT']),
        ('مشهد', ['کیش', 'تهران'], 'domestic', ['IRT']),
        ('تهران', ['استانبول', 'دبی'], 'international', ['USD', 'EUR']),
    ]:
        for destination in destinations:
            for currency in currencies:
                db.add(Catalog(kind='tickets', title=origin + ' ' + destination, status='published', currency=currency,
                    details=dict(transport='flight', scope=scope, origin=origin, destination_text=destination)))

if __name__ == '__main__':
    import uvicorn
    uvicorn.run('services.admin.app:app', host='127.0.0.1', port=3187, log_level='warning')
