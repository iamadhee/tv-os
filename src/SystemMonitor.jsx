import React, { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Clock,
  Cpu,
  HardDrive,
  MemoryStick,
  Thermometer,
  Wifi,
} from 'lucide-react';

function fmtBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i >= 3 ? 1 : 0)} ${units[i]}`;
}

function fmtSpeed(bps) {
  if (!bps || bps < 1024) return `${bps || 0} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
}

function fmtUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function Sparkline({ data, color }) {
  const w = 220;
  const h = 44;
  if (!data || data.length < 2) {
    return <div className="spark-empty" />;
  }
  const max = Math.max(100, ...data);
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (Math.max(0, v) / max) * (h - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${h} ${pts.join(' ')} ${w},${h}`;

  return (
    <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} className="spark-svg" preserveAspectRatio="none">
      <polygon points={area} fill={color} opacity="var(--chart-opacity)" />
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth="var(--chart-line)"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SystemMonitor() {
  const [vitals, setVitals] = useState(null);
  const [stale, setStale] = useState(false);
  const [cpuHist, setCpuHist] = useState([]);
  const [ramHist, setRamHist] = useState([]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch('/api/vitals', { cache: 'no-store' });
        if (!res.ok) throw Error('No data');
        const data = await res.json();
        if (!active) return;
        setStale(false);
        setVitals(data);
        setCpuHist((h) => [...h.slice(-29), data.cpuPercent]);
        setRamHist((h) => [...h.slice(-29), data.ram?.percent ?? 0]);
      } catch {
        if (active) setStale(true);
      }
    };
    poll();
    const timer = setInterval(poll, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!vitals) {
    return (
      <div className="monitor-loading">
        <Activity size="var(--icon-display)" />
        <span role="status">{stale ? 'Monitor unavailable. Retrying…' : 'Loading server vitals…'}</span>
      </div>
    );
  }

  const tempColor =
    vitals.cpuTempC === null
      ? 'var(--text-muted)'
      : vitals.cpuTempC >= 80
        ? 'var(--error)'
        : vitals.cpuTempC >= 65
          ? 'var(--warning)'
          : 'var(--success)';

  return (
    <div className="monitor-stage">
      <div className="monitor-header-row">
        <div>
          <h1 className="monitor-title">Server Monitor</h1>
          {stale && <p role="status">Showing the last reading. Reconnecting…</p>}
          <p className="monitor-sub">
            {vitals.hostname} · {vitals.cores} threads · Load {vitals.loadAvg.join(' / ')}
          </p>
        </div>
        <div className="monitor-uptime-pill">
          <Clock size="var(--icon-medium)" />
          <span>Uptime {fmtUptime(vitals.uptimeSec)}</span>
        </div>
      </div>

      <div className="vitals-grid">
        <div className="vital-card">
          <div className="vital-top">
            <span className="vital-label">
              <Cpu size="var(--icon-medium)" /> CPU
            </span>
            <span className="vital-num" style={{ color: 'var(--accent-blue)' }}>
              {vitals.cpuPercent}%
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${vitals.cpuPercent}%`, background: 'var(--accent-blue)' }}
            />
          </div>
          <Sparkline data={cpuHist} color="var(--accent-blue)" />
          <div className="vital-meta">
            Load avg: {vitals.loadAvg[0]} (1m) · {vitals.loadAvg[1]} (5m)
          </div>
        </div>

        <div className="vital-card">
          <div className="vital-top">
            <span className="vital-label">
              <MemoryStick size="var(--icon-medium)" /> Memory
            </span>
            <span className="vital-num" style={{ color: 'var(--accent-purple)' }}>
              {vitals.ram.percent}%
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${vitals.ram.percent}%`, background: 'var(--accent-purple)' }}
            />
          </div>
          <Sparkline data={ramHist} color="var(--accent-purple)" />
          <div className="vital-meta">
            {fmtBytes(vitals.ram.usedBytes)} / {fmtBytes(vitals.ram.totalBytes)} used
          </div>
        </div>

        <div className="vital-card">
          <div className="vital-top">
            <span className="vital-label">
              <Thermometer size="var(--icon-medium)" /> Temperature
            </span>
            <span className="vital-num" style={{ color: tempColor }}>
              {vitals.cpuTempC !== null ? `${vitals.cpuTempC}°C` : '—'}
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${vitals.cpuTempC !== null ? Math.min(100, vitals.cpuTempC) : 0}%`,
                background: tempColor,
              }}
            />
          </div>
          <div className="vital-meta spaced">
            {vitals.cpuTempC >= 80
              ? 'Warm — check rear vents'
              : vitals.cpuTempC >= 65
                ? 'Moderate load'
                : vitals.cpuTempC === null
                  ? 'Temperature unavailable'
                  : 'Normal temperature'}
          </div>
          <div className="vital-divider" />
          <div className="vital-top mini">
            <span className="vital-label">
              <BatteryCharging size="var(--icon-medium)" /> Battery
            </span>
            <span className="vital-value-inline">
              {vitals.status.battery == null
                ? 'Unavailable'
                : `${vitals.status.battery}% · ${vitals.status.batteryStatus}`}
            </span>
          </div>
        </div>

        <div className="vital-card">
          <div className="vital-top">
            <span className="vital-label">
              <HardDrive size="var(--icon-medium)" /> Storage (/)
            </span>
            <span className="vital-num" style={{ color: 'var(--accent-sky)' }}>
              {vitals.disk ? `${vitals.disk.percent}%` : '—'}
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${vitals.disk?.percent ?? 0}%`, background: 'var(--accent-sky)' }}
            />
          </div>
          <div className="vital-meta spaced">
            {vitals.disk
              ? `${fmtBytes(vitals.disk.usedBytes)} used · ${fmtBytes(vitals.disk.availBytes)} free`
              : 'Unavailable'}
          </div>
          <div className="vital-divider" />
          <div className="vital-top mini">
            <span className="vital-label">
              <Wifi size="var(--icon-medium)" /> {vitals.net.iface}
            </span>
            <span className="vital-value-inline">{vitals.net.ip}</span>
          </div>
          <div className="vital-meta">
            ↓ {fmtSpeed(vitals.net.rxBps)} &nbsp;·&nbsp; ↑ {fmtSpeed(vitals.net.txBps)}
          </div>
        </div>
      </div>

      <div className="proc-card">
        <div className="proc-header">
          <Activity size="var(--icon-medium)" />
          <span>Top Processes (by CPU)</span>
        </div>
        <div className="proc-table">
          {vitals.processes.map((p) => (
            <div className="proc-row" key={`${p.pid}-${p.name}`}>
              <span className="proc-name">{p.name}</span>
              <span className="proc-pid">PID {p.pid}</span>
              <span className="proc-stat">{p.cpu.toFixed(1)}% CPU</span>
              <span className="proc-stat">{p.mem.toFixed(1)}% RAM</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
