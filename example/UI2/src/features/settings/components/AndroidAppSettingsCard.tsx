import React, { useState, useEffect, useCallback } from 'react';
import { Smartphone, RefreshCw, CheckCircle2, AlertTriangle, Download, ShieldCheck, ShieldAlert, Sparkles, ExternalLink } from 'lucide-react';
import { AndroidBridgeService, UpdateCheckData } from '../../../services/AndroidBridgeService';

export default function AndroidAppSettingsCard() {
  // 1. Environment Detection:
  // Check if running inside our Android app using:
  // const isAndroidApp = navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
  const [isAndroidApp, setIsAndroidApp] = useState(() => {
    if (typeof window === 'undefined') return false;
    return navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
  });

  const [appVersion, setAppVersion] = useState('1.0.0');
  const [appVersionCode, setAppVersionCode] = useState<string | number>(1);
  const [hasPermission, setHasPermission] = useState(true);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckData | null>(null);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);

  // Sync app info and permissions from native bridge
  const refreshStatus = useCallback(() => {
    if (typeof window === 'undefined') return;
    const inApp = navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
    setIsAndroidApp(inApp);

    if (inApp) {
      setAppVersion(AndroidBridgeService.getAppVersion());
      setAppVersionCode(AndroidBridgeService.getAppVersionCode());
      setHasPermission(AndroidBridgeService.hasInstallPermission());
    }
  }, []);

  useEffect(() => {
    refreshStatus();

    // Re-check permissions when window regains focus (e.g. after returning from Android Settings)
    window.addEventListener('focus', refreshStatus);
    return () => {
      window.removeEventListener('focus', refreshStatus);
    };
  }, [refreshStatus]);

  // Listen for native update check results
  useEffect(() => {
    if (!isAndroidApp) return;

    // Define window.onUpdateCheckResult as required by Android Native code
    const prevHandler = window.onUpdateCheckResult;
    window.onUpdateCheckResult = function (data: any) {
      setCheckingUpdate(false);
      let parsed: UpdateCheckData;
      if (typeof data === 'string') {
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = { hasUpdate: false, latestVersion: appVersion, currentVersion: appVersion };
        }
      } else {
        parsed = data;
      }

      setUpdateResult(parsed);
      if (parsed.hasUpdate) {
        setCheckMessage(`Update Available: v${parsed.latestVersion}`);
      } else {
        setCheckMessage('App is up to date!');
      }

      if (prevHandler) {
        try { prevHandler(data); } catch (_) {}
      }
    };

    return () => {
      window.onUpdateCheckResult = prevHandler;
    };
  }, [isAndroidApp, appVersion]);

  // If FALSE, do not render this section
  if (!isAndroidApp) {
    return null;
  }

  const handleGrantPermission = () => {
    AndroidBridgeService.requestInstallPermission();
    // Prompt check again shortly after returning
    setTimeout(() => {
      setHasPermission(AndroidBridgeService.hasInstallPermission());
    }, 1500);
  };

  const handleCheckForUpdates = () => {
    setCheckingUpdate(true);
    setCheckMessage(null);
    setUpdateResult(null);

    // Call window.AndroidBridge.checkForUpdates()
    AndroidBridgeService.checkForUpdates();

    // Safety timeout in case native code takes longer or is simulated
    setTimeout(() => {
      setCheckingUpdate((loading) => {
        if (loading) {
          if (!updateResult) {
            setCheckMessage('App is up to date!');
          }
          return false;
        }
        return false;
      });
    }, 4000);
  };

  return (
    <div className="mx-4 my-3 bg-gradient-to-br from-emerald-950/30 via-[var(--bg-card)] to-zinc-900/40 border border-emerald-500/25 rounded-2xl p-4.5 text-left relative overflow-hidden shadow-lg shadow-emerald-950/20">
      {/* Background Ambient Glow */}
      <div className="absolute top-0 right-0 w-36 h-36 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 shadow-inner">
            <Smartphone size={22} className="stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                Indogram Android App
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Official
              </span>
            </div>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 font-medium">
              Native Hardware & MTProto Client
            </p>
          </div>
        </div>
      </div>

      {/* App Information & Version Grid */}
      <div className="grid grid-cols-2 gap-2 mb-3.5">
        <div className="bg-[var(--border-color)]/10 border border-[var(--border-color)]/20 rounded-xl p-2.5 flex flex-col justify-center">
          <span className="text-[10.5px] uppercase font-bold text-[var(--text-secondary)] tracking-wider">
            Current Version
          </span>
          <span className="text-[14px] font-mono font-bold text-[var(--text-primary)] mt-0.5">
            v{appVersion}
          </span>
        </div>

        <div className="bg-[var(--border-color)]/10 border border-[var(--border-color)]/20 rounded-xl p-2.5 flex flex-col justify-center">
          <span className="text-[10.5px] uppercase font-bold text-[var(--text-secondary)] tracking-wider">
            Build Code
          </span>
          <span className="text-[14px] font-mono font-bold text-[var(--text-primary)] mt-0.5">
            #{appVersionCode}
          </span>
        </div>
      </div>

      {/* Unknown Sources / Install Permission Notice */}
      {!hasPermission ? (
        <div className="mb-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={18} className="text-amber-400 shrink-0" />
            <div className="min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Permission Required for Updates
              </span>
              <p className="text-[11.5px] text-[var(--text-secondary)] mt-1 leading-tight">
                Allow installing updates directly from within IndoGram.
              </p>
            </div>
          </div>
          <button
            onClick={handleGrantPermission}
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-black font-extrabold text-[11px] rounded-lg shadow transition-all cursor-pointer shrink-0 self-start sm:self-center"
          >
            Grant Permission
          </button>
        </div>
      ) : (
        <div className="mb-3.5 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2">
          <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
          <span className="text-[11.5px] font-medium text-emerald-300">
            Installation permission granted for seamless in-app updates.
          </span>
        </div>
      )}

      {/* Update Check Status Badge / Result Card */}
      {checkMessage && (
        <div className={`mb-3.5 p-3 rounded-xl border flex flex-col gap-2 ${
          updateResult?.hasUpdate 
            ? 'bg-blue-500/10 border-blue-500/30 text-blue-200' 
            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[12.5px]">
              {updateResult?.hasUpdate ? (
                <>
                  <Sparkles size={16} className="text-blue-400 shrink-0 animate-pulse" />
                  <span>Update Available: v{updateResult.latestVersion}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>App is up to date!</span>
                </>
              )}
            </div>

            {updateResult?.hasUpdate && (
              <span className="text-[10.5px] font-extrabold bg-blue-500/20 px-2 py-0.5 rounded-full border border-blue-500/40 text-blue-300 uppercase">
                New Release
              </span>
            )}
          </div>

          {updateResult?.hasUpdate && updateResult.releaseNotes && (
            <div className="mt-1 pt-2 border-t border-blue-500/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300/80 block mb-1">
                Changelog
              </span>
              <p className="text-[12px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line bg-black/20 p-2.5 rounded-lg border border-blue-500/10">
                {updateResult.releaseNotes}
              </p>
              <p className="text-[11px] text-blue-300/90 mt-2 font-medium flex items-center gap-1">
                <span>Native Android updater popup will automatically trigger!</span>
              </p>
            </div>
          )}
        </div>
      )}

      {/* Action Button: Check for Updates */}
      <button
        onClick={handleCheckForUpdates}
        disabled={checkingUpdate}
        className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] disabled:opacity-60 text-white font-bold text-[13px] rounded-xl shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
      >
        <RefreshCw size={16} className={checkingUpdate ? 'animate-spin' : ''} />
        <span>{checkingUpdate ? 'Checking for updates...' : 'Check for Updates'}</span>
      </button>
    </div>
  );
}
