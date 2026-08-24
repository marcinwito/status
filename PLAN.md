# Raspberry Pi Hub

Plan aplikacji centralnego huba dla usług i aplikacji uruchomionych na Raspberry Pi.

## Cel

Jedna aplikacja dostępna pod adresem `http://raspberrypi.local:5151/`, która:

- pozwala przejść do wszystkich aplikacji,
- pokazuje dostępność aplikacji po HTTP,
- pokazuje status usług systemd,
- monitoruje CPU, pamięć RAM i podstawowy stan systemu Raspberry Pi,
- wyróżnia problemy wymagające uwagi.

## Architektura

Nowy projekt będzie znajdował się w katalogu `status/`.

- Backend: Python + FastAPI
- Frontend: React + Vite + TypeScript
- Metryki systemowe: `psutil`
- Status usług: `systemctl show`
- Odświeżanie danych: polling co 15-30 sekund
- Port produkcyjny: `5151`
- Port lokalnego developmentu: `8787`
- Deployment: osobna usługa `status.service`
- Dostęp: sieć lokalna Raspberry Pi

Backend będzie jedynym komponentem odczytującym system operacyjny. Frontend otrzyma przygotowane dane JSON i nie będzie wykonywał poleceń systemowych.

## Monitorowane aplikacje

| Aplikacja | URL | Usługi systemd |
|---|---|---|
| Analityka nieruchomości | `http://raspberrypi.local:8080/` | `dom.service`, `backend.service` |
| Focus, śledzenie wagi | `http://raspberrypi.local:7777/` | `focus.service`, `backend-focus.service` |
| Płatności cykliczne | `http://raspberrypi.local:3000/` | `money_app.service` |
| Analityka Otomoto | `http://raspberrypi.local:9090/` | `car.service`, `car-backend.service` |
| Garmin Health | `http://raspberrypi.local:8000/` | `garmin-backend.service` |

Dla każdej aplikacji należy pokazywać osobno:

- status HTTP,
- status powiązanych usług systemd,
- czas ostatniego sprawdzenia,
- przycisk przejścia do aplikacji.

Usługa może być aktywna, ale aplikacja może nie odpowiadać na porcie, dlatego te statusy nie powinny być łączone w jeden sygnał.

## Monitorowane usługi systemd

### Aplikacje i zadania

- `dom.service`
- `backend.service`
- `backend.timer`
- `focus.service`
- `backend-focus.service`
- `car.service`
- `car-backend.service`
- `car-backend.timer`
- `money_app.service`
- `garmin-backend.service`
- `garmin-fetch.service`
- `garmin-fetch.timer`

### GitHub Actions Runners

- `actions.runner.marcinwito-car.car-raspberryPI.service`
- `actions.runner.marcinwito-focus.focus-raspberryPI.service`
- `actions.runner.marcinwito-money.money-raspberryPI.service`
- `actions.runner.marcinwito-dom.dom-raspberryPI.service`
- `actions.runner.marcinwito-GarminUI.garminUI-raspberryPI.service`

Dla każdej usługi backend powinien odczytywać:

- `activeState` i `subState`,
- PID,
- czas uruchomienia,
- wynik ostatniego uruchomienia,
- dla timerów: poprzednie i następne uruchomienie.

Pierwsza wersja będzie tylko monitorować usługi. Restartowanie usług można dodać później jako osobną, zabezpieczoną funkcję.

## Metryki Raspberry Pi

Górna część dashboardu powinna prezentować KPI:

- użycie CPU w procentach,
- użycie pamięci RAM w procentach,
- użyta i całkowita pamięć,
- load average,
- uptime,
- temperatura CPU,
- wolne miejsce na dysku systemowym.

W kolejnej wersji można przechowywać dane w SQLite i dodać historię z ostatnich 15-60 minut dla CPU i RAM. W MVP historia może być przechowywana wyłącznie w pamięci procesu.

Progi wizualne:

- zielony: stan prawidłowy,
- pomarańczowy: podwyższone użycie,
- czerwony: stan wymagający uwagi.

