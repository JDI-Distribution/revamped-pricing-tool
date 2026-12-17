from flask import Flask, request, send_file, jsonify, abort
from flask_cors import CORS
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import io, re, json, os, uuid, logging, traceback, time
import requests
from datetime import datetime, timezone

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__, static_folder="../frontend/dist", static_url_path="/")
CORS(app)

# Dump Catalyst/Zoho env var values at startup (mask anything that looks like a token)
_catalyst_env = {k: v for k, v in os.environ.items() if "CATALYST" in k or "ZOHO" in k}
logger.error("STARTUP ENV values: %s", {k: (v[:8]+"..." if len(v) > 20 else v) for k, v in _catalyst_env.items()})

# Try initializing the Catalyst SDK to see if it can authenticate for NoSQL
try:
    import zcatalyst_sdk as _csdk
    _sdk_app = _csdk.initialize()
    logger.error("SDK INIT SUCCESS: %s", type(_sdk_app))
except Exception as _sdk_err:
    logger.error("SDK INIT FAILED: %s", _sdk_err)

# ── Catalyst NoSQL via REST API ──────────────────────────────
#
# Table layout (create these in Catalyst console → NoSQL):
#   analyses        PK: _pk (String)         SK: id (String)
#   folders         PK: _pk (String)         SK: id (String)
#   analyses_history PK: analysis_id (String) SK: rowid (String)
#   ingredients     PK: _pk (String)         SK: id (String)
#   vendors         PK: _pk (String)         SK: id (String)
#
# Table IDs are hardcoded below per environment (not read from env vars) —
# create the table in the console, then paste its ID into the matching branch.

_ENV = os.environ.get("CATALYST_USER_ENVIRONMENT") or os.environ.get("X_ZOHO_CATALYST_ENVIRONMENT", "Development")
if _ENV == "Production":
    _NS_ANALYSES_ID    = "64989000000014036"
    _NS_FOLDERS_ID     = "64989000000014040"
    _NS_HISTORY_ID     = "64989000000014042"
    # Not yet created in Production — create the tables there, then paste the IDs here.
    _NS_INGREDIENTS_ID = ""
    _NS_VENDORS_ID     = ""
else:
    _NS_ANALYSES_ID    = "33856000000105029"
    _NS_FOLDERS_ID     = "33856000000105034"
    _NS_HISTORY_ID     = "33856000000105039"
    _NS_INGREDIENTS_ID = "33856000000329012"
    _NS_VENDORS_ID     = "33856000000329015"
logger.error("ENV=%s  ANALYSES=%s  FOLDERS=%s  HISTORY=%s  INGREDIENTS=%s  VENDORS=%s",
             _ENV, _NS_ANALYSES_ID, _NS_FOLDERS_ID, _NS_HISTORY_ID, _NS_INGREDIENTS_ID, _NS_VENDORS_ID)

_PROJECT_ID    = os.environ.get("X_ZOHO_CATALYST_PROJECT_ID", "33856000000079868")
_CLIENT_ID     = os.environ.get("APP_CLIENT_ID")
_CLIENT_SECRET = os.environ.get("APP_CLIENT_SECRET")
_REFRESH_TOKEN = os.environ.get("APP_REFRESH_TOKEN")
_ACCOUNTS_URL  = os.environ.get("X_ZOHO_CATALYST_ACCOUNTS_URL", "https://accounts.zoho.com")
_CONSOLE_URL   = os.environ.get("X_ZOHO_CATALYST_CONSOLE_URL",  "https://api.catalyst.zoho.com")

for _var_name, _var_val in (("APP_CLIENT_ID", _CLIENT_ID), ("APP_CLIENT_SECRET", _CLIENT_SECRET), ("APP_REFRESH_TOKEN", _REFRESH_TOKEN)):
    if not _var_val:
        logger.critical("MISSING REQUIRED ENV VAR: %s is not set — Zoho API calls will fail until this is added in the Catalyst console", _var_name)

_access_token  = None
_token_expires = 0
# Per-analysis cooldown: track the last time a history entry was written (in-memory, resets on deploy)
_history_cooldown: dict = {}
logger.error("REFRESH_TOKEN in use (first 12 chars): %s", _REFRESH_TOKEN[:12] if _REFRESH_TOKEN else "MISSING")

def _get_token():
    global _access_token, _token_expires
    if _access_token and time.time() < _token_expires - 60:
        return _access_token
    resp = requests.post(f"{_ACCOUNTS_URL}/oauth/v2/token", data={
        "grant_type":    "refresh_token",
        "client_id":     _CLIENT_ID,
        "client_secret": _CLIENT_SECRET,
        "refresh_token": _REFRESH_TOKEN,
    })
    resp.raise_for_status()
    data = resp.json()
    logger.error("TOKEN RESPONSE (excluding access_token): %s", {k: v for k, v in data.items() if k != "access_token"})
    _access_token  = data["access_token"]
    _token_expires = time.time() + int(data.get("expires_in", 3600))
    return _access_token

def _auth(env=None):
    h = {"Authorization": f"Zoho-oauthtoken {_get_token()}"}
    # The NoSQL REST API resolves tables against a specific environment scope and
    # defaults to Production when no header is sent — analyses/folders/history were
    # created before this project had a Development split and only resolve under that
    # default, so they must keep going through unheadered. ingredients/vendors were
    # created directly under Development, so those calls need this header or the API
    # returns 404 INVALID_NAME even though the table exists.
    if env:
        h["Environment"] = env
    return h

def _raise(resp):
    if not resp.ok:
        logger.error("Catalyst API %s %s → %s: %s", resp.request.method, resp.url, resp.status_code, resp.text)
        logger.error("Request headers sent: %s", {k: v for k, v in resp.request.headers.items() if k.lower() != "authorization"})
        resp.raise_for_status()

# ── Catalyst Custom JSON type converters ─────────────────────

def _to_ns(v):
    """Python value → Catalyst Custom JSON typed format."""
    if v is None:
        return {"NULL": True}
    if isinstance(v, bool):
        return {"BOOL": v}
    if isinstance(v, int):
        return {"N": str(v)}
    if isinstance(v, float):
        return {"N": str(v)}
    if isinstance(v, str):
        return {"S": v}
    if isinstance(v, dict):
        return {"M": {k: _to_ns(vv) for k, vv in v.items()}}
    if isinstance(v, list):
        return {"L": [_to_ns(i) for i in v]}
    return {"S": str(v)}

def _from_ns(t):
    """Catalyst Custom JSON typed value → Python."""
    if not isinstance(t, dict):
        return t
    if "NULL" in t:
        return None
    if "BOOL" in t:
        return t["BOOL"]
    if "N" in t:
        n = str(t["N"])
        try:
            return int(n) if "." not in n else float(n)
        except (ValueError, TypeError):
            return 0
    if "S" in t:
        return t["S"]
    if "M" in t:
        return {k: _from_ns(v) for k, v in t["M"].items()}
    if "L" in t:
        return [_from_ns(i) for i in t["L"]]
    return t

def _item_to_doc(item):
    return {k: _from_ns(v) for k, v in (item or {}).items()}

def _doc_to_item(doc):
    return {k: _to_ns(v) for k, v in (doc or {}).items()}

# ── NoSQL REST helpers ───────────────────────────────────────

def _ns_item_url(table_id):
    return f"{_CONSOLE_URL}/baas/v1/project/{_PROJECT_ID}/nosqltable/{table_id}/item"

def _ns_query_url(table_id):
    return f"{_CONSOLE_URL}/baas/v1/project/{_PROJECT_ID}/nosqltable/{table_id}/item/query"

def _ns_query(table_id, pk_attr, pk_val, extra=None, env=None):
    """Query by partition key with optional additional attribute filters."""
    body = {
        "key_condition": {
            "attribute": pk_attr,
            "operator":  "equals",
            "value":     {"S": pk_val},
        }
    }
    if extra:
        body["other_condition"] = {"group_operator": "AND", "group": extra}

    all_docs = []
    while True:
        resp = requests.post(_ns_query_url(table_id), headers=_auth(env), json=body)
        _raise(resp)
        result = resp.json()
        data = result.get("data", {})
        raw_items = data.get("get", []) if isinstance(data, dict) else []
        items = [r["item"] for r in raw_items if isinstance(r, dict) and r.get("item")]
        start_key = data.get("start_key") if isinstance(data, dict) else None
        all_docs.extend(_item_to_doc(i) for i in items)
        if not start_key or not items:
            break
        body["start_key"] = start_key
    return all_docs

def _ns_insert(table_id, doc, env=None):
    body = [{"item": _doc_to_item(doc)}]
    resp = requests.post(_ns_item_url(table_id), headers=_auth(env), json=body)
    _raise(resp)
    return resp.json()

def _ns_update(table_id, keys_doc, updates_doc, env=None):
    update_attrs = [
        {"operation_type": "PUT", "attribute_path": [attr], "update_value": _to_ns(val)}
        for attr, val in updates_doc.items()
    ]
    body = [{
        "keys":              {k: _to_ns(v) for k, v in keys_doc.items()},
        "update_attributes": update_attrs,
    }]
    resp = requests.put(_ns_item_url(table_id), headers=_auth(env), json=body)
    _raise(resp)
    return resp.json()

def _ns_delete(table_id, keys_doc, env=None):
    body = [{"keys": {k: _to_ns(v) for k, v in keys_doc.items()}}]
    resp = requests.delete(_ns_item_url(table_id), headers=_auth(env), json=body)
    _raise(resp)
    return resp.json()

def _int(v):
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0

