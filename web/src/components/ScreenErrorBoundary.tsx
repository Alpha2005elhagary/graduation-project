import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Language } from "../types";
import { TRANSLATIONS } from "../i18n";

interface ScreenErrorBoundaryProps {
  lang: Language;
  children: React.ReactNode;
  onRecover?: () => void;
}

interface ScreenErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ScreenErrorBoundary extends React.Component<
  ScreenErrorBoundaryProps,
  ScreenErrorBoundaryState
> {
  constructor(props: ScreenErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: "",
    };
  }

  static getDerivedStateFromError(error: Error): ScreenErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("ScreenErrorBoundary caught error:", error, info);
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: "" });
    this.props.onRecover?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const t = TRANSLATIONS[this.props.lang];
    return (
      <div
        role="alert"
        className="max-w-lg mx-auto my-12 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#182235] p-6 sm:p-8 shadow-sm text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {t.errorBoundary.title}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {t.errorBoundary.description}
          </p>
        </div>
        {this.state.errorMessage && (
          <p className="text-xs text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-xl px-3 py-2 break-words">
            {this.state.errorMessage}
          </p>
        )}
        <button
          type="button"
          onClick={this.handleRecover}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t.errorBoundary.recoverBtn}</span>
        </button>
      </div>
    );
  }
}
