import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowUpRight, Check, CircleAlert, Cpu, ExternalLink, HardDrive, HeartPulse, MemoryStick, RefreshCw, Server, Timer, WifiOff, X } from 'lucide-react'

type SystemMetrics = { cpuPercent: number; memoryPercent: number; memoryUsedBytes: number; memoryTotalBytes: number; loadAverage: number[]; uptimeSeconds: number; temperature: number | null; diskPercent: number; diskFreeBytes: number; diskTotalBytes: number; hostname: string; platform: string }
type HttpStatus = { reachable: boolean; statusCode: number | null; latencyMs: number | null; error?: string }
type AppInfo = { id: string; name: string; description: string; url: string; port: number; services: string[]; http: HttpStatus }
type ServiceInfo = { name: string; activeState: string; subState: string; result?: string; mainPid?: number; startedAt?: string; nextRun?: string; lastTrigger?: string; error?: string }
type Overview = { system: SystemMetrics; apps: AppInfo[]; services: ServiceInfo[]; checkedAt: string }

const serviceGroups = { 'Applications & jobs': ['dom.service', 'backend.service', 'backend.timer', 'focus.service', 'backend-focus.service', 'car.service', 'car-backend.service', 'car-backend.timer', 'money_app.service', 'garmin-backend.service', 'garmin-fetch.service', 'garmin-fetch.timer'], 'GitHub Actions runners': ['actions.runner.marcinwito-car.car-raspberryPI.service', 'actions.runner.marcinwito-focus.focus-raspberryPI.service', 'actions.runner.marcinwito-money.money-raspberryPI.service', 'actions.runner.marcinwito-dom.dom-raspberryPI.service', 'actions.runner.marcinwito-GarminUI.garminUI-raspberryPI.service'] }
const appIcons = { dom: HardDrive, focus: Activity, money: Timer, car: Server, garmin: HeartPulse }

function formatBytes(bytes: number) { if (!bytes) return '0 B'; const units = ['B', 'KB', 'MB', 'GB', 'TB']; const index = Math.floor(Math.log(bytes) / Math.log(1024)); return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}` }
function formatUptime(seconds: number) { const days = Math.floor(seconds / 86400); const hours = Math.floor((seconds % 86400) / 3600); const minutes = Math.floor((seconds % 3600) / 60); return days ? `${days}d ${hours}h` : `${hours}h ${minutes}m` }
function serviceIsUp(service: ServiceInfo) { return service.activeState === 'active' }
function loadTone(value: number) { return value > 85 ? 'critical' : value > 65 ? 'warning' : 'healthy' }

function App() {
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const [serviceFilter, setServiceFilter] = useState('')

  async function refresh() {
    try { const response = await fetch('/api/overview'); if (!response.ok) throw new Error(`HTTP ${response.status}`); setData(await response.json()); setError(''); setLastRefresh(new Date()) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Nie można pobrać danych') } finally { setLoading(false) }
  }
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 20000); return () => window.clearInterval(timer) }, [])

  const servicesByName = useMemo(() => new Map((data?.services ?? []).map(service => [service.name, service])), [data])
  const visibleGroups = Object.entries(serviceGroups).map(([group, names]) => [group, names.filter(name => name.toLowerCase().includes(serviceFilter.toLowerCase()))] as const).filter(([, names]) => names.length)
  const failedServices = data?.services.filter(service => !serviceIsUp(service)).length ?? 0
  const availableApps = data?.apps.filter(item => item.http.reachable).length ?? 0
  const system = data?.system

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><Activity size={20} /></div><div><p className="eyebrow">PRIVATE INFRASTRUCTURE</p><h1>Raspberry Pi Hub</h1></div></div>
      <div className="topbar-meta"><span className="live-dot" /> <span>{system?.hostname ?? 'raspberrypi.local'}</span><button className="icon-button" title="Odśwież teraz" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /></button></div>
    </header>

    <section className="hero-row"><div><p className="eyebrow cyan">OVERVIEW / LOCAL NODE</p><h2>Dobry wieczór, system działa.</h2><p className="subtitle">Jedno miejsce do wszystkich Twoich aplikacji i usług Raspberry Pi.</p></div><div className={`health-badge ${failedServices ? 'warning' : 'healthy'}`}><span className="status-pulse" />{failedServices ? `${failedServices} problemów` : 'System nominalny'}<small>sprawdzono {lastRefresh.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</small></div></section>
    {error && <div className="error-banner"><WifiOff size={17} /> Nie udało się odświeżyć danych: {error}<button className="text-button" onClick={refresh}>Spróbuj ponownie</button></div>}

    <section className="metrics-grid">
      <MetricCard icon={<Cpu />} label="CPU USAGE" value={system ? `${system.cpuPercent}%` : '--'} tone={system ? loadTone(system.cpuPercent) : ''} detail={system ? `${system.loadAverage[0]} load average` : 'Ładowanie...'} />
      <MetricCard icon={<MemoryStick />} label="MEMORY" value={system ? `${system.memoryPercent}%` : '--'} tone={system ? loadTone(system.memoryPercent) : ''} detail={system ? `${formatBytes(system.memoryUsedBytes)} / ${formatBytes(system.memoryTotalBytes)}` : 'Ładowanie...'} />
      <MetricCard icon={<HeartPulse />} label="CPU TEMPERATURE" value={system?.temperature == null ? '--' : `${system.temperature}°C`} tone={system ? loadTone(system.temperature ?? 0) : ''} detail="sensor reading" />
      <MetricCard icon={<Activity />} label="UPTIME" value={system ? formatUptime(system.uptimeSeconds) : '--'} tone="healthy" detail={system?.platform ?? 'Ładowanie...'} />
    </section>

    <section className="section-heading"><div><p className="eyebrow cyan">YOUR WORKSPACE</p><h3>Aplikacje</h3></div><span className="section-count">{availableApps}/{data?.apps.length ?? 5} online</span></section>
    <section className="apps-grid">{data?.apps.map(item => <AppCard key={item.id} item={item} services={servicesByName} />) ?? <div className="loading-panel">Ładowanie aplikacji...</div>}</section>

    <section className="lower-grid">
      <div className="panel services-panel"><div className="panel-header"><div><p className="eyebrow cyan">PROCESS CONTROL</p><h3>Usługi systemd</h3></div><div className="service-summary"><span className="healthy-dot" />{data ? data.services.filter(serviceIsUp).length : '--'} active</div></div><label className="search-field"><Activity size={16} /><input value={serviceFilter} onChange={event => setServiceFilter(event.target.value)} placeholder="Filtruj usługi..." /></label>{visibleGroups.map(([group, names]) => <div className="service-group" key={group}><p className="group-label">{group}</p>{names.map(name => <ServiceRow key={name} service={servicesByName.get(name)} />)}</div>)}</div>
      <aside className="side-stack"><div className="panel resource-panel"><div className="panel-header"><div><p className="eyebrow cyan">STORAGE</p><h3>Disk health</h3></div><HardDrive size={19} className="muted-icon" /></div><div className="disk-value">{system ? `${system.diskPercent}%` : '--'}<span> used</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${system?.diskPercent ?? 0}%` }} /></div><div className="resource-foot"><span>Available</span><strong>{system ? formatBytes(system.diskFreeBytes) : '--'}</strong></div></div><div className="panel quick-panel"><div className="panel-header"><div><p className="eyebrow cyan">RUNNER NETWORK</p><h3>Deploy pipeline</h3></div><ArrowUpRight size={19} className="muted-icon" /></div><p className="quick-copy">GitHub Actions runners są monitorowane razem z usługami systemowymi.</p><div className="runner-count"><span>{data?.services.filter(service => service.name.startsWith('actions.runner') && serviceIsUp(service)).length ?? '--'}</span> / 5 online</div></div></aside>
    </section>
    <footer>Raspberry Pi Hub <span>·</span> auto-refresh 20s <span>·</span> {data?.checkedAt ? new Date(data.checkedAt).toLocaleString('pl-PL') : 'offline'}</footer>
  </main>
}

