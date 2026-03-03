import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { usePerformanceStream } from '../hooks/usePerformanceStream';
import { useFPS } from '../hooks/useFPS';
import { useCLS } from '../hooks/useCLS';
import { useMemory } from '../hooks/useMemory';
import { useINP } from '../hooks/useINP';
import { useProfilerData } from './PerformanceProfiler';

export type HUDPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type HUDTheme = 'light' | 'dark';

interface PerformanceHUDProps {
  maxEntries?: number;
  position?: HUDPosition | { x: number; y: number };
  theme?: HUDTheme;
  enabled?: boolean;
  defaultOpen?: boolean;
}

// ─── Toast Hook ────────────────────────────────────────────────────────
function useToast() {
  const [toast, setToast] = useState<{ message: string; visible: boolean }>({ message: '', visible: false });
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const trigger = useCallback((message: string, duration = 2500) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, visible: true });
    timerRef.current = setTimeout(() => setToast({ message: '', visible: false }), duration);
  }, []);

  return { ...toast, trigger };
}

const PerformanceHUD: React.FC<PerformanceHUDProps> = ({ 
  maxEntries = 50,
  position = 'top-left',
  theme = 'dark',
  enabled: enabledProp = true,
  defaultOpen = true 
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isVisible, setIsVisible] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'shifts' | 'tasks' | 'components'>('overview');
  const [monitoring, setMonitoring] = useState(true);
  const toast = useToast();

  // "Stop Monitoring" overrides enabled
  const enabled = enabledProp && monitoring;
  
  // Custom Hook Inits (pass enabled/maxEntries down)
  const metrics = usePerformanceStream({ maxEntries, enabled });
  const { current: fps, history: fpsHistory } = useFPS(60, enabled);
  const clsScore = useCLS(enabled);
  const memory = useMemory(enabled);
  const inp = useINP(enabled);
  const { renders } = useProfilerData();

  // FPS pulse — detect when FPS drops below 30
  const fpsCritical = fps > 0 && fps < 30;

  // Position Logic
  const getInitialPos = () => {
    if (typeof position !== 'string') return position;
    switch (position) {
      case 'top-left': return { x: 20, y: 20 };
      case 'top-right': return { x: window.innerWidth - 340, y: 20 };
      case 'bottom-left': return { x: 20, y: window.innerHeight - 540 };
      case 'bottom-right': return { x: window.innerWidth - 340, y: window.innerHeight - 540 };
      default: return { x: 20, y: 20 };
    }
  };
  const [pos, setPos] = useState(getInitialPos);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key.toLowerCase() === 'p') {
        setIsVisible(v => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const copyToClipboard = () => {
    const data = {
      summary: { fps, cls: clsScore, inp, memory },
      metrics: metrics.map(m => ({ ...m, rawEntry: undefined })),
      renders,
      timestamp: new Date().toISOString()
    };
    navigator.clipboard.writeText(JSON.stringify(data, null, 2))
      .then(() => toast.trigger('Session metrics copied to clipboard as JSON'))
      .catch(err => console.error(err));
  };

  const dragRef = useRef<{ isDragging: boolean; startX: number; startY: number }>({
    isDragging: false, startX: 0, startY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.hud-header')) {
      dragRef.current = {
        isDragging: true,
        startX: e.clientX - pos.x,
        startY: e.clientY - pos.y,
      };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragRef.current.isDragging) {
      setPos({
        x: e.clientX - dragRef.current.startX,
        y: e.clientY - dragRef.current.startY,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    dragRef.current.isDragging = false;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  };

  // Threshold Colors
  const colors = {
    good: '#4CD964',
    warn: '#FFCC00',
    crit: '#FF3B30',
    text: theme === 'dark' ? '#ffffff' : '#1c1c1e',
    subtext: theme === 'dark' ? '#8e8e93' : '#636366',
    border: theme === 'dark' ? '#3a3a3c' : '#c7c7cc',
    bg: theme === 'dark' ? 'rgba(28, 28, 30, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    card: theme === 'dark' ? '#2c2c2e' : '#f2f2f7'
  };

  const getFpsColor = (v: number) => v > 55 ? colors.good : v > 45 ? colors.warn : colors.crit;
  const getClsColor = (v: number) => v < 0.1 ? colors.good : v < 0.25 ? colors.warn : colors.crit;
  const getInpColor = (v: number) => v < 200 ? colors.good : v < 500 ? colors.warn : colors.crit;

  const layoutShifts = useMemo(() => metrics.filter(m => m.type === 'layout-shift'), [metrics]);
  const longTasks = useMemo(() => metrics.filter(m => m.type === 'long-task'), [metrics]);

  // Red overlay flash at shift location
  useEffect(() => {
    const lastShift = layoutShifts[layoutShifts.length - 1];
    if (!lastShift) return;

    const overlays: HTMLDivElement[] = [];
    lastShift.sources?.forEach(source => {
      const rect = source.currentRect;
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      const overlay = document.createElement('div');
      overlay.style.cssText = `
        position: fixed;
        top: ${rect.top}px; left: ${rect.left}px;
        width: ${rect.width}px; height: ${rect.height}px;
        background: rgba(255, 59, 48, 0.25);
        border: 2px solid rgba(255, 59, 48, 0.7);
        border-radius: 4px;
        pointer-events: none;
        z-index: 99999;
        animation: shiftFlash 1.5s ease-out forwards;
      `;
      document.body.appendChild(overlay);
      overlays.push(overlay);

      if (source.node instanceof HTMLElement) {
        const orig = source.node.style.outline;
        source.node.style.outline = `2px solid ${colors.crit}`;
        source.node.style.outlineOffset = '-2px';
        setTimeout(() => { if (source.node instanceof HTMLElement) source.node.style.outline = orig; }, 2000);
      }
    });

    const timer = setTimeout(() => overlays.forEach(o => o.remove()), 1500);
    return () => {
      clearTimeout(timer);
      overlays.forEach(o => o.remove());
    };
  }, [layoutShifts.length]);

  // Inject keyframes
  useEffect(() => {
    const styleId = 'perfhud-animations';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      @keyframes shiftFlash {
        0% { opacity: 1; transform: scale(1); }
        70% { opacity: 0.6; }
        100% { opacity: 0; transform: scale(1.02); }
      }
      @keyframes fpsPulse {
        0%, 100% { box-shadow: inset 0 0 0 rgba(255,59,48,0); }
        50% { box-shadow: inset 0 0 12px rgba(255,59,48,0.4); }
      }
      @keyframes toastSlideIn {
        from { transform: translateY(10px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      @keyframes toastSlideOut {
        from { transform: translateY(0); opacity: 1; }
        to { transform: translateY(10px); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const [sortKey, setSortKey] = useState<'count' | 'actualDuration' | 'id'>('count');
  const sortedRenders = useMemo(() => {
    return Object.values(renders).sort((a, b) => {
      if (sortKey === 'id') return a.id.localeCompare(b.id);
      return (b[sortKey] as number) - (a[sortKey] as number);
    });
  }, [renders, sortKey]);

  if (!enabledProp || !isVisible) return null;

  const badgeStyle: React.CSSProperties = {
    position: 'fixed', top: pos.y, left: pos.x,
    width: '50px', height: '50px',
    background: colors.bg, borderRadius: '12px',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
    border: `1px solid ${colors.border}`, zIndex: 9999,
    color: getFpsColor(fps), fontWeight: 'bold', fontSize: '12px'
  };

  if (!isOpen) return <div onClick={() => setIsOpen(true)} style={badgeStyle} title="perfHUD (Shift+P to hide)">{fps}</div>;

  return (
    <div 
      onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
      style={{
        position: 'fixed', top: pos.y, left: pos.x,
        width: '320px', maxHeight: '520px',
        background: colors.bg, backdropFilter: 'blur(10px)',
        borderRadius: '16px', display: 'flex', flexDirection: 'column',
        boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        border: `1px solid ${colors.border}`, zIndex: 9999,
        color: colors.text, fontFamily: 'system-ui, -apple-system, sans-serif',
        overflow: 'hidden'
      }}
    >
      {/* ─── Header ─── */}
      <div 
        className="hud-header" onPointerDown={handlePointerDown}
        style={{
          padding: '12px 16px', borderBottom: `1px solid ${colors.border}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          cursor: 'grab', userSelect: 'none'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontWeight: 600, fontSize: '14px' }}>perfHUD</span>
          <div style={{ padding: '2px 6px', background: colors.card, borderRadius: '4px', fontSize: '9px', color: colors.subtext }}>v1.0</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button 
            onClick={() => setMonitoring(m => !m)}
            style={{ 
              background: monitoring ? 'rgba(255,59,48,0.15)' : 'rgba(76,217,100,0.15)', 
              border: `1px solid ${monitoring ? 'rgba(255,59,48,0.3)' : 'rgba(76,217,100,0.3)'}`,
              color: monitoring ? colors.crit : colors.good,
              fontSize: '9px', padding: '3px 7px', borderRadius: '4px', cursor: 'pointer', fontWeight: 600
            }}
            title={monitoring ? 'Stop all observers — clean resource management' : 'Resume monitoring'}
          >
            {monitoring ? '⏹ Stop' : '▶ Resume'}
          </button>
          <button onClick={copyToClipboard} style={{ background: colors.card, border: 'none', color: colors.text, fontSize: '10px', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>Export</button>
          <button onClick={() => setIsOpen(false)} style={{ background: 'none', border: 'none', color: colors.subtext, cursor: 'pointer' }}>✕</button>
        </div>
      </div>

      {/* ─── Tabs ─── */}
      <div style={{ display: 'flex', padding: '4px', background: colors.card }}>
        {(['overview', 'shifts', 'tasks', 'components'] as const).map(tab => (
          <button
            key={tab} onClick={() => setActiveTab(tab)}
            style={{
              flex: 1, padding: '6px', fontSize: '11px', cursor: 'pointer', border: 'none', borderRadius: '6px',
              background: activeTab === tab ? colors.border : 'transparent',
              color: activeTab === tab ? colors.text : colors.subtext,
              fontWeight: activeTab === tab ? 600 : 400,
              transition: 'all 0.15s ease'
            }}
          >
            {tab === 'components' ? 'React' : tab}
          </button>
        ))}
      </div>

      {/* ─── Content ─── */}
      <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <MetricCard 
              label="FPS" value={fps} color={getFpsColor(fps)} colors={colors}
              pulse={fpsCritical}
            >
              <Sparkline data={fpsHistory} color={getFpsColor(fps)} />
            </MetricCard>
            <MetricCard label="CLS" value={clsScore.toFixed(3)} color={getClsColor(clsScore)} subLabel="Session Window" colors={colors} />
            <MetricCard label="INP" value={`${Math.round(inp)}ms`} color={getInpColor(inp)} colors={colors} />
            <MetricCard 
              label="Memory" colors={colors}
              value={memory ? (memory.usedJSHeapSize / 1048576).toFixed(1) : 'N/A'} unit="MB"
              subLabel={memory ? `Limit: ${(memory.jsHeapSizeLimit / 1048576).toFixed(0)}MB` : 'N/A'}
            />
            <div style={{ gridColumn: 'span 2', background: colors.card, padding: '12px', borderRadius: '12px', marginTop: '4px' }}>
              <div style={{ fontSize: '11px', color: colors.subtext, marginBottom: '8px' }}>Main Thread Blocking</div>
              <LongTaskTimeline tasks={longTasks} colors={colors} />
            </div>
          </div>
        )}

        {/* ─── Shifts Tab ─── */}
        {activeTab === 'shifts' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '10px', color: colors.subtext, marginBottom: '4px' }}>Ghost Outlines — Last 3 Shift Sources</div>
            {layoutShifts.length === 0 ? <EmptyState message="No layout shifts detected" colors={colors} /> : 
              [...layoutShifts].reverse().slice(0, 10).map((m, i) => (
                <div key={i} style={{ background: colors.card, padding: '12px', borderRadius: '8px', fontSize: '12px', borderLeft: `3px solid ${getClsColor(m.value)}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ color: getClsColor(m.value), fontWeight: 700, fontSize: '13px' }}>Score: {m.value.toFixed(4)}</span>
                    <span style={{ fontSize: '9px', padding: '2px 6px', borderRadius: '4px', background: (m.rawEntry as any)?.hadRecentInput ? colors.warn + '30' : colors.good + '30', color: (m.rawEntry as any)?.hadRecentInput ? colors.warn : colors.good }}>
                      {(m.rawEntry as any)?.hadRecentInput ? 'Had Input' : 'No Input'}
                    </span>
                  </div>
                  {m.sources && m.sources.length > 0 ? (
                    m.sources.slice(0, 3).map((s, si) => {
                      const tag = s.node?.nodeName?.toLowerCase() || 'unknown';
                      const prev = s.previousRect;
                      const curr = s.currentRect;
                      return (
                        <div key={si} style={{ background: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)', borderRadius: '6px', padding: '6px 8px', marginTop: '4px' }}>
                          <div style={{ color: colors.text, fontWeight: 600, fontSize: '11px', marginBottom: '2px' }}>
                            &lt;{tag}&gt;
                          </div>
                          <div style={{ fontSize: '10px', color: colors.subtext, fontFamily: 'monospace' }}>
                            {prev && curr ? (
                              <>
                                <span style={{ color: colors.warn }}>prev</span> {Math.round(prev.top)}×{Math.round(prev.left)} → <span style={{ color: colors.crit }}>curr</span> {Math.round(curr.top)}×{Math.round(curr.left)}
                              </>
                            ) : 'No rect data'}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ color: colors.subtext, fontSize: '10px', fontStyle: 'italic' }}>No source attribution available</div>
                  )}
                  <div style={{ fontSize: '9px', color: colors.subtext, marginTop: '4px' }}>
                    {new Date(m.startTime + performance.timeOrigin).toLocaleTimeString()}
                  </div>
                </div>
              ))
            }
          </div>
        )}

        {/* ─── Tasks Tab with Attribution ─── */}
        {activeTab === 'tasks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {longTasks.length === 0 ? <EmptyState message="Main thread healthy — no long tasks" colors={colors} /> :
              [...longTasks].reverse().map((m, i) => {
                const attr = m.attribution?.[0];
                return (
                  <div key={i} style={{ background: colors.card, padding: '12px', borderRadius: '8px', fontSize: '12px', borderLeft: `3px solid ${m.value > 100 ? colors.crit : colors.warn}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ color: m.value > 100 ? colors.crit : colors.warn, fontWeight: 700, fontSize: '14px' }}>
                        {m.value.toFixed(1)}ms
                      </span>
                      <span style={{ fontSize: '9px', color: colors.subtext }}>
                        {new Date(m.startTime + performance.timeOrigin).toLocaleTimeString()}
                      </span>
                    </div>
                    <div style={{ background: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)', borderRadius: '6px', padding: '6px 8px', marginTop: '4px' }}>
                      <div style={{ fontSize: '10px', color: colors.subtext }}>
                        <span style={{ fontWeight: 600, color: colors.text }}>Attribution: </span>
                        {attr ? (
                          <>
                            {attr.containerType || 'script'} 
                            {attr.containerName ? ` — ${attr.containerName}` : ''}
                            {attr.containerSrc ? ` (${attr.containerSrc.split('/').pop()})` : ''}
                          </>
                        ) : (
                          <span style={{ fontStyle: 'italic' }}>Script execution (self)</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            }
          </div>
        )}

        {/* ─── React Components Tab ─── */}
        {activeTab === 'components' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {Object.keys(renders).length === 0 ? <EmptyState message="No component renders tracked" colors={colors} /> :
              <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ color: colors.subtext, textAlign: 'left', cursor: 'pointer' }}>
                    <th onClick={() => setSortKey('id')} style={{ padding: '4px 6px', fontWeight: sortKey === 'id' ? 700 : 400 }}>Component</th>
                    <th onClick={() => setSortKey('count')} style={{ padding: '4px 2px', fontWeight: sortKey === 'count' ? 700 : 400 }}>Renders</th>
                    <th onClick={() => setSortKey('actualDuration')} style={{ padding: '4px 2px', fontWeight: sortKey === 'actualDuration' ? 700 : 400 }}>Last</th>
                    <th style={{ padding: '4px 2px' }}>Avg</th>
                    <th style={{ padding: '4px 2px' }}>Commit</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRenders.map(r => (
                    <tr key={r.id} style={{ borderTop: `1px solid ${colors.border}` }}>
                      <td style={{ padding: '6px' }}>
                        <div style={{ fontWeight: 600, fontSize: '11px' }}>{r.id}</div>
                        <div style={{ fontSize: '9px', color: r.phase === 'mount' ? colors.good : colors.warn, marginTop: '1px' }}>{r.phase}</div>
                      </td>
                      <td>
                        <span style={{ 
                          fontWeight: 700, 
                          color: r.count > 10 ? colors.crit : r.count > 5 ? colors.warn : colors.text,
                          fontSize: '12px'
                        }}>
                          {r.count}x
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '10px' }}>{r.actualDuration.toFixed(1)}ms</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '10px', color: colors.subtext }}>{r.avgDuration.toFixed(1)}ms</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '10px', color: colors.subtext }}>{r.lastCommitTime.toFixed(1)}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          </div>
        )}
      </div>

      {/* ─── Toast Notification ─── */}
      {toast.visible && (
        <div style={{
          padding: '8px 14px', margin: '0 12px 12px 12px',
          background: 'linear-gradient(135deg, #2c2c2e, #3a3a3c)',
          border: '1px solid rgba(76, 217, 100, 0.3)',
          borderRadius: '8px', fontSize: '11px', color: colors.good,
          animation: 'toastSlideIn 0.3s ease-out',
          display: 'flex', alignItems: 'center', gap: '6px'
        }}>
          <span>✓</span> {toast.message}
        </div>
      )}

      {/* ─── Footer ─── */}
      <div style={{ padding: '8px 16px', borderTop: `1px solid ${colors.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {!monitoring && (
          <span style={{ fontSize: '9px', color: colors.warn, fontWeight: 600 }}>⏸ Paused</span>
        )}
        <span style={{ fontSize: '10px', color: colors.subtext, marginLeft: 'auto' }}>v1.0.0 | Shift+P to hide</span>
      </div>
    </div>
  );
};

// ─── Sub-Components ───────────────────────────────────────────────────

const MetricCard: React.FC<{ 
  label: string; value: string | number; color?: string; unit?: string; 
  subLabel?: string; children?: React.ReactNode; colors: any; pulse?: boolean 
}> = ({ label, value, color, unit, subLabel, children, colors, pulse }) => (
  <div style={{ 
    background: colors.card, padding: '10px', borderRadius: '12px', 
    display: 'flex', flexDirection: 'column', minHeight: '80px',
    animation: pulse ? 'fpsPulse 1s ease-in-out infinite' : 'none',
    transition: 'box-shadow 0.3s ease'
  }}>
    <div style={{ fontSize: '10px', color: colors.subtext, textTransform: 'uppercase' }}>{label}</div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
      <div style={{ fontSize: '18px', fontWeight: 'bold', color: color || colors.text }}>{value}</div>
      {unit && <div style={{ fontSize: '10px', color: colors.subtext }}>{unit}</div>}
    </div>
    <div style={{ marginTop: 'auto' }}>{children} {subLabel && <div style={{ fontSize: '9px', color: colors.subtext }}>{subLabel}</div>}</div>
  </div>
);

const Sparkline: React.FC<{ data: number[]; color: string }> = ({ data, color }) => {
  if (data.length < 2) return null;
  const max = Math.max(...data, 70);
  const points = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - (v / max) * 30}`).join(' ');
  const fillPoints = `0,30 ${points} 100,30`;
  return (
    <svg width="100%" height="24" viewBox="0 0 100 30" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon fill={`url(#spark-${color.replace('#', '')})`} points={fillPoints} />
      <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
    </svg>
  );
};

const LongTaskTimeline: React.FC<{ tasks: any[]; colors: any }> = ({ tasks, colors }) => {
  const lastTen = tasks.slice(-10);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '40px' }}>
      {lastTen.length === 0 ? <div style={{ fontSize: '10px', color: colors.subtext }}>Listening...</div> :
        lastTen.map((t, i) => (
          <div 
            key={i} 
            title={`${t.value.toFixed(0)}ms`}
            style={{ 
              flex: 1, 
              height: `${Math.min(100, (t.value / 200) * 100)}%`, 
              background: t.value > 100 ? colors.crit : colors.warn, 
              borderRadius: '2px',
              transition: 'height 0.3s ease'
            }} 
          />
        ))
      }
    </div>
  );
};

const EmptyState: React.FC<{ message: string; colors: any }> = ({ message, colors }) => (
  <div style={{ textAlign: 'center', color: colors.subtext, fontSize: '12px', padding: '40px 20px' }}>{message}</div>
);

export default PerformanceHUD;
