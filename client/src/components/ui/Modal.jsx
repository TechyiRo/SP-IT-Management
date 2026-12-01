import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const maxWidthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl',
};

const Modal = ({ isOpen, onClose, title, children, size = 'lg' }) => {
    // Close on Escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const sizeClass = maxWidthMap[size] || 'max-w-lg';

    return (
        <AnimatePresence>
            <div 
                className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
                onClick={onClose}
            >
                {/* Frosted Backdrop */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="fixed inset-0 bg-black/75 backdrop-blur-md"
                />

                {/* Modal Container */}
                <motion.div
                    initial={{ scale: 0.95, opacity: 0, y: 15 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.95, opacity: 0, y: 15 }}
                    transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}
                    onClick={e => e.stopPropagation()}
                    className={`bg-[#0c1224] w-full ${sizeClass} relative flex flex-col rounded-2xl sm:rounded-3xl border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden z-10 my-auto`}
                    style={{ 
                        maxHeight: 'min(90dvh, 90vh)',
                        width: 'min(94vw, 100%)' 
                    }}
                >
                    {/* Sticky Modal Header */}
                    <div className="flex justify-between items-center p-4 sm:p-5 border-b border-white/[0.08] shrink-0 bg-white/[0.02]">
                        <h2 className="text-base sm:text-lg font-black bg-clip-text text-transparent bg-gradient-to-r from-white via-indigo-200 to-cyan-300 tracking-tight pr-3 truncate">
                            {title}
                        </h2>
                        {/* 44x44px accessible touch target */}
                        <button 
                            onClick={onClose} 
                            className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/10 active:scale-95 border border-white/10 transition-colors text-slate-400 hover:text-white shrink-0"
                            title="Close modal (Esc)"
                            aria-label="Close modal"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Internal Scrolling Body */}
                    <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 overscroll-contain">
                        {children}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};

export default Modal;
