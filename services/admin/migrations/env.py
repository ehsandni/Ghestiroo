from alembic import context
from services.admin.db import Base, engine
from services.admin import models
from services.admin import nora_models
from services.admin import seo_magazine

def run_migrations():
    with engine.connect() as connection:
        context.configure(connection=connection,target_metadata=Base.metadata,compare_type=True)
        with context.begin_transaction():
            context.run_migrations()

run_migrations()
