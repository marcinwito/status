from __future__ import annotations

import asyncio
import json
import os
import platform
import shutil
import socket
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

import psutil
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "frontend" / "dist"
PORT = int(os.getenv("PORT", "5151"))

APPS = [
    {"id": "dom", "name": "Analityka nieruchomości", "description": "Portale i okazje mieszkaniowe", "url": "http://raspberrypi.local:8080/", "port": 8080, "services": ["dom.service", "backend.service"]},
    {"id": "focus", "name": "Focus", "description": "Śledzenie wagi i postępów", "url": "http://raspberrypi.local:7777/", "port": 7777, "services": ["focus.service", "backend-focus.service"]},
    {"id": "money", "name": "Płatności cykliczne", "description": "Subskrypcje i rachunki", "url": "http://raspberrypi.local:3000/", "port": 3000, "services": ["money_app.service"]},
    {"id": "car", "name": "Analityka Otomoto", "description": "Rynek samochodów używanych", "url": "http://raspberrypi.local:9090/", "port": 9090, "services": ["car.service", "car-backend.service"]},
    {"id": "garmin", "name": "Garmin Health", "description": "Zdrowie, sen i aktywność", "url": "http://raspberrypi.local:8000/", "port": 8000, "services": ["garmin-backend.service"]},
]

SERVICE_GROUPS = {
    "Applications & jobs": ["dom.service", "backend.service", "backend.timer", "focus.service", "backend-focus.service", "car.service", "car-backend.service", "car-backend.timer", "money_app.service", "garmin-backend.service", "garmin-fetch.service", "garmin-fetch.timer"],
    "GitHub Actions runners": ["actions.runner.marcinwito-car.car-raspberryPI.service", "actions.runner.marcinwito-focus.focus-raspberryPI.service", "actions.runner.marcinwito-money.money-raspberryPI.service", "actions.runner.marcinwito-dom.dom-raspberryPI.service", "actions.runner.marcinwito-GarminUI.garminUI-raspberryPI.service"],
}

app = FastAPI(title="Raspberry Pi Hub", docs_url="/api/docs")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def read_temperature() -> float | None:
    try:
        temperatures = psutil.sensors_temperatures()
        for entries in temperatures.values():
            for entry in entries:
                if entry.current is not None:
                    return round(entry.current, 1)
    except (AttributeError, OSError):
        pass
    return None


def system_metrics() -> dict:
    memory = psutil.virtual_memory()
    disk = shutil.disk_usage("/")
    return {
        "cpuPercent": round(psutil.cpu_percent(interval=0.08), 1),
        "memoryPercent": round(memory.percent, 1),
        "memoryUsedBytes": memory.used,
        "memoryTotalBytes": memory.total,
        "loadAverage": [round(value, 2) for value in (os.getloadavg() if hasattr(os, "getloadavg") else (0, 0, 0))],
        "uptimeSeconds": max(0, int(time.time() - psutil.boot_time())),
        "temperature": read_temperature(),
        "diskPercent": round((disk.used / disk.total) * 100, 1),
        "diskFreeBytes": disk.free,
        "diskTotalBytes": disk.total,
        "hostname": socket.gethostname(),
        "platform": platform.platform(),
    }


def systemd_status(service_name: str) -> dict:
    properties = "ActiveState,SubState,Result,MainPID,ExecMainStartTimestamp,ExecMainExitTimestamp,NextElapseUSecRealtime,LastTriggerUSec"
    try:
        result = subprocess.run(["systemctl", "show", service_name, f"--property={properties}", "--no-pager"], capture_output=True, text=True, timeout=2, check=False)
        if result.returncode != 0:
            return {"name": service_name, "activeState": "unavailable", "subState": "unknown", "error": result.stderr.strip() or "Service not found"}
        values = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
        return {"name": service_name, "activeState": values.get("ActiveState", "unknown"), "subState": values.get("SubState", "unknown"), "result": values.get("Result", "unknown"), "mainPid": int(values.get("MainPID", "0") or 0), "startedAt": values.get("ExecMainStartTimestamp", ""), "nextRun": values.get("NextElapseUSecRealtime", ""), "lastTrigger": values.get("LastTriggerUSec", "")}
    except (FileNotFoundError, subprocess.TimeoutExpired) as error:
        return {"name": service_name, "activeState": "unavailable", "subState": "unknown", "error": str(error)}


def check_url(url: str) -> dict:
    try:
        request = Request(url, method="GET", headers={"User-Agent": "raspberry-pi-hub/1.0"})
        started = time.perf_counter()
        with urlopen(request, timeout=2) as response:
            return {"reachable": True, "statusCode": response.status, "latencyMs": round((time.perf_counter() - started) * 1000)}
    except (URLError, TimeoutError, OSError) as error:
        return {"reachable": False, "statusCode": None, "latencyMs": None, "error": str(error.reason if isinstance(error, URLError) else error)}


def app_status(item: dict) -> dict:
    return {**item, "http": check_url(item["url"])}


def all_services() -> list[dict]:
    return [systemd_status(name) for names in SERVICE_GROUPS.values() for name in names]


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "checkedAt": utc_now()}


@app.get("/api/overview")
def overview() -> dict:
    services = all_services()
    apps = [app_status(item) for item in APPS]
    return {"system": system_metrics(), "apps": apps, "services": services, "checkedAt": utc_now()}


@app.get("/api/apps")
def apps() -> list[dict]:
    return [app_status(item) for item in APPS]


@app.get("/api/services")
def services() -> list[dict]:
    return all_services()


@app.get("/api/metrics/current")
def current_metrics() -> dict:
    return {"system": system_metrics(), "checkedAt": utc_now()}


if DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=DIST_DIR, html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=PORT, reload=False)
