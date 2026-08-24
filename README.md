# Raspberry Pi Hub

Centralny dashboard do aplikacji i usług działających na Raspberry Pi.

## Lokalny development

### Backend

```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
PORT=8787 uvicorn app:app --reload --port 8787
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend działa pod `http://localhost:5173`, a API jest przekazywane do backendu na porcie `8787`.

## Deployment na Raspberry Pi

Zbuduj frontend lokalnie poleceniem `npm run build`, skopiuj `frontend/dist`, backend i środowisko Python do `/opt/status`, a następnie:

```bash
sudo cp status.service /etc/systemd/system/status.service
sudo systemctl daemon-reload
sudo systemctl enable --now status.service
```

Dashboard będzie dostępny pod `http://raspberrypi.local:5151/`.

## GitHub Actions deployment

Workflow `.github/workflows/deploy.yml` uruchamia się po pushu do `main` lub
`master`, a także ręcznie z zakładki Actions.

Pipeline nie buduje frontendu na GitHub Runnerze ani na Raspberry Pi. Gotowy
`frontend/dist` musi być zbudowany lokalnie i zacommitowany razem ze zmianami:

```bash
cd frontend
npm install
npm run build
git add dist package.json package-lock.json
```

Pipeline:

1. Klonuje dokładny commit na self-hosted runnerze Raspberry Pi.
2. Weryfikuje obecność zacommitowanego `frontend/dist/index.html`.
3. Tworzy backup `/opt/status` w `/opt/status-backups`.
4. Synchronizuje gotowy frontend i backend do `/opt/status`.
5. Instaluje zależności Pythona w `/opt/status/.venv` i aktualizuje usługę systemd.
6. Restartuje `status.service` i sprawdza `/api/health`.

Runner Raspberry Pi musi mieć etykiety `self-hosted` i `raspberry-pi`, a konto
runnera bezhasłowe uprawnienia `sudo` do `rsync`, `tar`, `install`, `mkdir`,
`chown`, `python3 -m venv` i `systemctl`. Wymagane są także `git`, `curl` oraz
`python3-venv`.

Przed pierwszym deploymentem przygotuj środowisko:

```bash
sudo mkdir -p /opt/status /opt/status-backups
sudo apt install python3-venv rsync curl git
```

Workflow nie buduje frontendu na Raspberry Pi i nie wymaga Node.js na Pi.