# Partition-key values namespaced by environment so dev/prod data is isolated
# even though Catalyst NoSQL tables are shared across environments in the same project
_PK_A = "A_P" if _ENV == "Production" else "A_D"
_PK_F = "F_P" if _ENV == "Production" else "F_D"
_PK_ING = "I_P" if _ENV == "Production" else "I_D"
_PK_VEN = "V_P" if _ENV == "Production" else "V_D"

def _now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def _to_analysis(doc):
    data = doc.get("data")
    if not isinstance(data, dict):
        data = {}
    return {
        "id":        doc.get("id", ""),
        "name":      doc.get("name", ""),
        "saved_at":  doc.get("saved_at", ""),
        "is_draft":  _int(doc.get("is_draft")),
        "folder_id": doc.get("folder_id", "") or "",
        "version":   _int(doc.get("version")) or 1,
        "data":      data,
    }

# ── FOLDERS ──────────────────────────────────────────────────

def db_list_folders():
    try:
        docs = _ns_query(_NS_FOLDERS_ID, "_pk", _PK_F)
        return [{"id": d["id"], "name": d["name"], "createdAt": d.get("created_at", "")}
                for d in docs]
    except Exception:
        logger.error("db_list_folders:\n%s", traceback.format_exc())
        return []

def db_get_folder_by_name(name):
    try:
        for d in _ns_query(_NS_FOLDERS_ID, "_pk", _PK_F):
            if d.get("name") == name:
                return d
        return None
    except Exception:
        logger.error("db_get_folder_by_name:\n%s", traceback.format_exc())
        return None

def db_insert_folder(fid, name, now):
    _ns_insert(_NS_FOLDERS_ID, {"_pk": _PK_F, "id": fid, "name": name, "created_at": now})

def db_get_folder_by_id(fid):
    try:
        extra = [{"attribute": "id", "operator": "equals", "value": {"S": fid}}]
        docs = _ns_query(_NS_FOLDERS_ID, "_pk", _PK_F, extra=extra)
        return docs[0] if docs else None
    except Exception:
        logger.error("db_get_folder_by_id:\n%s", traceback.format_exc())
        return None

def db_update_folder(fid, name):
    try:
        _ns_update(_NS_FOLDERS_ID, {"_pk": _PK_F, "id": fid}, {"name": name})
        return {"id": fid, "name": name}
    except Exception:
        logger.error("db_update_folder:\n%s", traceback.format_exc())
        return None

def db_delete_folder(fid):
    try:
        _ns_delete(_NS_FOLDERS_ID, {"_pk": _PK_F, "id": fid})
        return True
    except Exception:
        logger.error("db_delete_folder:\n%s", traceback.format_exc())
        return False

# ── VENDORS ──────────────────────────────────────────────────

def _to_vendor(d):
    return {
        "id": d.get("id", ""), "name": d.get("name", ""), "contact": d.get("contact", "") or "",
        "createdBy": d.get("created_by", "") or "", "createdAt": d.get("created_at", "") or "",
        "modifiedBy": d.get("modified_by", "") or "", "modifiedAt": d.get("modified_at", "") or "",
    }

def db_list_vendors():
    try:
        if not _NS_VENDORS_ID:
            return []
        return [_to_vendor(d) for d in _ns_query(_NS_VENDORS_ID, "_pk", _PK_VEN, env=_ENV)]
    except Exception:
        logger.error("db_list_vendors:\n%s", traceback.format_exc())
        return []

def db_get_vendor(vid):
    try:
        extra = [{"attribute": "id", "operator": "equals", "value": {"S": vid}}]
        docs = _ns_query(_NS_VENDORS_ID, "_pk", _PK_VEN, extra=extra, env=_ENV)
        return _to_vendor(docs[0]) if docs else None
    except Exception:
        logger.error("db_get_vendor:\n%s", traceback.format_exc())
        return None

def db_insert_vendor(vid, name, contact, who, now):
    _ns_insert(_NS_VENDORS_ID, {
        "_pk": _PK_VEN, "id": vid, "name": name, "contact": contact or "",
        "created_by": who, "created_at": now, "modified_by": who, "modified_at": now,
    }, env=_ENV)
    return _to_vendor({"id": vid, "name": name, "contact": contact, "created_by": who,
                        "created_at": now, "modified_by": who, "modified_at": now})

def db_update_vendor(vid, name, contact, who, now):
    try:
        _ns_update(_NS_VENDORS_ID, {"_pk": _PK_VEN, "id": vid},
                   {"name": name, "contact": contact or "", "modified_by": who, "modified_at": now}, env=_ENV)
        return db_get_vendor(vid)
    except Exception:
        logger.error("db_update_vendor:\n%s", traceback.format_exc())
        return None

def db_delete_vendor(vid):
    try:
        _ns_delete(_NS_VENDORS_ID, {"_pk": _PK_VEN, "id": vid}, env=_ENV)
        return True
    except Exception:
        logger.error("db_delete_vendor:\n%s", traceback.format_exc())
        return False

# ── INGREDIENTS ──────────────────────────────────────────────

def _to_ingredient(d):
    pricing = d.get("pricing")
    if not isinstance(pricing, list):
        pricing = []
    return {
        "id": d.get("id", ""), "name": d.get("name", ""), "pricing": pricing,
        "createdBy": d.get("created_by", "") or "", "createdAt": d.get("created_at", "") or "",
        "modifiedBy": d.get("modified_by", "") or "", "modifiedAt": d.get("modified_at", "") or "",
    }

def db_list_ingredients():
    try:
        if not _NS_INGREDIENTS_ID:
            return []
        return [_to_ingredient(d) for d in _ns_query(_NS_INGREDIENTS_ID, "_pk", _PK_ING, env=_ENV)]
    except Exception:
        logger.error("db_list_ingredients:\n%s", traceback.format_exc())
        return []

def db_get_ingredient(iid):
    try:
        extra = [{"attribute": "id", "operator": "equals", "value": {"S": iid}}]
        docs = _ns_query(_NS_INGREDIENTS_ID, "_pk", _PK_ING, extra=extra, env=_ENV)
        return _to_ingredient(docs[0]) if docs else None
    except Exception:
        logger.error("db_get_ingredient:\n%s", traceback.format_exc())
        return None

def db_insert_ingredient(iid, name, who, now):
    _ns_insert(_NS_INGREDIENTS_ID, {
        "_pk": _PK_ING, "id": iid, "name": name, "pricing": [],
        "created_by": who, "created_at": now, "modified_by": who, "modified_at": now,
    }, env=_ENV)
    return _to_ingredient({"id": iid, "name": name, "pricing": [], "created_by": who,
                            "created_at": now, "modified_by": who, "modified_at": now})

def db_update_ingredient(iid, name, pricing, who, now):
    try:
        updates = {"modified_by": who, "modified_at": now}
        if name is not None:
            updates["name"] = name
        if pricing is not None:
            updates["pricing"] = pricing
        _ns_update(_NS_INGREDIENTS_ID, {"_pk": _PK_ING, "id": iid}, updates, env=_ENV)
        return db_get_ingredient(iid)
    except Exception:
        logger.error("db_update_ingredient:\n%s", traceback.format_exc())
        return None

def db_delete_ingredient(iid):
    try:
        _ns_delete(_NS_INGREDIENTS_ID, {"_pk": _PK_ING, "id": iid}, env=_ENV)
        return True
    except Exception:
        logger.error("db_delete_ingredient:\n%s", traceback.format_exc())
        return False

# ── ANALYSES ─────────────────────────────────────────────────

def db_list_analyses():
    try:
        return [_to_analysis(d) for d in _ns_query(_NS_ANALYSES_ID, "_pk", _PK_A)]
    except Exception:
        logger.error("db_list_analyses:\n%s", traceback.format_exc())
        return []

def db_get_analysis(aid):
    try:
        extra = [{"attribute": "id", "operator": "equals", "value": {"S": aid}}]
        docs = _ns_query(_NS_ANALYSES_ID, "_pk", _PK_A, extra=extra)
        return _to_analysis(docs[0]) if docs else None
    except Exception:
        logger.error("db_get_analysis:\n%s", traceback.format_exc())
        return None

def db_upsert_analysis(aid, name, now, is_draft, data, folder_id, version):
    try:
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except Exception:
                data = {}
        existing = db_get_analysis(aid)
        doc = {
            "_pk":       _PK_A,
            "id":        aid,
            "name":      name,
            "saved_at":  now,
            "is_draft":  is_draft,
            "data":      data if isinstance(data, dict) else {},
            "folder_id": folder_id or "",
            "version":   version,
        }
        if existing:
            updates = {k: v for k, v in doc.items() if k not in ("_pk", "id")}
            _ns_update(_NS_ANALYSES_ID, {"_pk": _PK_A, "id": aid}, updates)
        else:
            _ns_insert(_NS_ANALYSES_ID, doc)
    except Exception as e:
        logger.error("FULL upsert error: %s | type: %s", str(e), type(e).__name__)
        logger.error("Args: %s", e.args)
        raise

def db_delete_analysis(aid):
    try:
        result = _ns_delete(_NS_ANALYSES_ID, {"_pk": _PK_A, "id": aid})
        logger.error("DELETE analysis %s — Catalyst response: %s", aid, result)
        # Verify deletion by querying for the item
        still_exists = db_get_analysis(aid)
        if still_exists:
            logger.error("DELETE FAILED: analysis %s still present after delete call", aid)
            return False
        return True
    except Exception:
        logger.error("db_delete_analysis:\n%s", traceback.format_exc())
        return False

def db_update_analysis_folder(aid, folder_id, now):
    try:
        existing = db_get_analysis(aid)
        if not existing:
            return None
        _ns_update(_NS_ANALYSES_ID, {"_pk": _PK_A, "id": aid},
                   {"folder_id": folder_id or "", "saved_at": now})
        return existing
    except Exception:
        logger.error("db_update_analysis_folder:\n%s", traceback.format_exc())
        return None

