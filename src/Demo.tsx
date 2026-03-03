import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import PerformanceHUD from './components/PerformanceHUD';
import { ProfilerProvider, PerformanceProfiler } from './components/PerformanceProfiler';

const HeavyComponent = ({ id, index }: { id: number; index: number }) => {
  // Simulating some "heavy" logic with a loop
  const start = performance.now();
  while (performance.now() - start < 1) { /* block for 1ms per item */ }
  
  return (
    <div style={{ padding: '8px', background: '#f2f2f7', borderRadius: '8px', fontSize: '12px' }}>
      Heavy Item #{index} (id: {id})
    </div>
  );
};

const SHIFT_COLORS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#5856D6', '#AF52DE', '#FF2D55'];

const Demo = () => {
  const [shifts, setShifts] = useState<{ id: number; height: number; color: string }[]>([]);
  const [renderCount, setRenderCount] = useState(0);
  const [showHeavyList, setShowHeavyList] = useState(false);
  const [memoryChunks, setMemoryChunks] = useState<any[]>([]);
  const [statsGlow, setStatsGlow] = useState(false);
  const prevRenderCount = useRef(renderCount);
  const prevMemoryLen = useRef(memoryChunks.length);

  // Glow effect when internal stats change
  useEffect(() => {
    if (renderCount !== prevRenderCount.current || memoryChunks.length !== prevMemoryLen.current) {
      setStatsGlow(true);
      prevRenderCount.current = renderCount;
      prevMemoryLen.current = memoryChunks.length;
      const timer = setTimeout(() => setStatsGlow(false), 600);
      return () => clearTimeout(timer);
    }
  }, [renderCount, memoryChunks.length]);

  const triggerLayoutShift = () => {
    const height = Math.floor(Math.random() * 161) + 40; // 40-200px
    const color = SHIFT_COLORS[Math.floor(Math.random() * SHIFT_COLORS.length)];
    setShifts(prev => [{ id: Date.now(), height, color }, ...prev]);
  };

  const triggerLongTask = () => {
    const start = performance.now();
    while (performance.now() - start < 150) { }
  };

  const triggerRerenderStorm = () => {
    // Trigger 50 updates in rapid succession
    for (let i = 0; i < 50; i++) {
      setTimeout(() => {
        setRenderCount(c => c + 1);
      }, i * 10);
    }
  };

  const triggerInputLatency = () => {
    // Intentional blocking inside event handler to spike INP
    const start = performance.now();
    while (performance.now() - start < 200) { }
    alert('Input logic finished after 200ms delay');
  };

  const triggerMemoryPressure = () => {
    // Allocate 10MB chunk
    const chunk = new BigUint64Array(1.25 * 1024 * 1024); // ~10MB
    for(let i=0; i<chunk.length; i++) chunk[i] = BigInt(i);
    setMemoryChunks(prev => [...prev, chunk]);
  };

  const clearMemory = () => setMemoryChunks([]);

  const heavyItems = useMemo(() => Array.from({ length: 50 }, (_, i) => Date.now() + i), []);

  return (
    <ProfilerProvider>
      <div style={{ padding: '40px', fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: '800px', margin: '0 auto', color: '#1c1c1e', paddingBottom: '100px' }}>
        <PerformanceHUD 
          maxEntries={100} 
          position="bottom-right" 
          theme="dark"
          enabled={true}
        />
        
        <header style={{ marginBottom: '40px' }}>
          <h1 style={{ fontSize: '32px', fontWeight: 800, letterSpacing: '-0.8px', marginBottom: '8px' }}>perfHUD Playground</h1>
          <p style={{ color: '#8e8e93', fontSize: '18px' }}>Stress test layout shifts, main-thread, profiling, and memory.</p>
        </header>
        
        {/* Basic Tests */}
        <section style={{ marginBottom: '32px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Core Metrics</h2>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <DemoButton onClick={triggerLayoutShift} color="#007AFF">Layout Shift</DemoButton>
            <DemoButton onClick={triggerLongTask} color="#FF3B30">Long Task (150ms)</DemoButton>
            <DemoButton onClick={triggerInputLatency} color="#FF9500">Input Delay (INP)</DemoButton>
          </div>
        </section>

        {/* Stress Tests */}
        <PerformanceProfiler id="Playground">
        <section style={{ marginBottom: '32px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Stress Components</h2>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <DemoButton onClick={triggerRerenderStorm} color="#5856D6">Rerender Storm (50x)</DemoButton>
            <DemoButton onClick={() => setShowHeavyList(!showHeavyList)} color="#AF52DE">
              {showHeavyList ? 'Hide' : 'Show'} Heavy List (Profiler)
            </DemoButton>
            <DemoButton onClick={triggerMemoryPressure} color="#34C759">Memory Pressure (+10MB)</DemoButton>
            <DemoButton onClick={clearMemory} color="#8e8e93">Clear Memory</DemoButton>
          </div>
          
          <div style={{
            background: statsGlow ? 'linear-gradient(135deg, #1a1a2e, #16213e)' : '#f2f2f7',
            padding: '16px', borderRadius: '12px', fontSize: '14px',
            color: statsGlow ? '#fff' : '#1c1c1e',
            transition: 'all 0.4s ease',
            boxShadow: statsGlow ? '0 0 20px rgba(88, 86, 214, 0.4)' : 'none',
            border: statsGlow ? '1px solid rgba(88, 86, 214, 0.6)' : '1px solid transparent'
          }}>
            <strong>Internal Stats:</strong>{' '}
            <span style={{
              color: statsGlow ? '#7B68EE' : 'inherit',
              fontWeight: statsGlow ? 700 : 400,
              textShadow: statsGlow ? '0 0 8px rgba(123, 104, 238, 0.6)' : 'none',
              transition: 'all 0.3s ease'
            }}>Renders: {renderCount}</span>{' | '}
            <span style={{
              color: statsGlow ? '#4CD964' : 'inherit',
              fontWeight: statsGlow ? 700 : 400,
              textShadow: statsGlow ? '0 0 8px rgba(76, 217, 100, 0.6)' : 'none',
              transition: 'all 0.3s ease'
            }}>Active Memory Chunks: {memoryChunks.length}</span>
          </div>
        </section>
        </PerformanceProfiler>

        <section style={{ marginBottom: '60px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            {/* Profiler A */}
            <PerformanceProfiler id="ShiftContainer">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3 style={{ fontSize: '14px', color: '#8e8e93', margin: 0 }}>Shift Zone</h3>
                {shifts.map((s) => (
                  <div
                    key={s.id}
                    className="shift-card"
                    style={{
                      height: `${s.height}px`,
                      background: `${s.color}15`,
                      borderLeft: `4px solid ${s.color}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0 16px',
                    }}
                  >
                    <span>Injected Block ({s.height}px)</span>
                    <span style={{ fontSize: '10px', color: '#8e8e93' }}>CLS source</span>
                  </div>
                ))}
                <div className="shift-target">Stable Base Element</div>
              </div>
            </PerformanceProfiler>

            {/* Profiler B */}
            <PerformanceProfiler id="HeavyList">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3 style={{ fontSize: '14px', color: '#8e8e93', margin: 0 }}>Heavy Zone</h3>
                {showHeavyList && heavyItems.map((id, i) => (
                  <HeavyComponent key={id} id={id} index={i} />
                ))}
                {!showHeavyList && <div style={{ color: '#c7c7cc', fontStyle: 'italic', fontSize: '12px' }}>Heavy list hidden. Toggle to stress FPS/Profiler.</div>}
              </div>
            </PerformanceProfiler>
          </div>
        </section>
      </div>

      <style>{`
        .shift-card {
          padding: 16px;
          background: #ffffff;
          border: 1px solid #e5e5ea;
          border-radius: 12px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.05);
          animation: slideDown 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          font-size: 14px;
        }
        .shift-target {
          padding: 32px;
          background: #f2f2f7;
          border-radius: 12px;
          border: 2px dashed #c7c7cc;
          text-align: center;
          color: #8e8e93;
          font-size: 14px;
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        body { background: #fbfbfd; margin: 0; }
      `}</style>
    </ProfilerProvider>
  );
};

const DemoButton = ({ children, onClick, color }: any) => (
  <button 
    onClick={onClick}
    style={{ 
      padding: '10px 18px', background: color, color: 'white', 
      border: 'none', borderRadius: '10px', fontWeight: 600,
      cursor: 'pointer', fontSize: '13px', transition: 'transform 0.1s'
    }}
    onMouseDown={(e: any) => e.target.style.transform = 'scale(0.96)'}
    onMouseUp={(e: any) => e.target.style.transform = 'scale(1)'}
  >
    {children}
  </button>
);

export default Demo;
