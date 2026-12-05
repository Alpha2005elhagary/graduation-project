import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  ListChecks,
  Sparkles,
  X,
} from "lucide-react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import { Language, ProgressAnalysisReport } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";

interface ProgressReportViewProps {
  lang: Language;
  userName: string;
  report: ProgressAnalysisReport;
  onClose: () => void;
}

function addImageFitToPdfPage(
  pdf: jsPDF,
  dataUrl: string,
  imgWidthPx: number,
  imgHeightPx: number
) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const ratio = Math.min(maxWidth / imgWidthPx, maxHeight / imgHeightPx);
  const drawWidth = imgWidthPx * ratio;
  const drawHeight = imgHeightPx * ratio;
  const x = margin + (maxWidth - drawWidth) / 2;
  const y = margin;

  pdf.addImage(dataUrl, "PNG", x, y, drawWidth, drawHeight);
}

async function renderNodeToPngWithSize(
  node: HTMLDivElement
): Promise<{ dataUrl: string; width: number; height: number }> {
  const dataUrl = await toPng(node, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#FFFFFF",
  });

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = dataUrl;
  });

  return { dataUrl, width: img.width, height: img.height };
}

export const ProgressReportView: React.FC<ProgressReportViewProps> = ({
  lang,
  userName,
  report,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === "ar";
  const page1Ref = useRef<HTMLDivElement | null>(null);
  const page2Ref = useRef<HTMLDivElement | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfFilename, setPdfFilename] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleDownloadPdf = async () => {
    const p1 = page1Ref.current;
    const p2 = page2Ref.current;
    if (!p1 || !p2 || exportingPdf) return;
    setExportingPdf(true);
    setPdfError(null);

    try {
      const [img1, img2] = await Promise.all([
        renderNodeToPngWithSize(p1),
        renderNodeToPngWithSize(p2),
      ]);

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      // PDF Page 1: Executive Summary & Habit Breakdown
      addImageFitToPdfPage(pdf, img1.dataUrl, img1.width, img1.height);

      // PDF Page 2: Visual Progress Analytics Charts
      pdf.addPage();
      addImageFitToPdfPage(pdf, img2.dataUrl, img2.width, img2.height);

      const todayStr = new Date().toISOString().slice(0, 10);
      const filename = `ma3ak-progress-analysis-${report.rangeDays}d-${todayStr}.pdf`;
      pdf.save(filename);
      setPdfFilename(filename);
      window.setTimeout(() => setPdfFilename(null), 5000);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : isAr
          ? "تعذر إنشاء ملف PDF."
          : "Failed to generate PDF."
      );
    } finally {
      setExportingPdf(false);
    }
  };

  // Precompute SVG geometry for Chart 2 (Daily Consistency % and Mood 1..10)
  const trendPoints = report.dailyTrend;
  const svgWidth = 640;
  const svgHeight = 200;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const xForIndex = (idx: number) =>
    trendPoints.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (trendPoints.length - 1)) * plotW;

  const yForPercent = (pct: number) =>
    padTop + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const yForMood = (mood: number) =>
    padTop + plotH - (Math.max(1, Math.min(10, mood)) / 10) * plotH;

  const consistencyPolyline = trendPoints
    .map((pt, i) => `${xForIndex(i).toFixed(1)},${yForPercent(pt.consistencyPercent).toFixed(1)}`)
    .join(" ");

  const moodPolyline = trendPoints
    .map((pt, i) => `${xForIndex(i).toFixed(1)},${yForMood(pt.avgMood).toFixed(1)}`)
    .join(" ");

  const areaPolygon =
    trendPoints.length > 0
      ? `${xForIndex(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ${consistencyPolyline} ${xForIndex(
          trendPoints.length - 1
        ).toFixed(1)},${(padTop + plotH).toFixed(1)}`
      : "";

  const labelStep = Math.max(1, Math.ceil(trendPoints.length / 7));

  return (
    <div className="space-y-6 pt-4 border-t border-slate-100 dark:border-slate-800">
      {/* Top Action Bar for the In-App Report */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#3B82F6] shrink-0" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            {t.settings.reportTitle}
          </span>
          <span className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {report.aiGenerated
                ? t.settings.reportAiBadge
                : t.settings.reportLocalBadge}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={exportingPdf}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {exportingPdf
                ? t.settings.exportingPdfBtn
                : t.settings.downloadPdfBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.settings.reportCloseBtn}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t.settings.reportCloseBtn}</span>
          </button>
        </div>
      </div>

      {pdfFilename && (
        <div
          role="status"
          className="text-xs font-semibold text-[#14B8A6] flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {t.settings.pdfDownloadedPrefix} {pdfFilename}
          </span>
        </div>
      )}

      {pdfError && (
        <div
          role="alert"
          className="text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          {pdfError}
        </div>
      )}

      {/* ==================== PAGE 1: SUMMARY & RECOMMENDATIONS ==================== */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>{t.settings.reportPage1Label}</span>
        </div>

        <div
          ref={page1Ref}
          dir={isAr ? "rtl" : "ltr"}
          style={{
            backgroundColor: "#FFFFFF",
            color: "#0F172A",
            borderColor: "#E2E8F0",
          }}
          className="rounded-2xl border p-6 sm:p-7 space-y-6 shadow-xs"
        >
          {/* Report Header with Fixed PDF Title */}
          <div
            style={{ borderColor: "#E2E8F0" }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b"
          >
            <div className="space-y-1">
              <div
                style={{ color: "#0D9488" }}
                className="text-xs font-bold tracking-wide"
              >
                MA3AK | معاك · {userName}
              </div>
              <h3
                style={{ color: "#0F172A" }}
                className="text-xl font-extrabold leading-snug"
              >
                {report.headline}
              </h3>
            </div>

            <div
              style={{ color: "#64748B" }}
              className="text-xs space-y-0.5 tabular-nums shrink-0"
            >
              <div>
                {t.settings.reportWindowLabel} {report.rangeDays}{" "}
                {isAr ? "يوم" : "days"}
              </div>
              <div>
                {t.settings.reportGeneratedAt} {report.generatedAt}
              </div>
            </div>
          </div>

          {/* Executive Summary */}
          <div
            style={{
              backgroundColor: "#F8FAFC",
              borderColor: "#E2E8F0",
            }}
            className="rounded-xl border p-4 sm:p-5 space-y-1.5"
          >
            <div
              style={{ color: "#3B82F6" }}
              className="text-xs font-bold uppercase tracking-wide"
            >
              {t.settings.reportOverallSummary}
            </div>
            <p
              style={{ color: "#1E293B" }}
              className="text-sm leading-relaxed font-medium"
            >
              {report.overallSummary}
            </p>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              style={{ backgroundColor: "#F0FDF9", borderColor: "#CCFBF1" }}
              className="rounded-xl border p-3.5"
            >
              <div style={{ color: "#0F766E" }} className="text-xs font-semibold">
                {t.settings.reportMetricsConsistency}
              </div>
              <div
                style={{ color: "#0F172A" }}
                className="text-xl font-extrabold mt-1 tabular-nums"
              >
                {report.metrics.avgConsistency}%
              </div>
            </div>

            <div
              style={{ backgroundColor: "#EFF6FF", borderColor: "#DBEAFE" }}
              className="rounded-xl border p-3.5"
            >
              <div style={{ color: "#1D4ED8" }} className="text-xs font-semibold">
                {t.settings.reportMetricsBestStreak}
              </div>
              <div
                style={{ color: "#0F172A" }}
                className="text-xl font-extrabold mt-1 tabular-nums"
              >
                {formatStreakDays(report.metrics.bestStreak, lang)}
              </div>
            </div>

            <div
              style={{ backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }}
              className="rounded-xl border p-3.5"
            >
              <div style={{ color: "#475569" }} className="text-xs font-semibold">
                {t.settings.reportMetricsFocus}
              </div>
              <div
                style={{ color: "#0F172A" }}
                className="text-xl font-extrabold mt-1 tabular-nums"
              >
                {report.metrics.totalFocusMinutes} {t.tasks.minutes}
              </div>
            </div>

            <div
              style={{ backgroundColor: "#FFFBEB", borderColor: "#FEF3C7" }}
              className="rounded-xl border p-3.5"
            >
              <div style={{ color: "#B45309" }} className="text-xs font-semibold">
                {t.settings.reportMetricsMood}
              </div>
              <div
                style={{ color: "#0F172A" }}
                className="text-xl font-extrabold mt-1 tabular-nums"
              >
                {report.metrics.avgMood !== null
                  ? `${report.metrics.avgMood}/10`
                  : "—"}
              </div>
            </div>
          </div>

          {/* Habit Breakdown Rows */}
          {report.habitBreakdowns.length > 0 && (
            <div className="space-y-2.5">
              <h4 style={{ color: "#0F172A" }} className="text-sm font-bold">
                {t.settings.reportHabitsBreakdown}
              </h4>
              <div
                style={{ borderColor: "#E2E8F0" }}
                className="divide-y border-y"
              >
                {report.habitBreakdowns.map((hb) => (
                  <div
                    key={hb.id}
                    style={{ borderColor: "#F1F5F9" }}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <span style={{ color: "#0F172A" }}>{hb.name}</span>
                      <span style={{ color: "#94A3B8" }}>·</span>
                      <span style={{ color: "#0D9488" }}>
                        {t.habits.categories[hb.category]}
                      </span>
                    </div>
                    <div
                      style={{ color: "#475569" }}
                      className="flex flex-wrap items-center gap-3 tabular-nums"
                    >
                      <span>
                        {t.dashboard.trendsCurrent}:{" "}
                        <strong style={{ color: "#0F172A" }}>
                          {formatStreakDays(hb.streakDays, lang)}
                        </strong>
                      </span>
                      <span>
                        {t.dashboard.trendsConsistency}:{" "}
                        <strong style={{ color: "#0D9488" }}>
                          {hb.consistencyPercent}%
                        </strong>
                      </span>
                      <span>
                        {t.dashboard.goalLabel}:{" "}
                        <strong style={{ color: "#0F172A" }}>
                          {hb.goalPercent}%
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strengths, Watchouts, Action Plan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              style={{ backgroundColor: "#F0FDF9", borderColor: "#CCFBF1" }}
              className="rounded-xl border p-4 space-y-2"
            >
              <div
                style={{ color: "#0F766E" }}
                className="flex items-center gap-1.5 text-xs font-bold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.settings.reportStrengths}</span>
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                {report.strengths.map((item, idx) => (
                  <li
                    key={idx}
                    style={{ color: "#1E293B" }}
                    className="flex items-start gap-2"
                  >
                    <span style={{ color: "#14B8A6" }} className="font-bold">
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              style={{ backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }}
              className="rounded-xl border p-4 space-y-2"
            >
              <div
                style={{ color: "#B45309" }}
                className="flex items-center gap-1.5 text-xs font-bold"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t.settings.reportWatchouts}</span>
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                {report.watchouts.map((item, idx) => (
                  <li
                    key={idx}
                    style={{ color: "#1E293B" }}
                    className="flex items-start gap-2"
                  >
                    <span style={{ color: "#D97706" }} className="font-bold">
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div
            style={{ backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }}
            className="rounded-xl border p-4 space-y-2"
          >
            <div
              style={{ color: "#1D4ED8" }}
              className="flex items-center gap-1.5 text-xs font-bold"
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              <span>{t.settings.reportActionPlan}</span>
            </div>
            <ol className="space-y-1.5 text-xs leading-relaxed">
              {report.actionPlan.map((step, idx) => (
                <li
                  key={idx}
                  style={{ color: "#1E293B" }}
                  className="flex items-start gap-2 font-medium"
                >
                  <span
                    style={{ color: "#2563EB" }}
                    className="font-bold tabular-nums"
                  >
                    {idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {/* ==================== PAGE 2: VISUAL PROGRESS ANALYTICS CHARTS ==================== */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-[#14B8A6]" />
          <span>{t.settings.reportPage2Label}</span>
        </div>

        <div
          ref={page2Ref}
          dir={isAr ? "rtl" : "ltr"}
          style={{
            backgroundColor: "#FFFFFF",
            color: "#0F172A",
            borderColor: "#E2E8F0",
          }}
          className="rounded-2xl border p-6 sm:p-7 space-y-6 shadow-xs"
        >
          {/* Page 2 Header */}
          <div
            style={{ borderColor: "#E2E8F0" }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b"
          >
            <div className="space-y-1">
              <div
                style={{ color: "#0D9488" }}
                className="text-xs font-bold tracking-wide"
              >
                MA3AK | معاك · {report.headline}
              </div>
              <h3
                style={{ color: "#0F172A" }}
                className="text-lg sm:text-xl font-extrabold leading-snug"
              >
                {t.settings.chartsPageTitle}
              </h3>
            </div>

            <div
              style={{
                backgroundColor: "#F0FDF9",
                borderColor: "#CCFBF1",
                color: "#0F766E",
              }}
              className="rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums shrink-0 self-start"
            >
              {report.rangeDays} {isAr ? "يوم" : "Days"}
            </div>
          </div>

          {/* Chart 1: Per-Habit Consistency Horizontal Bar Chart */}
          <div
            style={{ backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }}
            className="rounded-xl border p-4 sm:p-5 space-y-3"
          >
            <h4 style={{ color: "#0F172A" }} className="text-sm font-bold">
              {t.settings.chart1Title}
            </h4>

            <div className="space-y-3 pt-1">
              {report.habitBreakdowns.map((hb) => {
                const barColor =
                  hb.consistencyPercent >= 70
                    ? "#14B8A6"
                    : hb.consistencyPercent >= 45
                    ? "#3B82F6"
                    : "#F59E0B";

                return (
                  <div key={hb.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span
                        style={{ color: "#1E293B" }}
                        className="font-bold truncate"
                      >
                        {hb.name}
                      </span>
                      <span
                        style={{ color: "#475569" }}
                        className="font-semibold tabular-nums shrink-0"
                      >
                        {hb.consistencyPercent}% ·{" "}
                        {formatStreakDays(hb.streakDays, lang)} /{" "}
                        {formatStreakDays(hb.goalDays, lang)}
                      </span>
                    </div>
                    <div
                      style={{ backgroundColor: "#E2E8F0" }}
                      className="h-3 w-full rounded-full overflow-hidden"
                    >
                      <div
                        style={{
                          width: `${Math.max(4, hb.consistencyPercent)}%`,
                          backgroundColor: barColor,
                        }}
                        className="h-full rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Daily Consistency % & Mood Trajectory SVG Chart */}
          <div
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
            className="rounded-xl border p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <h4 style={{ color: "#0F172A" }} className="text-sm font-bold">
                {t.settings.chart2Title}
              </h4>

              {/* Simple Legend */}
              <div className="flex items-center gap-4 text-xs font-semibold shrink-0">
                <span
                  style={{ color: "#0F766E" }}
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    style={{ backgroundColor: "#14B8A6" }}
                    className="w-2.5 h-2.5 rounded-full inline-block"
                  />
                  <span>{t.settings.chartConsistencyLegend}</span>
                </span>
                <span
                  style={{ color: "#1D4ED8" }}
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    style={{ backgroundColor: "#3B82F6" }}
                    className="w-2.5 h-2.5 rounded-full inline-block"
                  />
                  <span>{t.settings.chartMoodLegend}</span>
                </span>
              </div>
            </div>

            <div dir="ltr" className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto block"
                role="img"
                aria-label={t.settings.chart2Title}
              >
                {/* Horizontal Reference Grid Lines */}
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = yForPercent(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10"
                        fontWeight="600"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {/* Soft Area Under Consistency Line */}
                {areaPolygon && (
                  <polygon
                    points={areaPolygon}
                    fill="#14B8A6"
                    fillOpacity="0.12"
                  />
                )}

                {/* Consistency Line (Teal) */}
                {consistencyPolyline && (
                  <polyline
                    fill="none"
                    stroke="#14B8A6"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={consistencyPolyline}
                  />
                )}

                {/* Mood Line (Blue) */}
                {moodPolyline && (
                  <polyline
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={moodPolyline}
                  />
                )}

                {/* Data Points & X-Axis Labels */}
                {trendPoints.map((pt, i) => {
                  const cx = xForIndex(i);
                  const cyCons = yForPercent(pt.consistencyPercent);
                  const cyMood = yForMood(pt.avgMood);
                  const showLabel =
                    i === 0 ||
                    i === trendPoints.length - 1 ||
                    i % labelStep === 0;

                  return (
                    <g key={pt.dateKey}>
                      <circle
                        cx={cx}
                        cy={cyCons}
                        r="4"
                        fill="#14B8A6"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx={cx}
                        cy={cyMood}
                        r="3.5"
                        fill="#3B82F6"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      {showLabel && (
                        <text
                          x={cx}
                          y={svgHeight - 10}
                          textAnchor="middle"
                          fill="#64748B"
                          fontSize="10"
                          fontWeight="600"
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Chart 3: Category Balance + Activity Summary Highlights */}
          <div
            style={{ backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }}
            className="rounded-xl border p-4 sm:p-5 space-y-4"
          >
            <h4 style={{ color: "#0F172A" }} className="text-sm font-bold">
              {t.settings.chart3Title}
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              {/* Category Balance Bars */}
              <div className="space-y-2.5">
                {report.categoryBreakdown.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: "#1E293B" }} className="font-bold tabular-nums">
                        {t.habits.categories[cat.category]} ({cat.habitCount})
                      </span>
                      <span
                        style={{ color: "#1D4ED8" }}
                        className="font-bold tabular-nums"
                      >
                        {cat.avgConsistency}%
                      </span>
                    </div>
                    <div
                      style={{ backgroundColor: "#E2E8F0" }}
                      className="h-2.5 w-full rounded-full overflow-hidden"
                    >
                      <div
                        style={{
                          width: `${Math.max(5, cat.avgConsistency)}%`,
                          backgroundColor: "#3B82F6",
                        }}
                        className="h-full rounded-full"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Activity Mini Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
                  className="rounded-xl border p-3"
                >
                  <div style={{ color: "#64748B" }} className="text-[11px] font-semibold">
                    {isAr ? "المهام المنجزة" : "Tasks Completed"}
                  </div>
                  <div
                    style={{ color: "#0F172A" }}
                    className="text-lg font-extrabold mt-0.5 tabular-nums"
                  >
                    {report.metrics.completedTasksCount} /{" "}
                    {report.metrics.totalTasksCount}
                  </div>
                </div>

                <div
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
                  className="rounded-xl border p-3"
                >
                  <div style={{ color: "#64748B" }} className="text-[11px] font-semibold">
                    {isAr ? "جلسات التركيز" : "Focus Sessions"}
                  </div>
                  <div
                    style={{ color: "#0F172A" }}
                    className="text-lg font-extrabold mt-0.5 tabular-nums"
                  >
                    {report.metrics.totalFocusSessions} ({report.metrics.totalFocusMinutes}{" "}
                    {t.tasks.minutes})
                  </div>
                </div>

                <div
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
                  className="rounded-xl border p-3"
                >
                  <div style={{ color: "#64748B" }} className="text-[11px] font-semibold">
                    {isAr ? "تجاوز الرغبات" : "Urges Overcame"}
                  </div>
                  <div
                    style={{ color: "#0D9488" }}
                    className="text-lg font-extrabold mt-0.5 tabular-nums"
                  >
                    {report.metrics.overcameCount}
                  </div>
                </div>

                <div
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
                  className="rounded-xl border p-3"
                >
                  <div style={{ color: "#64748B" }} className="text-[11px] font-semibold">
                    {isAr ? "تأملات وتوثيق" : "Reflections & Proofs"}
                  </div>
                  <div
                    style={{ color: "#1D4ED8" }}
                    className="text-lg font-extrabold mt-0.5 tabular-nums"
                  >
                    {report.metrics.reflectionsCount} ·{" "}
                    {report.metrics.verifiedProofCount}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
