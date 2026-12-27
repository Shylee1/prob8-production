import type { AppView } from '../components/TopBar';

export interface Prob8AgentBridge {
  version: string;
  getCurrentView: () => AppView;
  navigate: (view: AppView) => void;
  listActions: () => string[];
}

declare global {
  interface Window {
    __AGENT_BRIDGE__?: Prob8AgentBridge;
  }
}

export function registerAgentBridge(opts: {
  version: string;
  getCurrentView: () => AppView;
  navigate: (view: AppView) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  const bridge: Prob8AgentBridge = {
    version: opts.version,
    getCurrentView: opts.getCurrentView,
    navigate: opts.navigate,
    listActions: () =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-agent-action]')).map(
        (el) => el.getAttribute('data-agent-action') || ''
      ).filter(Boolean),
  };
  window.__AGENT_BRIDGE__ = bridge;
  return () => {
    if (window.__AGENT_BRIDGE__ === bridge) {
      delete window.__AGENT_BRIDGE__;
    }
  };
}