function MetricCard({ icon, label, value, detail, tone }: { icon: React.ReactNode; label: string; value: string; detail: string; tone: string }) { return <div className="metric-card"><div className="metric-top"><span className="metric-icon">{icon}</span><span className="eyebrow">{label}</span></div><strong className={`metric-value ${tone}`}>{value}</strong><span className="metric-detail">{detail}</span></div> }
function AppCard({ item, services }: { item: AppInfo; services: Map<string, ServiceInfo> }) { const Icon = appIcons[item.id as keyof typeof appIcons] ?? Server; const serviceUp = item.services.every(name => services.get(name)?.activeState === 'active'); const online = item.http.reachable && serviceUp; return <a className="app-card" href={item.url} target="_blank" rel="noreferrer"><div className="app-card-top"><span className="app-icon"><Icon size={20} /></span><span className={`state-pill ${online ? 'online' : 'offline'}`}><span />{online ? 'ONLINE' : 'CHECK'}</span></div><h4>{item.name}<ExternalLink size={15} /></h4><p>{item.description}</p><div className="app-card-foot"><span>:{item.port}</span><span>{item.http.latencyMs ? `${item.http.latencyMs}ms` : 'no response'}</span></div></a> }
function ServiceRow({ service }: { service?: ServiceInfo }) { const up = service ? serviceIsUp(service) : false; const timer = service?.name.endsWith('.timer'); return <div className="service-row"><span className={`service-status ${up ? 'healthy' : 'critical'}`}>{up ? <Check size={13} /> : <X size={13} />}</span><span className="service-name">{service?.name ?? 'Nie odczytano'}</span>{timer && <Timer size={14} className="muted-icon" />}<span className={`service-state ${up ? 'healthy-text' : 'critical-text'}`}>{service?.subState ?? 'unknown'}</span>{!up && <CircleAlert size={15} className="critical-text" />}</div> }

export default App
