import { CheckCircle2, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info';
}

interface ToastBarProps {
  toast: ToastMessage | null;
}

export function ToastBar({ toast }: ToastBarProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 fluent-enter pointer-events-none"
    >
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1F242C] dark:bg-[#F1F5F9] text-white dark:text-[#14181F] shadow-lg text-[13px] font-medium border border-white/10 dark:border-black/10">
        {toast.tone === 'info' ? (
          <Info className="w-4 h-4 text-[#60CDFF] dark:text-[#0067C0] shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2
            className="w-4 h-4 text-[#6CCB5F] dark:text-[#0F7B0F] shrink-0"
            aria-hidden="true"
          />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
