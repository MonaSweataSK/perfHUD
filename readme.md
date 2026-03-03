# 🚀 PerfHUD: Real-Time Browser Metrics Engine

A lightweight, framework-agnostic performance monitoring library with a React-ready wrapper. Designed to capture **Real User Metrics (RUM)** during development and staging cycles, providing instant feedback on Core Web Vitals without the overhead of heavy enterprise suites.

## 🛠 Why This Exists

While tools like Lighthouse provide excellent "synthetic" reports, they are often one-time snapshots. **PerfHUD** bridges the gap by providing a live, draggable dashboard that monitors **INP** (Interaction to Next Paint), **CLS** (Cumulative Layout Shift), and **FPS** as they happen during user interaction.

---

## 🏗 Architectural Decisions (The "Senior" Specs)

### 1. Zero-Bleed Styles via Shadow DOM

To ensure **PerfHUD** is truly plug-and-play, the UI is encapsulated within a **Shadow Root**. This prevents the host application's global CSS from leaking into the HUD and vice versa. Even if a developer uses `!important` on all `div` tags, the HUD remains visually intact.

### 2. Event-Driven via `PerformanceObserver`

Instead of using polling or heavy timers, the library leverages the browser's native `PerformanceObserver` API. This allows for asynchronous, low-priority monitoring of:

* **LCP (Largest Contentful Paint):** Tracks the render time of the largest image or text block.
* **CLS (Cumulative Layout Shift):** Monitors unexpected layout movement using session-window scoring.
* **INP (Interaction to Next Paint):** Measures the latency of every user interaction via `event` entries.

### 3. Performance-First Rendering

Monitoring performance should not *cost* performance.

* **State Throttling:** UI updates are batched using `requestAnimationFrame` to ensure the HUD updates at the browser's native refresh rate without blocking the Main Thread.
* **Singleton Pattern:** The engine uses a Singleton pattern to ensure that multiple components don't spin up redundant observers.
* **Worker Offloading:** Metric aggregation (CLS session-window computation, Long Task p95 summaries, INP p98 calculations) can be offloaded to a **Web Worker** to keep the Main Thread free for the user's application.

---

## 📊 Monitored Metrics

| Metric | Threshold (Good) | Description |
| --- | --- | --- |
| **FPS** | ≥ 55 fps | Frames per second with sparkline history and red pulse on drops < 30. |
| **LCP** | ≤ 2500ms | The time it takes for the largest content element to become visible. |
| **CLS** | ≤ 0.1 | Sum total of layout shift scores, computed via session windows. |
| **INP** | ≤ 200ms | Assesses the overall responsiveness of the page to user inputs. |
| **Memory** | — | JS heap usage and limit (Chrome only). |
| **Long Tasks** | < 50ms | Main thread blocking detection with **Task Attribution** (container type, source). |

---

## 🎯 Key Features

### Dynamic CLS Visualization

The **Shift Zone** demonstrates real-time CLS measurement. Clicking "Layout Shift" injects a **random-height block (40–200px)** above stable content, producing a measurable CLS score.

- **Ghost Outlines:** The Shifts tab shows the last 3 shift sources with `<tag>`, `previousRect → currentRect`, and a `hadRecentInput` badge.
- **Red Overlay:** A semi-transparent red rectangle flashes at the exact shift coordinates on the page, demonstrating deep understanding of the `LayoutShift` entry and its `sources` property.

### React Profiler Integration

The React tab uses `React.Profiler` internally to show:

| Column | Description |
| --- | --- |
| **Component** | Tracked component name with mount/update phase indicator |
| **Renders** | Re-render count (color-coded: green < 5, yellow < 10, red ≥ 10) |
| **Last** | Duration of the most recent render |
| **Avg** | Average `actualDuration` across all renders |
| **Commit** | Time from `startTime` to `commitTime` — shows the commit phase cost |

> **Signal:** "I'm not just measuring the browser; I'm measuring how our React architecture interacts with the browser's rendering pipeline."

### Long Task Attribution

When a Long Task fires:
- The **FPS card pulses red** with a CSS animation, providing immediate visual feedback.
- The Tasks tab shows **attribution data**: `containerType`, `containerName`, and `containerSrc` from the `TaskAttributionTiming` API.

### Resource Management