# ── HISTORY ──────────────────────────────────────────────────

def _strip_image(data):
    if not isinstance(data, dict):
        return data
    spec = data.get("specSheetState")
    if isinstance(spec, dict) and "img" in spec:
        return {**data, "specSheetState": {k: v for k, v in spec.items() if k != "img"}}
    return data

# Top-level analysis fields worth diffing individually, with display labels.
_DIFF_LABELS = {
    "productName": "Product Name", "productId": "Product ID", "productCategory": "Product Category",
    "sachetQty": "Sachet Qty", "sachetUnit": "Sachet Unit", "anchorUtil": "Anchor Util",
    "whatIfUnits": "What-If Units", "palletQty": "Pallet Qty", "palletUnit": "Pallet Unit",
    "recipeStatus": "Status", "recipeApproved": "Approved", "approvedDate": "Approved Date",
    "approvalVersion": "Approval Version",
}
# Fields too large/nested to diff value-by-value — just flag that they changed.
_DIFF_COMPLEX_FIELDS = {"ings", "specSheetState", "versionCounters"}

def _diff_fields(old_data, new_data):
    """Compares top-level fields of old vs new analysis data. Returns a list of
    human-readable 'Field: old -> new' strings for every field that changed."""
    if not isinstance(old_data, dict) or not isinstance(new_data, dict):
        return []
    changes = []
    norm_empty = lambda v: "" if v is None or v == "" else v
    for key in sorted(set(old_data.keys()) | set(new_data.keys())):
        old_val, new_val = old_data.get(key), new_data.get(key)
        if norm_empty(old_val) == norm_empty(new_val):
            continue
        label = _DIFF_LABELS.get(key, key)
        if key in _DIFF_COMPLEX_FIELDS:
            changes.append(f"{label} changed")
        else:
            changes.append(f"{label}: {old_val!r} → {new_val!r}")
    return changes

def db_insert_history(analysis_id, saved_at, saved_by, approval_version, changes_summary, data):
    if not _NS_HISTORY_ID:
        logger.warning("NS_HISTORY_ID not set — skipping history write")
        return
    try:
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except Exception:
                data = {}
        _ns_insert(_NS_HISTORY_ID, {
            "analysis_id":      analysis_id,
            "rowid":            uuid.uuid4().hex,
            "saved_at":         saved_at,
            "saved_by":         saved_by or "Unknown",
            "approval_version": approval_version or "",
            "changes_summary":  changes_summary or "",
            "data":             _strip_image(data) if isinstance(data, dict) else {},
        })
    except Exception:
        logger.error("db_insert_history failed:\n%s", traceback.format_exc())

def _parse_saved_at(s):
    """Parse saved_at string (ISO or legacy 'May 05, 09:31 PM') to datetime for sorting."""
    if not s:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        pass
    try:
        return datetime.strptime(s, "%b %d, %I:%M %p").replace(tzinfo=timezone.utc)
    except Exception:
        pass
    return datetime.min.replace(tzinfo=timezone.utc)

def db_list_history(analysis_id):
    if not _NS_HISTORY_ID:
        return []
    docs = _ns_query(_NS_HISTORY_ID, "analysis_id", analysis_id)
    result = [
        {
            "rowid":            d.get("rowid", ""),
            "analysis_id":      d.get("analysis_id", ""),
            "saved_at":         d.get("saved_at", ""),
            "saved_by":         d.get("saved_by", ""),
            "approval_version": d.get("approval_version", ""),
            "changes_summary":  d.get("changes_summary", ""),
        }
        for d in docs
    ]
    return sorted(result, key=lambda x: _parse_saved_at(x.get("saved_at", "")), reverse=True)

def db_get_history_snapshot(analysis_id, rowid):
    if not _NS_HISTORY_ID:
        return None
    try:
        extra = [{"attribute": "rowid", "operator": "equals", "value": {"S": rowid}}]
        docs = _ns_query(_NS_HISTORY_ID, "analysis_id", analysis_id, extra=extra)
        if not docs:
            return None
        d = docs[0]
        return {
            "rowid":            d.get("rowid", ""),
            "analysis_id":      d.get("analysis_id", ""),
            "saved_at":         d.get("saved_at", ""),
            "saved_by":         d.get("saved_by", ""),
            "approval_version": d.get("approval_version", ""),
            "changes_summary":  d.get("changes_summary", ""),
            "data":             d.get("data", {}),
        }
    except Exception:
        logger.error("db_get_history_snapshot failed:\n%s", traceback.format_exc())
        return None


@app.route("/api/analyses", methods=["GET"])
def list_analyses():
    rows = db_list_analyses()
    return jsonify([{"id": r["id"], "name": r["name"],
                     "savedAt": r["saved_at"], "isDraft": bool(int(r["is_draft"] or 0)),
                     "folderId": r["folder_id"] or None, "version": int(r["version"] or 1),
                     "approvalVersion": (r.get("data") or {}).get("approvalVersion", "") or ""}
                    for r in rows])


@app.route("/api/folders", methods=["GET"])
def list_folders():
    return jsonify(db_list_folders())

@app.route("/api/folders", methods=["POST"])
def create_folder():
    try:
        body = request.get_json() or {}
        name = (body.get("name") or "").strip()
        if not name:
            return jsonify({"error": "name is required"}), 400
        existing = db_get_folder_by_name(name)
        if existing:
            return jsonify({"id": existing["id"], "name": existing["name"], "createdAt": existing["created_at"]})
        fid = uuid.uuid4().hex
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        db_insert_folder(fid, name, now)
        return jsonify({"id": fid, "name": name, "createdAt": now})
    except Exception as e:
        logger.error("create_folder error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/folders/<fid>", methods=["PATCH"])
def rename_folder(fid):
    try:
        body = request.get_json() or {}
        name = (body.get("name") or "").strip()
        if not name:
            return jsonify({"error": "name is required"}), 400
        existing = db_get_folder_by_name(name)
        if existing and existing.get("id") != fid:
            return jsonify({"error": "name_taken", "message": f'A folder named "{name}" already exists.'}), 409
        result = db_update_folder(fid, name)
        if not result:
            return jsonify({"error": "Not found"}), 404
        return jsonify(result)
    except Exception as e:
        logger.error("rename_folder error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/folders/<fid>", methods=["DELETE"])
def delete_folder(fid):
    try:
        # Unfile all analyses in this folder first
        for a in db_list_analyses():
            if a.get("folder_id") == fid:
                now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                db_update_analysis_folder(a["id"], None, now)
        deleted = db_delete_folder(fid)
        if not deleted:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"deleted": fid})
    except Exception as e:
        logger.error("delete_folder error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/api/vendors", methods=["GET"])
def list_vendors():
    return jsonify(db_list_vendors())

@app.route("/api/vendors", methods=["POST"])
def create_vendor():
    try:
        body = request.get_json() or {}
        name = (body.get("name") or "").strip()
        if not name:
            return jsonify({"error": "name is required"}), 400
        if any(v["name"].strip().lower() == name.lower() for v in db_list_vendors()):
            return jsonify({"error": "name_taken", "message": f'A vendor named "{name}" already exists.'}), 409
        who = (body.get("modifiedBy") or _catalyst_user_name() or "Unknown")
        vid = uuid.uuid4().hex
        return jsonify(db_insert_vendor(vid, name, body.get("contact", ""), who, _now_iso()))
    except Exception as e:
        logger.error("create_vendor error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/vendors/<vid>", methods=["PATCH"])
def update_vendor(vid):
    try:
        body = request.get_json() or {}
        name = (body.get("name") or "").strip()
        if not name:
            return jsonify({"error": "name is required"}), 400
        if any(v["name"].strip().lower() == name.lower() and v["id"] != vid for v in db_list_vendors()):
            return jsonify({"error": "name_taken", "message": f'A vendor named "{name}" already exists.'}), 409
        who = (body.get("modifiedBy") or _catalyst_user_name() or "Unknown")
        result = db_update_vendor(vid, name, body.get("contact", ""), who, _now_iso())
        if not result:
            return jsonify({"error": "Not found"}), 404
        return jsonify(result)
    except Exception as e:
        logger.error("update_vendor error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/vendors/<vid>", methods=["DELETE"])
def delete_vendor(vid):
    try:
        deleted = db_delete_vendor(vid)
        if not deleted:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"deleted": vid})
    except Exception as e:
        logger.error("delete_vendor error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/api/ingredients", methods=["GET"])
def list_ingredients():
    return jsonify(db_list_ingredients())

@app.route("/api/ingredients", methods=["POST"])
def create_ingredient():
    try:
        body = request.get_json() or {}
        name = (body.get("name") or "").strip()
        if not name:
            return jsonify({"error": "name is required"}), 400
        if any(i["name"].strip().lower() == name.lower() for i in db_list_ingredients()):
            return jsonify({"error": "name_taken", "message": f'An ingredient named "{name}" already exists.'}), 409
        who = (body.get("modifiedBy") or _catalyst_user_name() or "Unknown")
        iid = uuid.uuid4().hex
        return jsonify(db_insert_ingredient(iid, name, who, _now_iso()))
    except Exception as e:
        logger.error("create_ingredient error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/ingredients/<iid>", methods=["PATCH"])
def update_ingredient(iid):
    try:
        body = request.get_json() or {}
        name = body.get("name")
        if name is not None:
            name = name.strip()
            if not name:
                return jsonify({"error": "name is required"}), 400
            if any(i["name"].strip().lower() == name.lower() and i["id"] != iid for i in db_list_ingredients()):
                return jsonify({"error": "name_taken", "message": f'An ingredient named "{name}" already exists.'}), 409
        pricing = body.get("pricing")
        if pricing is not None and not isinstance(pricing, list):
            return jsonify({"error": "pricing must be a list"}), 400
        who = (body.get("modifiedBy") or _catalyst_user_name() or "Unknown")
        result = db_update_ingredient(iid, name, pricing, who, _now_iso())
        if not result:
            return jsonify({"error": "Not found"}), 404
        return jsonify(result)
    except Exception as e:
        logger.error("update_ingredient error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/ingredients/<iid>", methods=["DELETE"])
