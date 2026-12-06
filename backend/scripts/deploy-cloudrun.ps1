# Deploys the Milk Chain backend to Cloud Run (GCP project milkyway-515410, region asia-south1).
#
#   powershell -File backend/scripts/deploy-cloudrun.ps1 [-CorsOrigins "..."] [-PublicAppUrl "..."] [-SiweDomain "..."]
#
# Safety:
#   - Builds from a staging folder holding ONLY the files the server needs. backend/.env and any key
#     file are never copied, so they can never be uploaded.
#   - Runs as a dedicated service account with just Vertex AI user + access to its own secrets.
#   - Secrets are generated into Secret Manager once and never printed.
#   - Exactly one instance (state is in memory, so a second instance would split it).
param(
  [string]$Project = 'milkyway-515410',
  [string]$Region = 'asia-south1',
  [string]$Service = 'milkchain-api',
  # The deployed frontend (both Cloud Run URL forms) plus local development.
  [string]$CorsOrigins = 'https://milkchain-frontend-742778314054.asia-south1.run.app,https://milkchain-frontend-jfr54bovza-el.a.run.app,http://localhost:5173,https://localhost:5173',
  [string]$PublicAppUrl = 'https://milkchain-frontend-742778314054.asia-south1.run.app',
  [string]$SiweDomain = 'milkchain-frontend-742778314054.asia-south1.run.app',
  [string]$GeminiModel = 'gemini-3.5-flash'
)
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$sa = "$Service@$Project.iam.gserviceaccount.com"

# 1. Service account (idempotent)
if (-not (gcloud iam service-accounts list --project $Project --filter="email:$sa" --format="value(email)")) {
  gcloud iam service-accounts create $Service --project $Project --display-name "Milk Chain API (Cloud Run)" | Out-Null
}
gcloud projects add-iam-policy-binding $Project --member "serviceAccount:$sa" --role roles/aiplatform.user --condition=None --quiet | Out-Null
# Source deploys build with the project's default compute account; new projects no longer give it
# read access to the source bucket, so grant the documented builder role.
$projectNumber = gcloud projects describe $Project --format "value(projectNumber)"
gcloud projects add-iam-policy-binding $Project --member "serviceAccount:$projectNumber-compute@developer.gserviceaccount.com" --role roles/run.builder --condition=None --quiet | Out-Null

# 2. Secrets (created once with random values; existing secrets are kept)
$secrets = @{ 'mc-qr-token-secret' = 'QR_TOKEN_SECRET'; 'mc-admin-api-key' = 'ADMIN_API_KEY'; 'mc-officer-api-key' = 'OFFICER_API_KEY'; 'mc-processor-api-key' = 'PROCESSOR_API_KEY' }
foreach ($name in $secrets.Keys) {
  gcloud secrets describe $name --project $Project --format="value(name)" 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    $bytes = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $value = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    $tmp = New-TemporaryFile
    try { [IO.File]::WriteAllText($tmp, $value); gcloud secrets create $name --project $Project --replication-policy automatic --data-file $tmp | Out-Null }
    finally { Remove-Item $tmp -Force }
  }
  gcloud secrets add-iam-policy-binding $name --project $Project --member "serviceAccount:$sa" --role roles/secretmanager.secretAccessor --quiet | Out-Null
}

# 3. Staging folder with an explicit allowlist of files
$stage = Join-Path ([IO.Path]::GetTempPath()) "milkchain-deploy-$([guid]::NewGuid().ToString('N').Substring(0,8))"
New-Item -ItemType Directory -Path "$stage\backend", "$stage\docs" | Out-Null
Copy-Item "$repo\backend\Dockerfile" "$stage\Dockerfile"
foreach ($f in 'package.json', 'package-lock.json', 'tsconfig.json') { Copy-Item "$repo\backend\$f" "$stage\backend\$f" }
Copy-Item -Recurse "$repo\backend\src" "$stage\backend\src"
Get-ChildItem -Recurse "$stage\backend\src" -Filter *.test.ts | Remove-Item
Copy-Item "$repo\docs\deployments.json" "$stage\docs\deployments.json"
if (Get-ChildItem -Recurse -Force $stage | Where-Object { $_.Name -match '^\.env' -or $_.Name -match '\.local$' }) { throw 'Refusing to deploy: an env or local file is in the staging folder.' }

# 4. Build and deploy
$secretArgs = ($secrets.GetEnumerator() | ForEach-Object { "$($_.Value)=$($_.Key):latest" }) -join ','
# One --set-env-vars with "@" as the separator, because CORS_ORIGINS itself contains commas.
$envArgs = "^@^NODE_ENV=production@GEMINI_ENABLED=true@GOOGLE_CLOUD_PROJECT=$Project@GOOGLE_CLOUD_LOCATION=global@GEMINI_MODEL=$GeminiModel@PUBLIC_APP_URL=$PublicAppUrl@SIWE_DOMAIN=$SiweDomain@CORS_ORIGINS=$CorsOrigins"
try {
  gcloud run deploy $Service --project $Project --region $Region --source $stage `
    --service-account $sa --allow-unauthenticated `
    --min-instances 1 --max-instances 1 --no-cpu-throttling --memory 1Gi --cpu 1 --timeout 60 `
    --set-env-vars $envArgs --set-secrets $secretArgs --quiet
} finally { Remove-Item -Recurse -Force $stage }

gcloud run services describe $Service --project $Project --region $Region --format "value(status.url)"
