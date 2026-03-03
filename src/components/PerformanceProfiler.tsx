import React, { createContext, useContext, useState, useCallback, ReactNode, useMemo } from 'react';

export interface RenderInfo {
  id: string;
  phase: 'mount' | 'update' | 'nested-update';
  actualDuration: number;
  baseDuration: number;
  startTime: number;
  commitTime: number;
  count: number;
  totalDuration: number;     // Cumulative actualDuration across all renders
  avgDuration: number;       // Average actualDuration per render
  lastCommitTime: number;    // Duration of the last commit phase
}

interface ProfilerDataContextType {
  renders: Record<string, RenderInfo>;
}

interface ProfilerFuncContextType {
  onRender: (id: string, phase: 'mount' | 'update' | 'nested-update', actualDuration: number, baseDuration: number, startTime: number, commitTime: number) => void;
}

const ProfilerDataContext = createContext<ProfilerDataContextType | undefined>(undefined);
const ProfilerFuncContext = createContext<ProfilerFuncContextType | undefined>(undefined);

export const ProfilerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [renders, setRenders] = useState<Record<string, RenderInfo>>({});

  const onRender = useCallback((id: string, phase: 'mount' | 'update' | 'nested-update', actualDuration: number, baseDuration: number, startTime: number, commitTime: number) => {
    setRenders(prev => {
      const existing = prev[id];
      const newCount = (existing?.count || 0) + 1;
      const newTotalDuration = (existing?.totalDuration || 0) + actualDuration;
      const lastCommitDuration = commitTime - startTime;
      return {
        ...prev,
        [id]: {
          id,
          phase,
          actualDuration,
          baseDuration,
          startTime,
          commitTime,
          count: newCount,
          totalDuration: newTotalDuration,
          avgDuration: newTotalDuration / newCount,
          lastCommitTime: lastCommitDuration,
        }
      };
    });
  }, []);

  const dataValue = useMemo(() => ({ renders }), [renders]);
  const funcValue = useMemo(() => ({ onRender }), [onRender]);

  return (
    <ProfilerFuncContext.Provider value={funcValue}>
      <ProfilerDataContext.Provider value={dataValue}>
        <ProfilerChildren>{children}</ProfilerChildren>
      </ProfilerDataContext.Provider>
    </ProfilerFuncContext.Provider>
  );
};

const ProfilerChildren = React.memo(({ children }: { children: ReactNode }) => (
  <>{children}</>
));

export const useProfilerData = () => {
  const context = useContext(ProfilerDataContext);
  if (!context) {
    throw new Error('useProfilerData must be used within a ProfilerProvider');
  }
  return context;
};

export const useProfilerFunc = () => {
  const context = useContext(ProfilerFuncContext);
  if (!context) {
    throw new Error('useProfilerFunc must be used within a ProfilerProvider');
  }
  return context;
};

/**
 * wrapper for React.Profiler
 */
export const PerformanceProfiler: React.FC<{ id: string; children: ReactNode }> = ({ id, children }) => {
  const { onRender } = useProfilerFunc();
  
  return (
    <React.Profiler id={id} onRender={onRender}>
      {children}
    </React.Profiler>
  );
};
