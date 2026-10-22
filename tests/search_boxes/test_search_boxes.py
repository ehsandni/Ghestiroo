"""Allowlisted settings, permissions, conflicts, persistence and page isolation."""
import json
import os
import re
import tempfile
from pathlib import Path
import pytest

TEMP=tempfile.TemporaryDirectory(prefix="ghestiroo-search-settings-",ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEMP.name)/"search.db"),ADMIN_DATA_DIR=TEMP.name,
                  ADMIN_REQUIRE_POSTGRES="false",ADMIN_AUTO_MIGRATE="true",ADMIN_SECURE_COOKIES="false",
                  WEBSITE_PROFILE_DIR=str(Path(TEMP.name)/"empty-profiles"),
                  ADMIN_BOOTSTRAP_USER="searchtest",ADMIN_BOOTSTRAP_PASSWORD="Search-test-only-password-2576")
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from services.admin.app import app
from services.admin.db import SessionLocal,engine
from services.admin.models import Setting, Activity, Staff
from services.admin.search_boxes import PAGES,controls

@pytest.fixture(scope="module")
def browser():
    with TestClient(app,follow_redirects=False) as client:
        page=client.get('/admin/login')
        token=re.search(r'name="csrf" value="([^"]*)"',page.text).group(1)
        response=client.post('/admin/login',data=dict(username='searchtest',password='Search-test-only-password-2576',csrf=token))
        assert response.status_code==303
        yield client
    engine.dispose(); TEMP.cleanup()

@pytest.fixture
def client(browser):
    with SessionLocal.begin() as db: db.execute(delete(Setting).where(Setting.key.like('search-box:%')))
    return browser

def update(client,surface='home',hidden=None,enabled=True,version=0):
    page=client.get('/admin/search-boxes/'+surface)
    token=re.search(r'name="csrf" value="([^"]*)"',page.text).group(1)
    return client.post('/admin/search-boxes/'+surface+'/save',data=dict(csrf=token,version=version,settings=json.dumps(dict(enabled=enabled,hidden=hidden or []))),headers={'accept':'application/json'})

@pytest.mark.parametrize('surface',list(PAGES))
def test_every_search_page_has_real_edit_and_site_preview_frames(client,surface):
    response=client.get('/admin/search-boxes/'+surface)
    assert response.status_code==200,response.text[:300]
    assert 'مدیریت سرچ باکس' in response.text
    assert f'/search-box-preview/{surface}?mode=edit' in response.text
    assert f'/search-box-preview/{surface}?mode=view' in response.text
    assert 'data-search-settings-form' in response.text
    data=client.get('/internal/search-boxes/'+surface).json()
    assert data==dict(enabled=True,hidden=[],version=0)

def test_home_service_visibility_is_independent_of_its_service_page(client):
    response=update(client,hidden=['tab.flight','tour.origin'])
    assert response.status_code==200,response.text
    assert client.get('/internal/search-boxes/home').json()==dict(enabled=True,hidden=['tab.flight','tour.origin'],version=1)
    assert client.get('/internal/search-boxes/flights').json()==dict(enabled=True,hidden=[],version=0)
    assert client.get('/internal/search-boxes/tours').json()==dict(enabled=True,hidden=[],version=0)

def test_stale_tab_cannot_overwrite_newer_settings(client):
    assert update(client,hidden=['tab.flight']).status_code==200
    rejected=update(client,hidden=['tab.hotel'])
    assert rejected.status_code==409
    assert client.get('/internal/search-boxes/home').json()['hidden']==['tab.flight']

@pytest.mark.parametrize('hidden',[['unknown'],['__proto__'],['<script>'],['origin'],[123]])
def test_unknown_and_cross_surface_controls_are_rejected(client,hidden):
    response=update(client,hidden=hidden)
    assert response.status_code==400
    assert client.get('/internal/search-boxes/home').json()['version']==0

def test_enabled_box_keeps_a_service_and_scope_but_whole_box_can_be_hidden(client):
    tabs=[item['id'] for item in controls('home') if item['kind']=='tab']
    assert update(client,hidden=tabs).status_code==400
    assert update(client,hidden=['scope.domestic','scope.international']).status_code==400
    assert update(client,hidden=tabs,enabled=False).status_code==200
    assert client.get('/internal/search-boxes/home').json()['enabled'] is False

def test_reset_and_audit_are_persisted(client):
    assert update(client,'flights',hidden=['origin','return_date']).status_code==200
    assert update(client,'flights',version=1).status_code==200
    with SessionLocal() as db:
        row=db.get(Setting,'search-box:flights')
        assert row.value['hidden']==[] and row.value['version']==2
        audit=db.scalar(select(Activity).where(Activity.action=='search_box.saved',Activity.target=='flights').order_by(Activity.created_at.desc()))
        assert audit.actor=='searchtest' and json.loads(audit.detail)['hidden']==[]

def test_public_settings_are_readonly_and_admin_is_authenticated(client):
    with TestClient(app,follow_redirects=False) as anonymous:
        assert anonymous.get('/internal/search-boxes/home').status_code==200
        assert anonymous.get('/admin/search-boxes/home').status_code==303
        rejected=anonymous.post('/admin/search-boxes/home/save',headers={'accept':'application/json'})
        assert rejected.status_code==303
        assert '/admin/login' in rejected.headers['location']
        assert anonymous.post('/internal/search-boxes/home',json={}).status_code==405
    invalid=client.post('/admin/search-boxes/home/save',data=dict(csrf='wrong',version=0,settings='{}'),headers={'accept':'application/json'})
    assert invalid.status_code==403

def test_unknown_surface_is_not_a_generic_settings_writer(client):
    assert client.get('/admin/search-boxes/bank').status_code==404
    assert client.get('/internal/search-boxes/bank').status_code==404


def test_only_visa_cannot_leave_domestic_scope_without_a_service(client):
    hidden=['tab.'+service for service in PAGES['home']['services'] if service!='visa']
    assert update(client,hidden=hidden).status_code==400
    assert update(client,hidden=hidden+['scope.domestic']).status_code==200


def test_finance_staff_cannot_read_or_write_catalog_search_settings(client):
    with SessionLocal.begin() as db:
        db.scalar(select(Staff).where(Staff.username=='searchtest')).role='finance'
    try:
        assert client.get('/admin/search-boxes/home').status_code==403
        assert client.post('/admin/search-boxes/home/save',data={'csrf':'wrong'}).status_code==403
        assert client.get('/internal/search-boxes/home').json()['version']==0
    finally:
        with SessionLocal.begin() as db:
            db.scalar(select(Staff).where(Staff.username=='searchtest')).role='owner'


def test_malformed_stored_settings_recover_without_exposing_unknown_keys(client):
    with SessionLocal.begin() as db:
        db.add(Setting(key='search-box:home',value={'hidden':[{},123,'tab.flight','tab.flight','body'],'version':'bad'}))
    response=client.get('/internal/search-boxes/home')
    assert response.json()==dict(enabled=True,hidden=['tab.flight'],version=0)
    assert response.headers['cache-control']=='no-store'
    assert update(client).status_code==200