def delete_ingredient(iid):
    try:
        deleted = db_delete_ingredient(iid)
        if not deleted:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"deleted": iid})
    except Exception as e:
        logger.error("delete_ingredient error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/ingredients/seed", methods=["POST"])
def seed_ingredients():
    """One-time/repeatable import: adds any ingredient name already used in a saved
    recipe but not yet present in the master ingredients table (with no pricing)."""
    try:
        body = request.get_json() or {}
        who = (body.get("modifiedBy") or _catalyst_user_name() or "Unknown")
        now = _now_iso()
        existing_names = {i["name"].strip().lower() for i in db_list_ingredients()}
        used_names = {}
        for a in db_list_analyses():
            for ing in ((a.get("data") or {}).get("ings") or []):
                nm = (ing.get("name") or "").strip()
                if nm and nm.lower() not in existing_names:
                    used_names.setdefault(nm.lower(), nm)
        created = []
        for nm in used_names.values():
            iid = uuid.uuid4().hex
            created.append(db_insert_ingredient(iid, nm, who, now))
        return jsonify({"created": created, "count": len(created)})
    except Exception as e:
        logger.error("seed_ingredients error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/api/analyses", methods=["POST"])
def save_analysis():
    try:
        body     = request.get_json() or {}
        aid      = body.get("id", "").strip()
        name     = body.get("name", "").strip()
        data     = body.get("data", {})
        is_draft = 1 if body.get("isDraft") else 0
        requested_draft = is_draft  # remember what the client asked for (before protection override)
        has_folder_key = "folderId" in body
        folder_id = body.get("folderId")
        expected_version = body.get("expectedVersion")
        force = bool(body.get("force"))
        force_history = bool(body.get("forceHistory"))
        if not aid or not name:
            return jsonify({"error": "id and name are required"}), 400
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        # Uniqueness check: reject if another analysis already has this name
        all_analyses = db_list_analyses()
        name_conflict = next((r for r in all_analyses if r["name"].strip().lower() == name.lower() and r["id"] != aid), None)
        if name_conflict:
            return jsonify({"error": "name_taken", "message": f'An analysis named "{name}" already exists. Please choose a different name.'}), 409
        row = db_get_analysis(aid)
        current_version = int(row["version"]) if row else 0
        if row and expected_version is not None and int(expected_version) != current_version and not force:
            return jsonify({"error": "version_conflict", "currentVersion": current_version, "savedAt": row["saved_at"]}), 409
        if row and not int(row["is_draft"] or 0) and is_draft:
            is_draft = 0  # don't downgrade a fully-saved analysis to draft
        effective_folder_id = folder_id if has_folder_key else (row["folder_id"] if row else None)
        # Only increment version on explicit (non-draft) saves.
        # Use requested_draft (not is_draft) because is_draft may be overridden by the protection above.
        new_version = (current_version + 1) if (row and not requested_draft) else (current_version or 1)
        # Write current version to history before overwriting.
        # Cooldown: skip if a history entry was already written for this analysis
        # within the last 2 minutes (prevents burst-clicking from creating duplicates).
        now_ts = time.time()
        _history_cooldown_hit = (now_ts - _history_cooldown.get(aid, 0)) < 120 and not force_history
        if row and not int(row.get("is_draft") or 0) and not _history_cooldown_hit:
            try:
                old_data = row.get("data", {})
                if not isinstance(old_data, dict):
                    old_data = {}
                old_approval_version = (old_data.get("approvalVersion") or
                    (old_data.get("specSheetState") or {}).get("approvalVersion") or "")
                saved_by = body.get("savedBy") or _catalyst_user_name() or "Unknown"
                user_summary = (body.get("changeSummary") or "").strip()
                auto_summary = "; ".join(_diff_fields(old_data, data))
                changes_summary = f"{user_summary} — Auto: {auto_summary}" if user_summary and auto_summary \
                    else user_summary or auto_summary
                db_insert_history(
                    analysis_id=aid,
                    saved_at=row.get("saved_at", now),
                    saved_by=saved_by,
                    approval_version=old_approval_version,
                    changes_summary=changes_summary,
                    data=old_data,
                )
                _history_cooldown[aid] = now_ts
            except Exception:
                logger.error("History write failed (non-fatal):\n%s", traceback.format_exc())
        db_upsert_analysis(aid, name, now, is_draft, data, effective_folder_id, new_version)
        return jsonify({"id": aid, "name": name, "savedAt": now, "isDraft": bool(is_draft),
                        "folderId": effective_folder_id, "version": new_version})
    except Exception as e:
        logger.error("save_analysis error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/analyses/<aid>", methods=["GET"])
def load_analysis(aid):
    row = db_get_analysis(aid)
    if not row:
        return jsonify({"error": "Not found"}), 404
    data = row.get("data", {})
    if not isinstance(data, dict):
        data = {}
    return jsonify({"id": row["id"], "name": row["name"], "savedAt": row["saved_at"],
                    "isDraft": bool(int(row["is_draft"] or 0)),
                    "folderId": row["folder_id"] or None,
                    "version": int(row["version"] or 1),
                    "data": data})


@app.route("/api/analyses/<aid>/folder", methods=["PATCH"])
def move_analysis_folder(aid):
    try:
        body = request.get_json() or {}
        folder_id = body.get("folderId")
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        existing = db_get_analysis(aid)
        if not existing:
            return jsonify({"error": "Not found"}), 404
        db_upsert_analysis(
            existing["id"], existing["name"], now,
            existing["is_draft"], existing.get("data", {}),
            folder_id, existing["version"],
        )
        logger.info("Moved analysis %s to folder %s", aid, folder_id)
        return jsonify({
            "id": aid, "name": existing["name"], "savedAt": now,
            "isDraft": bool(existing["is_draft"]),
            "folderId": folder_id, "version": existing["version"],
        })
    except Exception as e:
        logger.error("move_analysis_folder error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/analyses/<aid>", methods=["DELETE"])
def delete_analysis(aid):
    try:
        deleted = db_delete_analysis(aid)
        if not deleted:
            return jsonify({"error": "Not found"}), 404
        return jsonify({"deleted": aid})
    except Exception as e:
        logger.error("delete_analysis error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/debug/history-raw", methods=["GET"])
def debug_history_raw():
    try:
        analysis_id = request.args.get("analysis_id", "")
        rows = db_list_history(analysis_id) if analysis_id else []
        return jsonify({
            "ns_history_id": _NS_HISTORY_ID,
            "analysis_id": analysis_id,
            "row_count": len(rows),
            "rows": rows,
        })
    except Exception as e:
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500