## API

Proponowane endpointy:

```text
GET /api/health
GET /api/overview
GET /api/services
GET /api/apps
GET /api/metrics/current
GET /api/metrics/history
```

`/api/overview` powinien zwracać dane potrzebne do pierwszego renderowania dashboardu:

```json
{
  "system": {
    "cpuPercent": 23.4,
    "memoryPercent": 61.2,
    "temperature": 48.1,
    "uptimeSeconds": 86400
  },
  "apps": [],
  "services": [],
  "checkedAt": "2026-08-24T12:00:00Z"
}
```

Konfiguracja aplikacji, portów i usług powinna znajdować się w jednym pliku konfiguracyjnym.

## Design UI

Interfejs będzie utrzymany w stylu Dark Dashboard zgodnie z `skills/UI-Design-System-Guidelines-ENG.MD`.

- tło: `#090A0F` lub `#0D0D0D`,
- powierzchnie: `#14161D`,
- obramowania: `#222730`,
- główny tekst: biały,
- tekst pomocniczy: `#8A9099`,
- poprawny status: neonowa zieleń `#00FF87`,
- interakcje i wyróżnienia: electric cyan,
- ostrzeżenia: `#FF8800`,
- błędy: `#FF5555`,
- zaokrąglenia: `rounded-xl`,
- ikony: Lucide,
- wykresy: ciemne tło, delikatna siatka i neonowa linia.

### Układ ekranu

1. Header z nazwą huba, hostname'em i czasem ostatniej aktualizacji.
2. Pasek ogólnego stanu systemu.
3. KPI: CPU, Memory, Temperature i Uptime.
4. Sekcja aplikacji z kafelkami nawigacyjnymi.
5. Sekcja usług systemd z filtrowaniem.
6. Sekcja GitHub Actions Runners.
7. Wykresy CPU i Memory.

Na telefonie aplikacje powinny układać się w jednej kolumnie, a lista usług powinna pozostać zwarta i czytelna.

## Bezpieczeństwo

- dostęp wyłącznie z sieci lokalnej,
- lista monitorowanych usług zdefiniowana jako allowlist,
- brak parametrów `systemctl` pochodzących bezpośrednio od użytkownika,
- osobny użytkownik systemowy dla huba,
- minimalne uprawnienia usługi,
- odczyt statusów bez udostępniania powłoki,
- timeouty dla kontroli HTTP,
- awaria jednej aplikacji nie może przerwać całego endpointu `/api/overview`.

## Kolejność implementacji

### Etap 1: fundament

- utworzenie projektu w `status/`,
- backend FastAPI,
- endpoint `/api/health`,
- konfiguracja aplikacji i usług,
- podstawowa usługa systemd.

### Etap 2: monitoring systemu

- CPU, RAM, uptime, temperatura i dysk,
- statusy usług i timerów,
- obsługa błędów i timeoutów.

### Etap 3: frontend

- dashboard w dark theme,
- KPI,
- kafelki aplikacji,
- lista usług,
- statusy kolorystyczne,
- responsywność.

### Etap 4: dostępność aplikacji

- test HTTP wszystkich portów,
- osobny status aplikacji i usługi,
- czas ostatniego poprawnego odczytu.

### Etap 5: historia i wdrożenie

- wykresy CPU/RAM,
- testy backendu i endpointów,
- logowanie błędów,
- deployment przez GitHub Runner,
- automatyczny start po restarcie Raspberry Pi.

## Kryteria ukończenia MVP

- hub działa pod jednym adresem,
- wszystkie aplikacje są dostępne z kafelków,
- widoczne są CPU, RAM, uptime i temperatura,
- statusy wszystkich wymienionych usług są aktualizowane,
- timery pokazują następne uruchomienie,
- runnery GitHub Actions mają osobną sekcję,
- awaria jednej usługi nie wyłącza dashboardu,
- interfejs działa na komputerze i telefonie,
- hub uruchamia się automatycznie po restarcie Raspberry Pi.
