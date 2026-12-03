import { useState, useEffect } from 'react';
import { Download, X, Share, PlusSquare, Smartphone, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const DISMISS_KEY = 'spitPwaInstallDismissedAt';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const PwaInstallPrompt = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [isIos, setIsIos] = useState(false);
    const [isStandalone, setIsStandalone] = useState(false);
    const [showBanner, setShowBanner] = useState(false);
    const [showIosGuide, setShowIosGuide] = useState(false);
    const [installedToast, setInstalledToast] = useState(false);

    useEffect(() => {
        const standalone =
            window.matchMedia?.('(display-mode: standalone)').matches ||
            window.navigator.standalone === true;
        setIsStandalone(standalone);
        if (standalone) return;

        const ua = window.navigator.userAgent || '';
        const iosDevice = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
        const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
        setIsIos(iosDevice);

        const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
        const recentlyDismissed = dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS;

        // Show iOS Safari install banner automatically on iPhone/iPad if not recently dismissed
        if (iosDevice && !recentlyDismissed) {
            setShowBanner(true);
        }

        // Capture Android / Chrome / Edge native install event
        const handleBeforeInstall = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            if (!recentlyDismissed) {
                setShowBanner(true);
            }
        };

        const handleAppInstalled = () => {
            setDeferredPrompt(null);
            setShowBanner(false);
            setShowIosGuide(false);
            setIsStandalone(true);
            setInstalledToast(true);
            setTimeout(() => setInstalledToast(false), 3500);
        };

        // Allow manual trigger from menu button (custom event)
        const handleManualOpen = () => {
            if (standalone) return;
            if (iosDevice) {
                setShowIosGuide(true);
            } else {
                setShowBanner(true);
            }
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstall);
        window.addEventListener('appinstalled', handleAppInstalled);
        window.addEventListener('spit:open-install-prompt', handleManualOpen);

        // Keep iOS info available even on non-Safari iOS browsers
        if (iosDevice && !isSafari && !recentlyDismissed) {
            setShowBanner(true);
        }

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
            window.removeEventListener('appinstalled', handleAppInstalled);
            window.removeEventListener('spit:open-install-prompt', handleManualOpen);
        };
    }, []);

    const handleInstallClick = async () => {
        if (isIos) {
            setShowIosGuide(true);
            return;
        }
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice?.outcome === 'accepted') {
                setShowBanner(false);
            }
            setDeferredPrompt(null);
        } else {
            // Fallback instructions if browser didn't fire beforeinstallprompt yet
            setShowIosGuide(true);
        }
    };

    const handleDismiss = () => {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
        setShowBanner(false);
    };

    if (isStandalone && !installedToast) return null;

    return (
        <>
            {/* Floating Bottom Install Pill (above mobile bottom nav safely) */}
            <AnimatePresence>
                {showBanner && !isStandalone && (
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 24 }}
                        className="fixed left-3 right-3 sm:left-auto sm:right-5 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-5 z-[85] sm:w-[360px]"
                    >
                        <div className="bg-[#0b1226]/95 backdrop-blur-2xl border border-cyan-400/30 rounded-2xl p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.75)] flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-slate-900 border border-white/15 flex items-center justify-center shrink-0 overflow-hidden shadow-md">
                                <img src="/icons/icon-192.png" alt="SP IT" className="w-9 h-9 object-contain" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-xs font-black text-white tracking-tight truncate">
                                    Install SP IT App
                                </h4>
                                <p className="text-[11px] text-slate-400 leading-snug">
                                    {isIos ? 'Add to iPhone Home Screen' : 'Fast full-screen mobile app'}
                                </p>
                            </div>
                            <button
                                onClick={handleInstallClick}
                                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shrink-0 min-h-[38px]"
                            >
                                <Download size={14} />
                                <span>Install</span>
                            </button>
                            <button
                                onClick={handleDismiss}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                                aria-label="Dismiss install banner"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* iOS / Manual Browser Install Guide Modal */}
            <AnimatePresence>
                {showIosGuide && (
                    <div
                        className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-xl flex items-end sm:items-center justify-center p-3 sm:p-5"
                        onClick={() => setShowIosGuide(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 30, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 30, scale: 0.96 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-[#0b1226] border border-white/20 rounded-3xl w-full max-w-md p-6 space-y-5 shadow-2xl pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-11 h-11 rounded-2xl bg-slate-900 border border-white/15 flex items-center justify-center overflow-hidden">
                                        <img src="/icons/apple-touch-icon.png" alt="SP IT" className="w-10 h-10 object-contain" />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-black text-white">Install SP IT Mobile App</h3>
                                        <p className="text-[11px] text-slate-400">
                                            {isIos ? 'iPhone / iPad (Safari)' : 'Android / Mobile Browser'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowIosGuide(false)}
                                    className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {isIos ? (
                                <div className="space-y-3 text-xs text-slate-200">
                                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-300 flex items-center justify-center font-black shrink-0">1</div>
                                        <div>
                                            <p className="font-bold text-white flex items-center gap-1.5">
                                                Tap the Share button <Share size={14} className="text-cyan-400 inline" />
                                            </p>
                                            <p className="text-slate-400 mt-0.5">Open this page in Safari and tap the Share icon at the bottom bar.</p>
                                        </div>
                                    </div>
                                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-black shrink-0">2</div>
                                        <div>
                                            <p className="font-bold text-white flex items-center gap-1.5">
                                                Select "Add to Home Screen" <PlusSquare size={14} className="text-indigo-400 inline" />
                                            </p>
                                            <p className="text-slate-400 mt-0.5">Scroll down in the Share menu and tap Add to Home Screen.</p>
                                        </div>
                                    </div>
                                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-black shrink-0">3</div>
                                        <div>
                                            <p className="font-bold text-white">Tap "Add" on Top Right</p>
                                            <p className="text-slate-400 mt-0.5">SP IT will appear on your Home Screen and run full-screen like a native app.</p>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3 text-xs text-slate-200">
                                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                                        <Smartphone size={18} className="text-cyan-400 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-white">Install from Browser Menu (⋮)</p>
                                            <p className="text-slate-400 mt-1">
                                                In Chrome or Edge on Android, tap the <strong>3-dot menu (⋮)</strong> at the top right and select <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <button
                                onClick={() => setShowIosGuide(false)}
                                className="w-full glass-button py-3 text-xs font-black uppercase tracking-wider"
                            >
                                Got It
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Installed Confirmation Toast */}
            <AnimatePresence>
                {installedToast && (
                    <motion.div
                        initial={{ opacity: 0, y: -15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -15 }}
                        className="fixed top-5 right-5 z-[95] px-4 py-3 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 backdrop-blur-xl text-emerald-300 text-xs font-bold flex items-center gap-2 shadow-xl"
                    >
                        <CheckCircle2 size={16} />
                        <span>SP IT App installed on your device!</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default PwaInstallPrompt;