- **Stop/Resume Monitoring:** A toggle button calls `observer.disconnect()` on all observers, demonstrating clean resource management for long-running SPAs.
- **Toast Notifications:** Export shows a sleek, animated toast notification instead of `alert()`.

---

## 🚀 Getting Started

### Installation

```bash
npm install @your-username/perf-hud
```

### Usage (React)

Simply drop the component at the root of your application (e.g., `App.jsx`). The HUD is automatically disabled in production environments by default.

```tsx
import { PerfHUD } from '@your-username/perf-hud';

function App() {
  return (
    <>
      <PerfHUD 
        position="bottom-right" 
        enabled={process.env.NODE_ENV !== 'production'} 
      />
      <YourAppRoutes />
    </>
  );
}
```

### Running the Demo Playground

```bash
git clone <repo-url>
cd perfHUD
npm install
npm run dev
```

The Playground provides stress-test buttons for every metric:

| Button | What It Tests |
| --- | --- |
| **Layout Shift** | Injects random-height block → CLS metric updates |
| **Long Task (150ms)** | Blocks main thread → FPS dips, Tasks tab populates |
| **Input Delay (INP)** | 200ms blocking event handler → INP metric spikes |
| **Rerender Storm (50x)** | 50 rapid state updates → React tab shows render count |
| **Show Heavy List** | 50 components that each block 1ms → FPS drops |
| **Memory Pressure (+10MB)** | Allocates BigUint64Array → Memory metric updates |

---

## 🧠 Technical Trade-offs & Challenges

### Why not a Chrome Extension?

Extensions are local to a developer's machine. By making this a library, it can be enabled in **Staging/QA environments**, allowing non-technical stakeholders and QA engineers to catch performance regressions during manual testing.

### Handling Portal & Z-Index

The HUD is rendered via a **React Portal** to `document.body`. This bypasses any `overflow: hidden` or stacking context issues in the parent application, ensuring the metrics are always visible and draggable across the screen.

### Worker Offloading

The `metrics.worker.ts` Web Worker handles:
- **CLS Session-Window** computation (gap > 1s, max duration 5s)
- **Long Task p95** aggregation
- **INP p98** calculation (grouped by `interactionId`)

This ensures metric aggregation doesn't contribute to the very performance problems being measured.

### Data Export for Debugging

Includes a "Export" feature with toast confirmation. When a QA tester finds a performance bottleneck, they can export the HUD's state and attach it to a Jira ticket, providing developers with exact CLS, INP, and FPS values for that specific session.

---

## 📁 Project Structure

```
src/
├── components/
│   ├── PerformanceHUD.tsx       # Main HUD component (draggable, tabbed, themed)
│   └── PerformanceProfiler.tsx  # React.Profiler wrapper with cumulative tracking
├── hooks/
│   ├── usePerformanceStream.ts  # PerformanceObserver for layout-shift & long-task
│   ├── useFPS.ts                # rAF-based FPS counter with history
│   ├── useCLS.ts                # CLS session-window scoring
│   ├── useINP.ts                # INP via event entries with interactionId
│   └── useMemory.ts             # Chrome performance.memory polling
├── workers/
│   └── metrics.worker.ts        # Web Worker for off-thread aggregation
├── Demo.tsx                     # Playground with stress-test buttons
├── main.tsx                     # Entry point
└── index.ts                     # Library exports
```

---

## 🛣 Future Roadmap

* [ ] **Flamegraph Integration:** Visualizing the call stack for "Long Tasks" > 50ms.
* [ ] **Network Waterfall:** Real-time monitoring of fetch requests vs. payload size.
* [ ] **Custom Thresholds:** Allow teams to define their own "Budget" for specific metrics.
* [ ] **npm Package:** Publish as `@perf-hud/react` with tree-shakeable exports.

---

## 🎤 Interview Talking Points

| Feature | What to Say |
| --- | --- |
| **rAF Throttling** | "I ensured the monitoring tool itself doesn't contribute to INP or Long Tasks." |
| **Stop Monitoring** | "Clean resource management is critical for long-running SPAs." |
| **Worker Offloading** | "I offloaded the data processing to keep the Main Thread free for the user's application." |
| **CLS Session Windows** | "I implemented the same session-window algorithm that Chrome uses internally." |
| **React Profiler** | "I'm measuring how our React architecture interacts with the browser's rendering pipeline." |
| **Task Attribution** | "I use the Task Attribution API to show *what* was blocking, not just *that* something was blocking." |