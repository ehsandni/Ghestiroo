"""Disposable browser fixture for the search manager; no owner records."""
import atexit
import os
import sys
import tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
temporary=tempfile.TemporaryDirectory(prefix="ghestiroo-search-browser-",ignore_cleanup_errors=True)
atexit.register(temporary.cleanup)
os.environ.update(ADMIN_DATABASE_URL='sqlite:///'+str(Path(temporary.name)/'browser.db'),ADMIN_DATA_DIR=temporary.name,
                  ADMIN_REQUIRE_POSTGRES='false',ADMIN_AUTO_MIGRATE='true',ADMIN_SECURE_COOKIES='false',
                  ADMIN_ALLOWED_ORIGINS='http://127.0.0.1:3187,http://127.0.0.1:3188',
                  WEBSITE_PROFILE_DIR=str(Path(temporary.name)/'empty-profiles'),
                  ADMIN_BOOTSTRAP_USER='searchtest',ADMIN_BOOTSTRAP_PASSWORD='Search-test-only-password-2576')
if __name__=='__main__':
    import uvicorn
    uvicorn.run('services.admin.app:app',host='127.0.0.1',port=3187,log_level='warning')
