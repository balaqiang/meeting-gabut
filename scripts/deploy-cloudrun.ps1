param(
  [string]$ProjectId = "",
  [string]$ServiceName = "meeting-gabut-colyseus",
  [string]$Region = "asia-southeast1"
)

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
  Write-Error "gcloud CLI belum terpasang. Install dari https://cloud.google.com/sdk/docs/install atau deploy langsung lewat Google Cloud Console (lihat SETUP.md)."
  exit 1
}

if ($ProjectId) {
  gcloud config set project $ProjectId
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "Mengaktifkan API Cloud Run & Cloud Build..." -ForegroundColor Cyan
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Deploy Colyseus ke Google Cloud Run ($Region, Always Free friendly, max 1 instance)..." -ForegroundColor Cyan
gcloud run deploy $ServiceName `
  --source . `
  --region $Region `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 1 `
  --concurrency 100 `
  --timeout 3600 `
  --cpu 1 `
  --memory 512Mi `
  --session-affinity `
  --set-env-vars "OFFLINE_GRACE_MS=10000,CLOUD_REGION=$Region"

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$url = gcloud run services describe $ServiceName --region $Region --format "value(status.url)"
$wss = $url -replace "^https://", "wss://"

Write-Host ""
Write-Host "Deploy selesai!" -ForegroundColor Green
Write-Host "Health check : $url/health"
Write-Host "NEXT_PUBLIC_COLYSEUS_URL = $wss" -ForegroundColor Yellow
