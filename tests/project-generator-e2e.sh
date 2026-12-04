#!/usr/bin/env bash
set -euo pipefail

BASE="${BASE:-https://wens-ai-backend-b142.naqashy1.workers.dev}"
CI_EMAIL="${CI_EMAIL:?CI_EMAIL is required}"
CI_PASSWORD="${CI_PASSWORD:?CI_PASSWORD is required}"
COOKIE=/tmp/wens-project-e2e-cookie.txt
CHAT_JSON=/tmp/wens-project-e2e-chat.json
PREVIEW=/tmp/wens-project-e2e-preview.html
ZIP=/tmp/wens-project-e2e.zip
trap 'curl --silent --show-error --connect-timeout 10 --max-time 20 -b "$COOKIE" -H "Content-Type: application/json" -X POST --data "{}" "$BASE/api/auth/logout" >/dev/null 2>&1 || true' EXIT

echo "Creating isolated project-generator test account"
REGISTER_STATUS=$(curl --silent --show-error --connect-timeout 10 --max-time 30 \
  -o /tmp/wens-project-e2e-register.json -w '%{http_code}' -c "$COOKIE" \
  -H 'Content-Type: application/json' -X POST \
  --data "$(python -c 'import json,os; print(json.dumps({"name":"Wens Project E2E","email":os.environ["CI_EMAIL"],"password":os.environ["CI_PASSWORD"]}))')" \
  "$BASE/api/auth/register")
test "$REGISTER_STATUS" = "200"
python - <<'PY'
import json
data=json.load(open('/tmp/wens-project-e2e-register.json',encoding='utf-8'))
assert data.get('ok') is True, data
print("Registration: OK")
PY

echo "Requesting a real multi-file app through the production chat route"
CHAT_STATUS=$(curl --silent --show-error --connect-timeout 10 --max-time 210 \
  -o "$CHAT_JSON" -w '%{http_code}' -b "$COOKIE" \
  -H 'Content-Type: application/json' -H 'X-Wens-Diagnostics: project-agent-e2e' -X POST \
  --data '{"message":"أنشئ لي تطبيق ويب آلة حاسبة باللغة العربية. أريد أزرار الأرقام والعمليات والجمع والطرح والضرب والقسمة وزر مسح، وتعمل كل الأزرار فعليًا على الهاتف."}' \
  "$BASE/api/chat")
echo "Project generation HTTP status: $CHAT_STATUS"
if [ "$CHAT_STATUS" != "200" ]; then
  head -c 1800 "$CHAT_JSON" || true
  echo
  exit 1
fi

PROJECT_ID=$(python - <<'PY'
import json,sys
data=json.load(open('/tmp/wens-project-e2e-chat.json',encoding='utf-8'))
projects=data.get('generatedProjects') or []
if data.get('ok') is not True or len(projects)!=1:
    print("Agent error:",data.get('error'),file=sys.stderr)
    print("Agent steps:",data.get('steps'),file=sys.stderr)
    print("Agent diagnostic:",data.get('diagnostic'),file=sys.stderr)
    raise SystemExit("The production chat did not return exactly one generated project")
p=projects[0]
assert p.get('kind')=='app',p
assert p.get('fileCount',0)>=3,p
assert p.get('previewPath','').endswith('/preview'),p
assert p.get('downloadPath','').endswith('/download'),p
print(p['id'])
PY
)
echo "Project ID: $PROJECT_ID"

echo "Checking authenticated project preview"
PREVIEW_STATUS=$(curl --silent --show-error --connect-timeout 10 --max-time 30 \
  -o "$PREVIEW" -w '%{http_code}' -b "$COOKIE" "$BASE/api/projects/$PROJECT_ID/preview")
test "$PREVIEW_STATUS" = "200"
grep -Eiq '<html([[:space:]>])' "$PREVIEW"
grep -Eiq '<style([[:space:]>])' "$PREVIEW"
grep -Eiq '<script([[:space:]>])' "$PREVIEW"
echo "Project preview: OK (HTML + inlined CSS + inlined JavaScript)"

echo "Checking authenticated ZIP download and its source files"
DOWNLOAD_STATUS=$(curl --silent --show-error --connect-timeout 10 --max-time 30 \
  -D /tmp/wens-project-e2e-download.headers -o "$ZIP" -w '%{http_code}' -b "$COOKIE" \
  "$BASE/api/projects/$PROJECT_ID/download")
test "$DOWNLOAD_STATUS" = "200"
grep -Eiq 'content-type: application/zip' /tmp/wens-project-e2e-download.headers
python - <<'PY'
import zipfile
path='/tmp/wens-project-e2e.zip'
with zipfile.ZipFile(path) as archive:
    names=set(archive.namelist())
    required={'index.html','styles.css','app.js'}
    assert required.issubset(names), f"Missing source files: {required-names}; found {sorted(names)}"
    for name in required:
        data=archive.read(name)
        assert data, f"{name} is empty"
    html=archive.read('index.html').decode('utf-8')
    assert '<html' in html.lower() and '</html>' in html.lower()
    assert 'styles.css' in html and 'app.js' in html
    print("ZIP archive:",len(names),"files")
    print("Required source files: index.html, styles.css, app.js")
    print("ZIP structure and source contents: OK")
PY

echo "Project generator end-to-end: PASS"
