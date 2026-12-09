import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { fetchAgentLogs, triggerRecoveryAgent } from '../../services/agent.api';
import { ApiError } from '../../services/api';
import { useToast } from '../common/ToastProvider';
import type { AgentLogEntry, AgentStage } from '../../types/agent.types';
import type { ItemType } from '../../types/item.types';

function stageIcon(stage: AgentStage) {
  switch (stage) {
    case 'analysis':
      return <Bot className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />;
    case 'matching':
      return <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />;
    case 'verification':
      return <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case 'notification':
      return <Bell className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case 'recovery':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case 'error':
      return <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />;
  }
}

export function AgentTimeline({
  itemType,
  itemId,
  canTrigger = false,
  limit = 15,
  title = 'FindMate Recovery Agent Timeline',
}: {
  itemType?: ItemType;
  itemId?: string;
  canTrigger?: boolean;
  limit?: number;
  title?: string;
}) {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const loadLogs = useCallback(async () => {
    try {
      const data = await fetchAgentLogs({ itemType, itemId, limit });
      setLogs(data);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [itemType, itemId, limit]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleRunAgent = async () => {
    if (!itemType || !itemId) return;
    setRunning(true);
    try {
      const res = await triggerRecoveryAgent(itemType, itemId);
      showToast(
        `Recovery Agent finished: ${res.matchesFound} match(es), ${res.notificationsSent} new alert(s).`,
        'success'
      );
      await loadLogs();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Recovery Agent execution failed.',
        'error'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
            {title}
          </h3>
        </div>

        {canTrigger && itemType && itemId && (
          <button
            type="button"
            disabled={running}
            onClick={handleRunAgent}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Recovery Agent
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-slate-400">Loading agent activity...</p>
      ) : logs.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No Recovery Agent events recorded yet.
        </p>
      ) : (
        <ol className="relative space-y-3 border-l border-slate-200 pl-4 dark:border-slate-800">
          {logs.map((entry) => (
            <li key={entry.id} className="relative">
              <span className="absolute -left-[25px] flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-700 dark:bg-navy-950">
                {stageIcon(entry.stage)}
              </span>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-xs font-semibold text-navy-900 dark:text-white">
                  {entry.agent_name}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {entry.message}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
