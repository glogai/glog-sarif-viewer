import * as React from "react";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { WifiOff, Download, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { PUBLIC_REPO_URL } from "@/lib/repoLink";

// GitHub's mark (octicon mark-github), inlined because this lucide version ships no brand icons.
const GitHubMark = ({ size = 16 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

type GlobalHeaderProps = {
  isInstalled: boolean;
  /** The browser offers an install prompt (see useAppStatus). */
  canInstall: boolean;
  onInstallClick: () => void;
  isOffline: boolean;
  /** The list collapse button; the phone layout has no side-by-side list to collapse. */
  showListToggle?: boolean;
  /** Controls at the right end of the bar (the export menu). */
  actions?: React.ReactNode;
  className?: string;
};

// The Glog.AI platform's header bar: blue to cyan gradient, the G tile at h-10, white title that
// drops below sm so only the logo shows.
const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  isInstalled,
  canInstall,
  onInstallClick,
  isOffline,
  showListToggle = true,
  actions,
  className
}) => {
  return (
    <header className={cn("w-full shrink-0 h-14 z-50 shadow-md bg-linear-to-r from-primary via-primary to-accent", className)}>
      <div className="flex h-full min-w-0 items-center justify-between px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          {showListToggle && <SidebarTrigger className="text-white hover:bg-white/15 hover:text-white" />}
          <img src={`${import.meta.env.BASE_URL}Glog-tile.png`} alt="Glog.AI" className="h-10 w-auto shrink-0 rounded-sm" />
          {/* Below sm only the logo shows; the h1 stays for screen readers. Plain white text:
              white/80 is 3.6:1 on the primary blue, white is 4.8:1. */}
          <div className="min-w-0">
            <h1 className="sr-only sm:not-sr-only text-xl font-bold text-white tracking-tight leading-tight">SARIF Viewer</h1>
            <p className="hidden sm:block text-xs text-white font-medium">Glog.AI · Makes your software secure</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* The source is the proof of the "never uploaded" promise; reachable from every
              state of the app, quiet so it never competes with the primary controls. */}
          <a
            href={PUBLIC_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="View source on GitHub"
            aria-label="View source on GitHub"
            className="flex items-center justify-center rounded-md p-1.5 text-white hover:bg-white/15"
          >
            <GitHubMark size={16} />
          </a>

          {isInstalled ? (
            <span className="flex items-center gap-1 px-2 py-1 text-xs font-medium bg-white/90 text-foreground rounded-full">
              <Check aria-hidden size={14} />
              Installed App
            </span>
          ) : canInstall ? (
            <Button variant="secondary" size="sm" className="flex items-center gap-1 text-xs" onClick={onInstallClick}>
              <Download aria-hidden size={14} />
              Install App
            </Button>
          ) : null}

          {actions}

          {/* Online is the normal state; only say something when it is not. */}
          {isOffline && (
            <span role="status" className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-900"
              title="Working offline">
              <WifiOff aria-hidden size={14} />
              Offline
            </span>
          )}
        </div>
      </div>
    </header>
  );
};

export default GlobalHeader;
