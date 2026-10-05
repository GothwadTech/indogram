import React, { useState, useEffect, useCallback } from 'react';
import { Smartphone, RefreshCw, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';
import { AndroidBridgeService, UpdateCheckData } from '../../../services/AndroidBridgeService';

export default function AndroidAppSettingsCard() {
  // 1. Environment Detection:
  // Check if running inside our Android app using:
  // const isAndroidApp = navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
  const checkIsAndroidApp = () => {
    if (typeof window === 'undefined') return false;
    return navigator.userAgent.includes("IndoGramAndroid") || (typeof window.AndroidBridge !== "undefined");
  };

  const [isAndroidApp, setIsAndroidApp] = useState(checkIsAndroidApp);
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [appVersionCode, setAppVersionCode] = useState<string | number>(1);
  const [hasPermission, setHasPermission] = useState(true);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckData | null>(null);

  // Sync app info and permissions from native bridge
  const refreshStatus = useCallback(() => {
    if (typeof window === 'undefined') return;
    const inApp = checkIsAndroidApp();
    setIsAndroidApp(inApp);

    if (inApp) {
      if (typeof window.AndroidBridge !== 'undefined') {
        try {
          if (typeof window.AndroidBridge.getAppVersion === 'function') {
            setAppVersion(String(window.AndroidBridge.getAppVersion() || '1.0.0'));
          }
          if (typeof window.AndroidBridge.getAppVersionCode === 'function') {
            setAppVersionCode(window.AndroidBridge.getAppVersionCode() || 1);
          }
          if (typeof window.AndroidBridge.hasInstallPermission === 'function') {
            setHasPermission(Boolean(window.AndroidBridge.hasInstallPermission()));
          }
        } catch (e) {
          console.warn('[AndroidBridge] Error reading bridge status:', e);
        }
      } else {
        setAppVersion(AndroidBridgeService.getAppVersion());
        setAppVersionCode(AndroidBridgeService.getAppVersionCode());
        setHasPermission(AndroidBridgeService.hasInstallPermission());
      }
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

  // Listen for native response by defining window.onUpdateCheckResult
  useEffect(() => {
    // Define window.onUpdateCheckResult
    window.onUpdateCheckResult = function (data: any) {
      setCheckingUpdate(false);
      let parsed: UpdateCheckData;
      if (typeof data === 'string') {
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = {
            hasUpdate: false,
            latestVersion: appVersion,
            currentVersion: appVersion
          };
        }
      } else {
        parsed = data || {
          hasUpdate: false,
          latestVersion: appVersion,
          currentVersion: appVersion
        };
      }

      setUpdateResult(parsed);
    };

    return () => {
      // Keep handler safe
    };
  }, [appVersion]);

  // If FALSE, do not render this section
  if (!isAndroidApp) {
    return null;
  }

  const handleGrantPermission = () => {
    if (typeof window !== 'undefined' && typeof window.AndroidBridge !== 'undefined' && typeof window.AndroidBridge.requestInstallPermission === 'function') {
      try {
        window.AndroidBridge.requestInstallPermission();
      } catch (e) {
        console.warn('requestInstallPermission error:', e);
      }
    } else {
      AndroidBridgeService.requestInstallPermission();
    }

    setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.AndroidBridge !== 'undefined' && typeof window.AndroidBridge.hasInstallPermission === 'function') {
        setHasPermission(Boolean(window.AndroidBridge.hasInstallPermission()));
      }
    }, 1500);
  };

  const handleCheckForUpdates = () => {
    setCheckingUpdate(true);
    setUpdateResult(null);

    // When clicked, call window.AndroidBridge.checkForUpdates()
    if (typeof window !== 'undefined' && typeof window.AndroidBridge !== 'undefined' && typeof window.AndroidBridge.checkForUpdates === 'function') {
      try {
        window.AndroidBridge.checkForUpdates();
      } catch (e) {
        console.warn('checkForUpdates error:', e);
      }
    } else {
      AndroidBridgeService.checkForUpdates();
    }

    // Safety timeout in case native code takes time
    setTimeout(() => {
      setCheckingUpdate((loading) => {
        if (loading) {
          return false;
        }
        return false;
      });
    }, 5000);
  };

  return (
    <div className="w-full flex flex-col mb-2">
      {/* Section Header */}
      <div className="px-4 pt-3 pb-1">
        <h3 className="text-[11px] font-black text-[#0494f4] uppercase tracking-wider select-none">
          Android App Settings & Updates
        </h3>
      </div>

      {/* Dedicated Card: Indogram Android App */}
      <div className="mx-4 my-1.5 bg-gradient-to-br from-emerald-950/30 via-[var(--bg-card)] to-zinc-900/40 border border-emerald-500/25 rounded-2xl p-4.5 text-left relative overflow-hidden shadow-lg shadow-emerald-950/20">
        {/* Background Ambient Glow */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

        {/* Card Header */}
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

        {/* App Information & Version Display */}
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
              Version Code
            </span>
            <span className="text-[14px] font-mono font-bold text-[var(--text-primary)] mt-0.5">
              {appVersionCode}
            </span>
          </div>
        </div>

        {/* Unknown Sources Permission */}
        {!hasPermission && (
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
        )}

        {/* Update Check Result Status */}
        {updateResult !== null && (
          <div className={`mb-3.5 p-3 rounded-xl border flex flex-col gap-2 ${
            updateResult.hasUpdate 
              ? 'bg-blue-500/10 border-blue-500/30 text-blue-200' 
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[12.5px]">
                {updateResult.hasUpdate ? (
                  <>
                    <Sparkles size={16} className="text-blue-400 shrink-0 animate-pulse" />
                    {/* Badge: Update Available: v + data.latestVersion */}
                    <span className="px-2 py-0.5 rounded-md bg-blue-500/25 border border-blue-500/40 text-blue-300 text-[11.5px] font-bold">
                      Update Available: v{updateResult.latestVersion}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                    {/* Green badge: App is up to date! */}
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11.5px] font-bold">
                      App is up to date!
                    </span>
                  </>
                )}
              </div>
            </div>

            {updateResult.hasUpdate && (
              <div className="mt-1 pt-2 border-t border-blue-500/20">
                {updateResult.releaseNotes && (
                  <>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300/80 block mb-1">
                      Changelog
                    </span>
                    <p className="text-[12px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line bg-black/20 p-2.5 rounded-lg border border-blue-500/10">
                      {updateResult.releaseNotes}
                    </p>
                  </>
                )}
                <p className="text-[11px] text-blue-300 mt-2 font-medium">
                  Native Android updater popup will automatically trigger!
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
    </div>
  );
}
