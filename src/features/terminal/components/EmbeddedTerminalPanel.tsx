import { useEffect, useRef, useState } from 'react';
import type { WorkflowSession } from '@shared/contracts';
import { Button, Card } from '@/components/ui';
import '@xterm/xterm/css/xterm.css';

export interface EmbeddedTerminalPanelProps {
  session: WorkflowSession;
  stageName: string;
  repoRootPath: string;
  onRetry: () => void;
  onClosed: () => void;
}

function readToken(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
}

/**
 * Integrated Theme-Matched Light Embedded PTY Terminal (xterm.js + node-pty) framed cleanly
 * with only cwd in the header bar, Retry on non-zero exit, and Close & Rescan fallback.
 * @example
 * <EmbeddedTerminalPanel session={active} stageName="Project Task" repoRootPath={repo.root_path} onRetry={retry} onClosed={done} />
 */
export function EmbeddedTerminalPanel({
  session,
  stageName,
  repoRootPath,
  onRetry,
  onClosed,
}: EmbeddedTerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    setExitCode(null);
    let disposed = false;
    let cleanupFns: Array<() => void> = [];

    async function mountTerminal() {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      if (disposed || !containerRef.current) return;

      const bg = readToken('--terminal-bg', 'transparent');
      const fg = readToken('--terminal-fg', 'currentColor');
      const teal = readToken('--terminal-ansi-teal', fg);
      const green = readToken('--terminal-ansi-green', fg);
      const amber = readToken('--terminal-ansi-amber', fg);
      const red = readToken('--terminal-ansi-red', fg);
      const muted = readToken('--terminal-ansi-muted', fg);
      const blue = readToken('--terminal-ansi-blue', teal);

      const term = new Terminal({
        cursorBlink: true,
        fontFamily: readToken('--font-mono', 'monospace'),
        fontSize: 13,
        lineHeight: 1.45,
        theme: {
          background: bg,
          foreground: fg,
          cursor: teal,
          cursorAccent: bg,
          selectionBackground: readToken('--terminal-selection-bg', muted),
          black: fg,
          red,
          green,
          yellow: amber,
          blue,
          magenta: teal,
          cyan: teal,
          white: muted,
          brightBlack: muted,
          brightRed: red,
          brightGreen: green,
          brightYellow: amber,
          brightBlue: blue,
          brightMagenta: teal,
          brightCyan: teal,
          brightWhite: fg,
        },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();

      const bridge = window.rtm;
      if (bridge) {
        bridge.pty.resize(session.id, term.cols, term.rows);

        const dataSub = term.onData((input) => {
          bridge.pty.write(session.id, input);
        });
        const unsubOut = bridge.pty.onData((ev) => {
          if (ev.session_id === session.id) {
            term.write(ev.data);
          }
        });
        const unsubExit = bridge.pty.onExit((ev) => {
          if (ev.session_id === session.id) {
            setExitCode(ev.exit_code);
            if (!ev.closed_by_callback && ev.exit_code !== 0) {
              term.writeln(`\r\n[Process exited with code ${ev.exit_code} — click Retry or Close & Rescan]`);
            }
          }
        });

        const onResize = () => {
          fitAddon.fit();
          bridge.pty.resize(session.id, term.cols, term.rows);
        };
        window.addEventListener('resize', onResize);

        cleanupFns = [
          () => dataSub.dispose(),
          unsubOut,
          unsubExit,
          () => window.removeEventListener('resize', onResize),
          () => term.dispose(),
        ];
      } else {
        term.writeln(`$ ${session.cli_binary} (preview mode — run inside Electron for live PTY)`);
        cleanupFns = [() => term.dispose()];
      }
    }

    void mountTerminal();

    return () => {
      disposed = true;
      for (const fn of cleanupFns) fn();
    };
  }, [session.id, session.cli_binary]);

  const handleCloseAndRescan = async () => {
    setIsClosing(true);
    try {
      await window.rtm?.pty.closeAndRescan(session.id);
    } catch {
      // Swallow close error so user can exit terminal panel cleanly
    } finally {
      setIsClosing(false);
      onClosed();
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-foreground">{stageName}</h2>
          {exitCode !== null && exitCode !== 0 ? (
            <span className="text-xs font-semibold text-destructive">
              Exited with code {exitCode}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onRetry} disabled={isClosing}>
            Retry
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isClosing}
            onClick={() => void handleCloseAndRescan()}
          >
            Close &amp; Rescan
          </Button>
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="border-b border-border bg-terminal-header px-4 py-2.5">
          <span className="font-mono text-xs text-muted-foreground">cwd: {repoRootPath}</span>
        </div>
        <div
          ref={containerRef}
          className="h-[30rem] w-full bg-terminal-bg p-3 text-terminal-fg"
        />
      </Card>
    </div>
  );
}