@app.route("/api/analyses/<aid>/history", methods=["GET"])
def list_analysis_history(aid):
    try:
        items = db_list_history(aid)
        return jsonify(items)
    except Exception as e:
        logger.error("list_analysis_history error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

@app.route("/api/analyses/<aid>/history/<rowid>", methods=["GET"])
def get_history_snapshot(aid, rowid):
    try:
        snap = db_get_history_snapshot(aid, rowid)
        if not snap:
            return jsonify({"error": "Not found"}), 404
        return jsonify(snap)
    except Exception as e:
        logger.error("get_history_snapshot error:\n%s", traceback.format_exc())
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────────────────────
# COLORS — only what the frontend actually uses
# ─────────────────────────────────────────────────────────────
# Backgrounds
CY   = "FFFFFF00"  # yellow  — user input cells only
CW   = "FFFFFFFF"  # white   — all computed/data cells
CG8  = "FF1F2937"  # dark    — section headers, group header row bg
CG7  = "FF374151"  # mid-dark — KPI sub-label rows
CG1  = "FFF1F3F5"  # light   — totals row bg
CG50 = "FFF8F9FA"  # near-white — scenario input label cells

# Text colors
FW   = "FFFFFFFF"  # white (on dark bg)
FDK  = "FF111827"  # near-black — default data text
FG5  = "FF6B7280"  # grey — subtitles
FG4  = "FF9CA3AF"  # lighter grey
FYL  = "FFFCD34D"  # amber-brown — yellow input values & "VENDOR INPUTS" label
FGR  = "FF15803D"  # green — "RECIPE"/"COST" label + green values
FTEAL= "FF5EEAD4"  # teal — "COST" group label
FOR_ = "FFC2410C"  # orange — "MOQ REFERENCE" label
FPU  = "FF6D28D9"  # purple — "ANCHOR ANALYSIS" label
FRD  = "FFDC2626"  # red — "ELIG." label + negative/risk values
FBL  = "FF1D4ED8"  # blue — blue values (Min MOQ Cost card etc.)
FAMB = "FFD97706"  # amber — pct-sum highlight

# Number format strings
NF_INT   = "#,##0"
NF_DEC2  = "#,##0.00"
NF_DEC3  = "#,##0.000"
NF_PCT   = "0.00%"
NF_PCT1  = "0.0%"
NF_G1    = '#,##0.0" g"'
NF_G2    = '#,##0.00" g"'
NF_D2    = '"$"#,##0.00'
NF_D4    = '"$"#,##0.0000'
NF_D6    = '"$"#,##0.000000'
NF_UNITS = '#,##0 "units"'
# Delta: RED when positive (costs more = bad), GREEN when negative (costs less = good), dash for zero
NF_DELTA_G = '[Red]"+$"#,##0.000000;[Green]"-$"#,##0.000000;"-"'
NF_DELTA_U = '[Red]"+$"#,##0.0000;[Green]"-$"#,##0.0000;"-"'


def _fill(c):  return PatternFill("solid", fgColor=c)
def _font(bold=False, sz=11, color=FDK):
    return Font(name="Calibri", size=sz, bold=bold, color=color)
def _align(h="left", wrap=False):
    return Alignment(horizontal=h, vertical="center", wrap_text=wrap)
def _thin():
    s = Side(style="thin", color="FFD1D5DB")
    return Border(left=s, right=s, top=s, bottom=s)
def _dark():
    s = Side(style="thin", color="FF374151")
    return Border(left=s, right=s, top=s, bottom=s)
def _w(ws, col, width):
    ws.column_dimensions[get_column_letter(col)].width = width

def _sec(ws, r, c1, c2, text, sz=11):
    """Dark full-width section bar."""
    if c1 != c2:
        ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
    cell = ws.cell(row=r, column=c1, value=text)
    cell.fill = _fill(CG8); cell.font = _font(True, sz, FW)
    cell.alignment = _align("left"); cell.border = _dark()

def _grp(ws, r, c1, c2, text, fc=FW):
    """Group header spanning columns — dark bg, colored text label."""
    if c1 != c2:
        ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
    cell = ws.cell(row=r, column=c1, value=text)
    cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
    cell.alignment = _align("center"); cell.border = _dark()

def _ch(ws, r, c, text, fc=FW):
    """Column header cell — dark bg."""
    cell = ws.cell(row=r, column=c, value=text)
    cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = _dark()

def _inp(ws, r, c, val, al="right", nf=None):
    """Yellow user-input cell."""
    cell = ws.cell(row=r, column=c, value=val)
    cell.fill = _fill(CY); cell.font = _font(False, 11, FDK)
    cell.alignment = _align(al); cell.border = _thin()
    if nf: cell.number_format = nf

def _dat(ws, r, c, val, fc=FDK, bold=False, al="right", nf=None, sz=11):
    """White computed/data cell — no background tint."""
    cell = ws.cell(row=r, column=c, value=val)
    cell.fill = _fill(CW); cell.font = _font(bold, sz, fc)
    cell.alignment = _align(al); cell.border = _thin()
    if nf: cell.number_format = nf

def _tot(ws, r, c, val, fc=FDK, bold=True, al="right", nf=None):
    """Totals row cell — light grey bg."""
    cell = ws.cell(row=r, column=c, value=val)
    cell.fill = _fill(CG1); cell.font = _font(bold, 11, fc)
    cell.alignment = _align(al); cell.border = _thin()
    if nf: cell.number_format = nf


# ─────────────────────────────────────────────────────────────
# UNIT CONVERSION FORMULA FRAGMENTS
# ─────────────────────────────────────────────────────────────
def _u2g(val, unit_ref):
    return (f'({val}*IF({unit_ref}="lb",453.592,'
            f'IF({unit_ref}="kg",1000,'
            f'IF({unit_ref}="oz",28.34952,'
            f'IF({unit_ref}="gal",3785.41,1)))))')

def _g2u(grams, unit_ref):
    return (f'({grams}/IF({unit_ref}="lb",453.592,'
            f'IF({unit_ref}="kg",1000,'
            f'IF({unit_ref}="oz",28.34952,'
            f'IF({unit_ref}="gal",3785.41,1)))))')


# ═════════════════════════════════════════════════════════════
# COLUMN MAP  (18 columns, matching frontend exactly)
#
#  A(1)  Ingredient name           — user input (yellow, left)
#  B(2)  MOQ amount                — user input (yellow)
#  C(3)  MOQ unit                  — user input (yellow, center)
#  D(4)  PI amount                 — user input (yellow)
#  E(5)  PI unit                   — user input (yellow, center)
#  F(6)  Cost/unit amount          — user input (yellow)
#  G(7)  Cost unit                 — user input (yellow, center)
#  H(8)  Formula %                 — user input (yellow)
#  I(9)  g/Unit                    — computed  (white)
#  J(10) Cost/g                    — computed  (white)
#  K(11) Cost/Unit                 — computed  (white)
#  L(12) MOQ (g)                   — computed  (white)
#  M(13) PI (g)                    — computed  (white)
#  N(14) MOQ Cost $                — computed  (white)
#  O(15) Anchor Score              — computed  (white)
#  P(16) Units to Hit              — computed  (white)
#  Q(17) Rank                      — computed  (white, center)
#  R(18) Elig Y/N                  — user input (yellow, center)
# ═════════════════════════════════════════════════════════════

def build_excel(analysis_name, unit_weight_g, product_name, product_id, product_category,
                recipe_status, approval_version, anchor_util_pct, what_if_units,
                pallet_qty, pallet_unit, ingredients):
    wb = Workbook()
    ws = wb.active
    ws.title = "Analysis"
    N = len(ingredients)

    # Column widths (col A wider for Section 1/output labels; col B wider for values)
    for col, width in {
        1: 38, 2: 16, 3: 6, 4: 9, 5: 6, 6: 11, 7: 6,
        8: 10, 9: 10, 10: 11, 11: 12, 12: 13, 13: 11,
        14: 12, 15: 12, 16: 13, 17: 8, 18: 6,
    }.items():
        _w(ws, col, width)

    # ── Row index constants ───────────────────────────────────
    # Section 1: stacked label|value rows (A=label, B=value, no merging)
    # Status + Version sit at right cols (J=10, K=11) of R_1A and R_1B
    R_HDR  = 1
    R_S1   = 2   # Section 1 header
    # Row 3: blank after S1
    R_1A   = 4   # Product Name  (+Status right J/K)
    R_1B   = 5   # Product ID/SKU (+Version right J/K)
    R_1C   = 6   # Category
    R_1F   = 7   # Unit Weight (g)   → SG = $B$7
    R_1G   = 8   # Anchor Util %     → AU = $B$8
    R_1H   = 9   # Pallet Size
    # Row 10: blank
    R_S2   = 11
    # Row 12: blank after S2
    R_KH   = 13  # Output Details header
    R_KR1  = 14  # Rec MOQ
    R_KR2  = 15  # Cost/gram
    R_KR3  = 16  # Cost/unit
    # Row 17: blank
    R_GH   = 18
    R_CH   = 19
    R_IF   = 20
    R_IL   = R_IF + N - 1
    R_IT   = R_IL + 1
    R_S3   = R_IT + 2
    R_S3H  = R_S3 + 2   # Section 3 two-panel header row (blank at R_S3+1)
    R_WI   = R_S3 + 3   # What-If input (left) / first right-panel output row
    R_BH   = R_S3 + 8   # Breakdown header (blank at R_S3+7)
    R_BGH  = R_BH + 1
    R_BCH  = R_BGH + 1
    R_BF   = R_BCH + 1
    R_BL   = R_BF + N - 1
    R_BT   = R_BL + 1

    fr, lr = R_IF, R_IL
    bf, bl = R_BF, R_BL

    # Pallet weight in grams — kept as a live formula (input cell × unit factor) so
    # editing the "Avg Pallet Weight" cell in the exported sheet actually recalculates,
    # same as the other two yellow input cells below.
    _pu = str(pallet_unit or "lb").lower()
    _pc = {"lb": 453.592, "kg": 1000.0, "oz": 28.34952, "gal": 3785.41}

    SG      = f"$B${R_1F}"    # unit weight g  (col B of row R_1F = $B$7)
    AU      = f"$B${R_1G}"    # anchor util    (col B of row R_1G = $B$8)
    PALG    = f"($B${R_1H}*{_pc.get(_pu, 1.0)})"  # pallet weight in grams — live cell ref × unit factor
    WI_REF  = f"$B${R_WI}"    # what-if input  (col B)
    REC_MOQ = f"$B${R_KR1}"   # rec MOQ cell   (col B)
    plan_u  = f"IF({WI_REF}>0,{WI_REF},{REC_MOQ})"

    K_RNG  = f"$K${fr}:$K${lr}"
    P_RNG  = f"$P${fr}:$P${lr}"
    Q_RNG  = f"$Q${fr}:$Q${lr}"
    EL_RNG = f"$R${fr}:$R${lr}"

    # ── HEADER ROW ───────────────────────────────────────────
    ws.row_dimensions[R_HDR].height = 22
    ws.merge_cells(start_row=R_HDR, start_column=1, end_row=R_HDR, end_column=18)
    hdr = ws.cell(row=R_HDR, column=1,
                  value=f"{analysis_name or 'Analysis'}  ·  MOQ & Purchase Analysis")
    hdr.fill = _fill(CG8); hdr.font = _font(True, 13, FW)
    hdr.alignment = _align("left"); hdr.border = _dark()

    # ── SECTION 1 (stacked rows, label A | value B, no merge) ───
    _sec(ws, R_S1, 1, 18, "  Section 1 — Product & Scenario Inputs")
    ws.row_dimensions[3].height = 6   # blank after S1 header

    def _s1row(row, lbl, val, is_inp=True, nf=None):
        ws.row_dimensions[row].height = 17
        la = ws.cell(row=row, column=1, value=lbl)
        la.fill = _fill(CG50); la.font = _font(True, 9, FG5)
        la.alignment = _align("left"); la.border = _thin()
        vb = ws.cell(row=row, column=2, value=val)
        vb.fill = _fill(CY if is_inp else CW)
        vb.font = _font(False, 11, FDK)
        vb.alignment = _align("left"); vb.border = _thin()
        if nf: vb.number_format = nf

    def _s1row_r(row, lbl, val):
        """Status/Version on right side at cols J(10) and K(11)."""
        la = ws.cell(row=row, column=10, value=lbl)
        la.fill = _fill(CG50); la.font = _font(True, 9, FG5)
        la.alignment = _align("left"); la.border = _thin()
        vb = ws.cell(row=row, column=11, value=val)
        vb.fill = _fill(CW); vb.font = _font(False, 11, FDK)
        vb.alignment = _align("left"); vb.border = _thin()

    _s1row(R_1A, "Product Name:",   product_name or "")
    _s1row(R_1B, "Product ID/SKU:", product_id or "")
    _s1row(R_1C, "Category:",       product_category or "")
    _s1row(R_1F, "Unit Weight (g):", unit_weight_g,           nf=NF_DEC2)
    _s1row(R_1G, "Anchor Util %:",  anchor_util_pct / 100,    nf=NF_PCT)
    _s1row(R_1H, f"Avg Pallet Weight ({pallet_unit or 'lb'}):",
                                     int(pallet_qty) if pallet_qty else 0, nf=NF_INT)

    _s1row_r(R_1A, "Status:",  recipe_status or "")
    _s1row_r(R_1B, "Version:", approval_version or "")

    # blank rows 10 (before S2) and 12 (after S2)
    ws.row_dimensions[10].height = 6

    # ── SECTION 2 HEADER ─────────────────────────────────────
    ws.row_dimensions[R_S2].height = 15
    _sec(ws, R_S2, 1, 18, "  Section 2 — Recipe & Vendor Input")
    ws.row_dimensions[12].height = 6   # blank after S2 header

    # ── OUTPUT DETAILS TABLE (2-column: label | value) ───────
    elig_ct = f'COUNTIF({EL_RNG},"Y")'
    t3_num  = (f'SUMPRODUCT(({EL_RNG}="Y")*({Q_RNG}<=3)*({P_RNG}*{K_RNG}>0)*{P_RNG}*{P_RNG}*{K_RNG})')
    t3_den  = (f'SUMPRODUCT(({EL_RNG}="Y")*({Q_RNG}<=3)*({P_RNG}*{K_RNG}>0)*{P_RNG}*{K_RNG})')
    fp_num  = f'SUMPRODUCT(({EL_RNG}="Y")*({P_RNG}*{K_RNG}>0)*{P_RNG}*{P_RNG}*{K_RNG})'
    fp_den  = f'SUMPRODUCT(({EL_RNG}="Y")*({P_RNG}*{K_RNG}>0)*{P_RNG}*{K_RNG})'
    rec_f   = (f'=IF({elig_ct}>=3,'
               f'IFERROR(CEILING({t3_num}/{t3_den},1),0),'
               f'IFERROR(CEILING({fp_num}/{fp_den},1),0))')

    # Output Details table header (A=label, B=output — no merging)
    ws.row_dimensions[R_KH].height = 14
    kh_l = ws.cell(row=R_KH, column=1, value="Output Details")
    kh_l.fill = _fill(CG7); kh_l.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    kh_l.alignment = _align("left"); kh_l.border = _dark()
    kh_v = ws.cell(row=R_KH, column=2, value="Output")
    kh_v.fill = _fill(CG7); kh_v.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    kh_v.alignment = _align("right"); kh_v.border = _dark()

    kpi_rows = [
        (R_KR1, "Recommended MOQ (Snapped)",          rec_f,                                  NF_UNITS, FAMB),
        (R_KR2, "Recipe Cost / Gram  (raw material)", f"=IFERROR(SUM(K{fr}:K{lr})/{SG},0)",  NF_D6,    FGR),
        (R_KR3, "Recipe Cost / Unit  (raw material)", f"=SUM(K{fr}:K{lr})",                   NF_D4,    FGR),
    ]
    for row, lbl, formula, nf, fc in kpi_rows:
        ws.row_dimensions[row].height = 18
        lc = ws.cell(row=row, column=1, value=lbl)
        lc.fill = _fill(CW); lc.font = _font(False, 10, FDK)
        lc.alignment = _align("left"); lc.border = _thin()
        vc = ws.cell(row=row, column=2, value=formula)
        vc.fill = _fill(CW); vc.font = Font(name="Calibri", size=12, bold=True, color=fc)
        vc.alignment = _align("right"); vc.border = _thin(); vc.number_format = nf

    # blank row 17 (between Output Details and ingredient matrix)
    ws.row_dimensions[17].height = 6

    # ── GROUP HEADERS ─────────────────────────────────────────
    ws.row_dimensions[R_GH].height = 13
    ws.merge_cells(start_row=R_GH, start_column=1, end_row=R_CH, end_column=1)
    ic = ws.cell(row=R_GH, column=1, value="INGREDIENT")
    ic.fill = _fill(CG8); ic.font = _font(True, 9, FW)
    ic.alignment = Alignment(horizontal="left", vertical="center"); ic.border = _dark()

    grp_spans = [
        (2,  7,  "VENDOR INPUTS",   FW),
        (8,  9,  "RECIPE",          FW),
        (10, 11, "COST",            FW),
        (12, 14, "MOQ REFERENCE",   FW),
        (15, 17, "ANCHOR ANALYSIS", FW),
        (18, 18, "ELIG.",           FW),
    ]
    for c1, c2, lbl, fc in grp_spans:
        if c1 != c2:
            ws.merge_cells(start_row=R_GH, start_column=c1, end_row=R_GH, end_column=c2)
        cell = ws.cell(row=R_GH, column=c1, value=lbl)
        cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
        cell.alignment = _align("center"); cell.border = _dark()

    # ── COLUMN HEADERS ────────────────────────────────────────
    ws.row_dimensions[R_CH].height = 28
    col_hdrs = [
        (2,  "MOQ",          FW),   (3,  "MOQ Unit",     FW),
        (4,  "PI",           FW),   (5,  "PI Unit",      FW),
        (6,  "Cost/Unit",    FW),   (7,  "Cost Unit",    FW),
        (8,  "Formula %",    FW),   (9,  "g/Unit",       FW),
        (10, "Cost/g",       FW),   (11, "Cost/Unit",    FW),
        (12, "MOQ (g)",      FW),   (13, "PI (g)",       FW),   (14, "MOQ Cost $", FW),
        (15, "Anch. Score",  FW),   (16, "Units to Hit", FW),   (17, "Rank",       FW),
        (18, "Elig Y/N",     FW),
    ]
    for col, text, fc in col_hdrs:
        cell = ws.cell(row=R_CH, column=col, value=text)
        cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = _dark()

    # ── INGREDIENT ROWS ───────────────────────────────────────
    for i, ing in enumerate(ingredients):
        row = R_IF + i
        ws.row_dimensions[row].height = 15

        moq_amt  = float(ing.get("moq")       or 0)
        moq_unit = str(ing.get("unit")        or "lb").strip() or "lb"
        pi_amt   = float(ing.get("pi")        or 0)
        pi_unit_r= str(ing.get("piUnit")      or "").strip()
        pi_unit  = pi_unit_r if pi_unit_r else moq_unit
        cost_amt = float(ing.get("costPerLb") or 0)
        cost_unit= str(ing.get("costUnit")    or "lb").strip() or "lb"
        pct_dec  = float(ing.get("pct")       or 0)
        anch_ovr = ing.get("anchorOvr")
        elig     = anch_ovr if anch_ovr in ("Y","N") else "Y"

        def r_(l): return f"{l}{row}"
        B=r_("B"); C=r_("C"); D=r_("D"); E=r_("E")
        F=r_("F"); G=r_("G"); H=r_("H"); I_=r_("I"); J=r_("J")
        K=r_("K"); L=r_("L"); M=r_("M"); N_=r_("N")
        P_=r_("P"); Q_=r_("Q"); R_=r_("R")

        _inp(ws, row, 1,  ing.get("name",""), al="left")
        _inp(ws, row, 2,  moq_amt,   al="right",  nf=NF_DEC2)
        _inp(ws, row, 3,  moq_unit,  al="center")
        _inp(ws, row, 4,  pi_amt,    al="right",  nf=NF_DEC2)
        _inp(ws, row, 5,  pi_unit,   al="center")
        _inp(ws, row, 6,  cost_amt,  al="right",  nf='"$"#,##0.0000')
        _inp(ws, row, 7,  cost_unit, al="center")
        _inp(ws, row, 8,  pct_dec,   al="right",  nf=NF_PCT)
        _inp(ws, row, 18, elig,      al="center")

        _dat(ws, row, 9,  f"={SG}*{H}",                       nf=NF_DEC3)
        _dat(ws, row, 10, f"=IFERROR({F}/{_u2g('1',G)},0)",   nf=NF_D6)
        _dat(ws, row, 11, f"={I_}*{J}",                        nf=NF_D4)
        _dat(ws, row, 12, f"={_u2g(B,C)}",                    nf=NF_DEC2)
        _dat(ws, row, 13, f'=IFERROR(IF(OR({D}="",{D}=0),"—",{_u2g(D,E)}),"—")', nf=NF_DEC2)
        _dat(ws, row, 14, f"={L}*{J}",                        nf=NF_D2)
        _dat(ws, row, 15, f'=IF({R_}="Y",{N_}*{AU},0)',       nf=NF_D2)
        _dat(ws, row, 16, f'=IFERROR(IF({R_}="Y",({L}*{AU})/{I_},0),0)', nf=NF_DEC3)
        rank_f = (f'=IFERROR(IF(AND({R_}="Y",{P_}>0,{K}>0),'
                  f'1+SUMPRODUCT(({EL_RNG}="Y")*({P_RNG}*{K_RNG}>{P_}*{K})),'
                  f'"—"),"—")')
        _dat(ws, row, 17, rank_f, al="center")

    # ── MATRIX TOTALS ─────────────────────────────────────────
    ws.row_dimensions[R_IT].height = 16
    ws.merge_cells(start_row=R_IT, start_column=1, end_row=R_IT, end_column=7)
    tc = ws.cell(row=R_IT, column=1, value="TOTALS")
    tc.fill = _fill(CG1); tc.font = _font(True, 11, FDK)
    tc.alignment = _align("left"); tc.border = _thin()
    _tot(ws, R_IT, 8,  f"=SUM(H{fr}:H{lr})", fc=FGR, nf=NF_PCT)
    _tot(ws, R_IT, 9,  f"={SG}",              fc=FDK, nf=NF_G2)
    _tot(ws, R_IT, 10, f"=SUM(J{fr}:J{lr})", fc=FDK, nf=NF_D6)
    _tot(ws, R_IT, 11, f"=SUM(K{fr}:K{lr})", fc=FDK, nf=NF_D4)
    _tot(ws, R_IT, 12, ""); _tot(ws, R_IT, 13, "")
    _tot(ws, R_IT, 14, f"=SUM(N{fr}:N{lr})", fc=FDK, nf=NF_D2)
    for c in range(15, 19): _tot(ws, R_IT, c, "")

    # ── SECTION 3 HEADER ─────────────────────────────────────
    ws.row_dimensions[R_S3].height = 15
    _sec(ws, R_S3, 1, 18, "  Section 3 — What-If Scenario Analysis")
    ws.row_dimensions[R_S3 + 1].height = 6  # blank after S3 header

    # Two-panel header row: "Input Details | Output"  +  "Output Details | Output"
    ws.row_dimensions[R_S3H].height = 14
    lph_l = ws.cell(row=R_S3H, column=1, value="Input Details")
    lph_l.fill = _fill(CG7); lph_l.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    lph_l.alignment = _align("left"); lph_l.border = _dark()
    lph_v = ws.cell(row=R_S3H, column=2, value="Output")
    lph_v.fill = _fill(CG7); lph_v.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    lph_v.alignment = _align("right"); lph_v.border = _dark()
    ws.merge_cells(start_row=R_S3H, start_column=4, end_row=R_S3H, end_column=8)
    rph_l = ws.cell(row=R_S3H, column=4, value="Output Details")
    rph_l.fill = _fill(CG7); rph_l.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    rph_l.alignment = _align("left"); rph_l.border = _dark()
    rph_v = ws.cell(row=R_S3H, column=9, value="Output")
    rph_v.fill = _fill(CG7); rph_v.font = Font(name="Calibri", size=9, bold=True, color=FG4)
    rph_v.alignment = _align("right"); rph_v.border = _dark()

    # Left panel: What-If input (row R_WI, cols 1-2)
    ws.row_dimensions[R_WI].height = 18
    wi_lbl = ws.cell(row=R_WI, column=1, value="Target Units  'What If' MOQ")
    wi_lbl.fill = _fill(CG50); wi_lbl.font = _font(True, 10, FG5)
    wi_lbl.alignment = _align("left"); wi_lbl.border = _thin()
    wi_inp = ws.cell(row=R_WI, column=2, value=int(what_if_units) if what_if_units else 0)
    wi_inp.fill = _fill(CY); wi_inp.font = Font(name="Calibri", size=12, bold=True, color=FDK)
    wi_inp.alignment = _align("right"); wi_inp.border = _thin(); wi_inp.number_format = NF_INT

    # Right panel: 4 output rows (cols 4-8 merged label, col 9 value)
    # G_sum: uses arithmetic SUMPRODUCT (avoids IF inside SUMPRODUCT for Excel compatibility)
    # Q col of breakdown = Incl Lef g toggle; G col = Purchased $; K col = Used $
    G_sum  = (f'SUMPRODUCT(($Q${bf}:$Q${bl}="Y")*$G${bf}:$G${bl}'
              f'+($Q${bf}:$Q${bl}<>"Y")*$K${bf}:$K${bl})')
    util_f = f"=IFERROR(SUM(H{bf}:H{bl})/SUM(F{bf}:F{bl}),0)"
    cpg_wi = f"=IFERROR({G_sum}/({plan_u}*{SG}),0)"
    out_rows = [
        (R_WI,     "Units Used for Purchasing Plan",              f"={plan_u}", NF_UNITS, FDK),
        (R_WI + 1, "Utilization at Purchase Plan Units",          util_f,       NF_PCT,   FDK),
        (R_WI + 2, "Cost per/ gram  (raw material cost - g)",     cpg_wi,       NF_D6,    FGR),
        (R_WI + 3, "Recommended Purchase Plan Units  (Snapped)",  rec_f,        NF_UNITS, FAMB),
    ]
    for row, lbl, formula, nf, fc in out_rows:
        ws.row_dimensions[row].height = 18
        ws.merge_cells(start_row=row, start_column=4, end_row=row, end_column=8)
        lc = ws.cell(row=row, column=4, value=lbl)
        lc.fill = _fill(CW); lc.font = _font(False, 10, FDK)
        lc.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        lc.border = _thin()
        vc = ws.cell(row=row, column=9, value=formula)
        vc.fill = _fill(CW); vc.font = Font(name="Calibri", size=12, bold=True, color=fc)
        vc.alignment = _align("right"); vc.border = _thin(); vc.number_format = nf

    # blank row before breakdown
    ws.row_dimensions[R_BH - 1].height = 6

    # ── PURCHASE BREAKDOWN ────────────────────────────────────
    ws.row_dimensions[R_BH].height = 15
    ws.merge_cells(start_row=R_BH, start_column=1, end_row=R_BH, end_column=17)
    bh = ws.cell(row=R_BH, column=1,
                 value=f'="Purchase Breakdown  @  "&TEXT({plan_u},"#,##0")&" units"')
    bh.fill = _fill(CG8); bh.font = _font(True, 11, FW)
    bh.alignment = _align("left"); bh.border = _dark()
    for c in range(17, 19):
        ws.cell(row=R_BH, column=c).fill = _fill(CG8)
        ws.cell(row=R_BH, column=c).border = _dark()

    ws.row_dimensions[R_BGH].height = 11
    bkd_grps = [
        (1,  1,  "INGREDIENT",        FW), (2,  2,  "g NEEDED",        FW),
        (3,  7,  "PURCHASE ANALYSIS", FW), (8,  10, "GRAMS",           FW),
        (11, 13, "$",                 FW), (14, 16, "PALLETS",         FW),
        (17, 17, "GRAMS",             FW),
    ]
    for c1, c2, lbl, fc in bkd_grps:
        if c1 != c2:
            ws.merge_cells(start_row=R_BGH, start_column=c1, end_row=R_BGH, end_column=c2)
        cell = ws.cell(row=R_BGH, column=c1, value=lbl)
        cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
        cell.alignment = _align("center"); cell.border = _dark()
    ws.cell(row=R_BGH, column=18).fill = _fill(CG8)
    ws.cell(row=R_BGH, column=18).border = _dark()

    ws.row_dimensions[R_BCH].height = 26
    bkd_cols = [
        (1, "Ingredient", FW),   (2, "g Needed",      FW),
        (3, "# MOQ",      FW),   (4, "# PI",          FW),   (5, "Buy Qty",       FW),
        (6, "g to Buy",   FW),   (7, "Purchased $",   FW),
        (8, "Used g",     FW),   (9, "Leftover g",    FW),   (10, "Util %",       FW),
        (11, "Used $",    FW),   (12, "Leftover $",   FW),   (13, "$ Util %",     FW),
        (14, "Used plts", FW),   (15, "Leftover plts",FW),   (16, "Pallet Util %",FW),
        (17, "Incl Lef g",FW),
    ]
    for col, lbl, fc in bkd_cols:
        cell = ws.cell(row=R_BCH, column=col, value=lbl)
        cell.fill = _fill(CG8); cell.font = Font(name="Calibri", size=9, bold=True, color=fc)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = _dark()
    ws.cell(row=R_BCH, column=18).fill = _fill(CG8)
    ws.cell(row=R_BCH, column=18).border = _dark()

    for i in range(N):
        ir  = R_IF + i
        row = R_BF + i
        ws.row_dimensions[row].height = 15

        mA = f"A{ir}"; mC = f"C{ir}"; mI = f"I{ir}"
        mJ = f"J{ir}"; mL = f"L{ir}"; mM = f"M{ir}"

        pi_safe = f"IF(ISNUMBER({mM}),{mM},0)"
        _dat(ws, row, 1,  f"={mA}",  al="left")
        _dat(ws, row, 2,  f"={mI}*{plan_u}",  nf=NF_DEC2)
        _dat(ws, row, 3,  "=1", al="center", nf=NF_INT)
        _dat(ws, row, 4,  (f"=IFERROR(IF(OR({pi_safe}=0,{mL}>=B{row}),0,"
                            f"CEILING((B{row}-{mL})/{pi_safe},1)),0)"),
             al="center", nf=NF_INT)
        g_buy = (f"=IF({pi_safe}=0,MAX(B{row},{mL}),{mL}+D{row}*{pi_safe})")
        bq = ws.cell(row=row, column=5,
                     value=f'=IFERROR(TEXT({_g2u(f"F{row}",mC)},"#,##0.####")&" "&{mC},"—")')
        bq.fill = _fill(CW); bq.font = Font(name="Calibri", size=11, bold=True, color=FDK)
        bq.alignment = _align("right"); bq.border = _thin()
        _dat(ws, row, 6,  g_buy,                    nf=NF_DEC2)
        _dat(ws, row, 7,  f"=F{row}*{mJ}",          nf=NF_D2)
        _dat(ws, row, 8,  f"=B{row}",                nf=NF_DEC2)
        _dat(ws, row, 9,  f"=F{row}-B{row}",         nf=NF_DEC2)
        _dat(ws, row, 10, f"=IFERROR(B{row}/F{row},0)", al="center", nf=NF_PCT1)
        _dat(ws, row, 11, f"=B{row}*{mJ}",              nf=NF_D2)
        _dat(ws, row, 12, f"=G{row}-K{row}",             nf=NF_D2)
        _dat(ws, row, 13, f"=IFERROR(K{row}/G{row},0)",  al="center", nf=NF_PCT1)
        _dat(ws, row, 14, f"=IFERROR(H{row}/{PALG},0)",  al="right",  nf="#,##0.000")
        _dat(ws, row, 15, f"=IFERROR(I{row}/{PALG},0)",  al="right",  nf="#,##0.000")
        _dat(ws, row, 16, f"=IFERROR(H{row}/F{row},0)",  al="center", nf=NF_PCT1)
        grams_ovr = str(ingredients[i].get("gramsOvr") or "Y")
        _inp(ws, row, 17, grams_ovr if grams_ovr in ("Y","N") else "Y", al="center")
        ws.cell(row=row, column=18).fill   = _fill(CW)
        ws.cell(row=row, column=18).border = _thin()

    ws.row_dimensions[R_BT].height = 16
    _tot(ws, R_BT, 1,  "TOTALS", al="left")
    _tot(ws, R_BT, 2,  f"=SUM(B{bf}:B{bl})",                                nf=NF_DEC2)
    _tot(ws, R_BT, 3, ""); _tot(ws, R_BT, 4, ""); _tot(ws, R_BT, 5, "")
    _tot(ws, R_BT, 6,  f"=SUM(F{bf}:F{bl})",                                nf=NF_DEC2)
    _tot(ws, R_BT, 7,  f"=SUM(G{bf}:G{bl})",                                nf=NF_D2)
    _tot(ws, R_BT, 8,  f"=SUM(H{bf}:H{bl})",                                nf=NF_DEC2)
    _tot(ws, R_BT, 9,  f"=SUM(I{bf}:I{bl})",                                nf=NF_DEC2)
    _tot(ws, R_BT, 10, f"=IFERROR(SUM(H{bf}:H{bl})/SUM(F{bf}:F{bl}),0)",   nf=NF_PCT1, al="center")
    _tot(ws, R_BT, 11, f"=SUM(K{bf}:K{bl})",                                nf=NF_D2)
    _tot(ws, R_BT, 12, f"=SUM(L{bf}:L{bl})",                                nf=NF_D2)
    _tot(ws, R_BT, 13, f"=IFERROR(SUM(K{bf}:K{bl})/SUM(G{bf}:G{bl}),0)",   nf=NF_PCT1, al="center")
    _tot(ws, R_BT, 14, f"=IFERROR(SUM(H{bf}:H{bl})/{PALG},0)",              nf="#,##0.000")
    _tot(ws, R_BT, 15, f"=IFERROR(SUM(I{bf}:I{bl})/{PALG},0)",              nf="#,##0.000")
    _tot(ws, R_BT, 16, f"=IFERROR(SUM(H{bf}:H{bl})/SUM(F{bf}:F{bl}),0)",   nf=NF_PCT1, al="center")
    _tot(ws, R_BT, 17, ""); _tot(ws, R_BT, 18, "")

    return wb


# ─────────────────────────────────────────────────────────────
# EXPORT ENDPOINT
# ─────────────────────────────────────────────────────────────
@app.route("/export", methods=["POST"])
def export():
    try:
        data = request.get_json(force=True) or {}
        raw  = data.get("anchorUtil") or data.get("dollarWt")
        aup  = 95.0 if raw is None else float(raw)
        if aup <= 1.0: aup *= 100.0

        wb = build_excel(
            analysis_name    = data.get("analysisName", "Analysis"),
            unit_weight_g    = float(data.get("unitWeightG", data.get("sachetGrams", 0)) or 0),
            product_name     = data.get("productName", ""),
            product_id       = data.get("productId", data.get("rootSKU", "")),
            product_category = data.get("productCategory", ""),
            recipe_status    = data.get("recipeStatus", ""),
            approval_version = data.get("approvalVersion", ""),
            anchor_util_pct  = aup,
            what_if_units    = float(data.get("whatIfUnits", 0) or 0),
            pallet_qty       = float(data.get("palletQty", 0) or 0),
            pallet_unit      = data.get("palletUnit", "lb"),
            ingredients      = data.get("ings", []),
        )
        buf = io.BytesIO()
        wb.save(buf); buf.seek(0)
        safe = re.sub(r'[^\w\s\-]', '_', data.get("analysisName") or "Analysis")
        return send_file(buf, as_attachment=True,
                         download_name=f"{safe}.xlsx",
                         mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    except Exception as e:
        logger.error("Export error: %s", traceback.format_exc())
        return jsonify({"error": str(e), "detail": traceback.format_exc()}), 500


# ─────────────────────────────────────────────────────────────
# AUTH — Catalyst Native Auth (X-Zc-* headers injected by platform)
# ─────────────────────────────────────────────────────────────

# Catalyst injects these IDs for unauthenticated requests (dev and production respectively).
# Real signed-in users always have a different user ID injected by the platform.
_ANON_USER_IDS = {"33856000000012008", "64989000000014006"}

# Cache name/email lookups (display only — not used for auth decision)
_user_cache: dict = {}
_USER_CACHE_TTL = 600  # 10 minutes

def _lookup_catalyst_user(user_id):
    """Returns (name, email, role_name) for the given user, via cache or a
    per-request SDK lookup. role_name is None when Catalyst has no role
    assigned to this user (i.e. they were never invited to this app) or the
    lookup failed — _require_app_role() below treats that as not authorized."""
    now = time.time()
    cached = _user_cache.get(user_id)
    if cached and now < cached["expires"]:
        return cached["name"], cached["email"], cached.get("role_name")

    name  = request.headers.get("X-Zc-User-Name",  "")
    email = request.headers.get("X-Zc-User-Email", "")
    role_name = None
    try:
        # Per-request SDK init (uses this request's own Catalyst credential
        # headers) to look up the current user directly — avoids needing
        # extra OAuth scope on the app-level refresh token for this. Always
        # called now (not just when headers are missing): role_details isn't
        # one of the headers Catalyst injects, so this call is the only way
        # to find out whether the user actually has app access.
        catalyst_app = _csdk.initialize(req=request)
        details = catalyst_app.user_management().get_current_user()
        first = details.get("first_name", "") or ""
        last  = details.get("last_name",  "") or ""
        name  = name or " ".join([first, last]).strip() or details.get("display_name", "") or ""
        email = email or details.get("email_id", "") or details.get("email", "") or ""
        role_name = (details.get("role_details") or {}).get("role_name")
    except Exception:
        logger.error("catalyst user lookup failed:\n%s", traceback.format_exc())

    _user_cache[user_id] = {"email": email, "name": name, "role_name": role_name, "expires": now + _USER_CACHE_TTL}
    return name, email, role_name

def _catalyst_user_name():
    uid = request.headers.get("X-Zc-User-Id", "")
    if not uid:
        return ""
    name, _, _ = _lookup_catalyst_user(uid)
    return name or uid

# Paths that must stay reachable without a recognized app role: the frontend
# needs /api/auth/me to always respond (even "not logged in") so it can
# decide whether to redirect to Catalyst's login screen, rather than that
# check itself getting rejected.
_PUBLIC_API_PATHS = {"/api/auth/me"}

@app.before_request
def _require_app_role():
    path = request.path
    # Only guard API calls and the Excel export — static/SPA files carry no
    # data, and the frontend already redirects unauthenticated page loads to
    # Catalyst's login screen on its own once it calls /api/auth/me.
    if not (path.startswith("/api/") or path == "/export"):
        return
    if path in _PUBLIC_API_PATHS:
        return

    user_id = request.headers.get("X-Zc-User-Id", "")
    if not user_id or user_id in _ANON_USER_IDS:
        logger.error("ACCESS DENIED (not authenticated): path=%s user_id=%r", path, user_id)
        return jsonify({"error": "Not authenticated"}), 401

    _, email, role_name = _lookup_catalyst_user(user_id)
    if not role_name:
        logger.error("ACCESS DENIED (no app role): path=%s user_id=%s email=%r", path, user_id, email)
        return jsonify({"error": "Not authorized for this application"}), 403

@app.route("/api/auth/me")
def auth_me():
    user_id = request.headers.get("X-Zc-User-Id", "")
    # No ID or anonymous dev ID → not authenticated
    if not user_id or user_id in _ANON_USER_IDS:
        return jsonify({"user": None})
    name, email, _ = _lookup_catalyst_user(user_id)
    return jsonify({"user": {"id": user_id, "name": name, "email": email}})

@app.route("/api/debug/headers")
def debug_headers():
    return jsonify(dict(request.headers))

@app.route("/api/debug/user")
def debug_user():
    user_token = request.headers.get("X-Zc-User-Cred-Token", "")
    try:
        resp = requests.get(
            f"{_ACCOUNTS_URL}/oauth/v2/user",
            headers={"Authorization": f"Zoho-oauthtoken {user_token}"}
        )
        return jsonify({"token_present": bool(user_token), "status": resp.status_code, "text": resp.text[:1000]})
    except Exception as e:
        return jsonify({"error": str(e)})

# ─────────────────────────────────────────────────────────────
# SPA CATCH-ALL
# ─────────────────────────────────────────────────────────────
@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path):
    if not app.static_folder or not os.path.isdir(app.static_folder):
        abort(404)
    if path.startswith("api/") or path == "export" or path.startswith("__catalyst/"):
        abort(404)
    dist = os.path.join(app.static_folder, path)
    if os.path.isfile(dist):
        return send_file(dist)
    index = os.path.join(app.static_folder, "index.html")
    if os.path.isfile(index):
        return send_file(index)
    abort(404)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5050))
    app.run(host="0.0.0.0", port=port, debug=True)