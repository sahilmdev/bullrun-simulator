'use client';

import * as React from 'react';
import { createChart, ColorType, IChartApi, ISeriesApi, LineStyle, CrosshairMode, AreaSeries } from 'lightweight-charts';
import { useTheme } from 'next-themes';

interface LightweightChartProps {
  data: { time: number; value: number }[];
  isPositive?: boolean;
  /** Brand colour instead of gain/loss, for series where "up" may just be a deposit. */
  neutral?: boolean;
  className?: string;
}

export function LightweightChart({ data, isPositive = true, neutral = false, className }: LightweightChartProps) {
  const chartContainerRef = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<IChartApi | null>(null);
  const seriesRef = React.useRef<ISeriesApi<"Area"> | null>(null);
  const { resolvedTheme } = useTheme();

  React.useEffect(() => {
    if (!chartContainerRef.current) return;

    const isDark = resolvedTheme === 'dark';
    // Same gain/loss colours as the rest of the app (--gain and --loss in globals.css).
    const chartColor = neutral ? (isDark ? '#9698f8' : '#4c50d7') : isPositive ? (isDark ? '#4ade80' : '#15803d') : isDark ? '#f87171' : '#dc2626';

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#94a3b8' : '#64748b',
        fontFamily: getComputedStyle(document.body).fontFamily,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.5)' : 'rgba(226, 232, 240, 0.5)' },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.5)' : 'rgba(226, 232, 240, 0.5)' },
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight,
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.2, bottom: 0.2 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          labelBackgroundColor: isDark ? '#1e293b' : '#64748b',
          style: LineStyle.Dashed,
        },
        horzLine: {
          labelBackgroundColor: isDark ? '#1e293b' : '#64748b',
          style: LineStyle.Dashed,
        },
      },
      handleScroll: false,
      handleScale: false,
    });

    const series = chart.addSeries(AreaSeries, {
      lineColor: chartColor,
      topColor: `${chartColor}44`, // 44 is hex for ~25% opacity
      bottomColor: `${chartColor}00`,
      lineWidth: 2,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });

    // Lightweight charts expects time in seconds or string (YYYY-MM-DD)
    // The library renders timestamps as UTC; shift each one by the viewer's
    // timezone offset so axis labels and the crosshair show local time.
    const sorted = data
      .map(item => {
        const offsetSec = new Date(item.time).getTimezoneOffset() * 60;
        return { time: Math.floor(item.time / 1000) - offsetSec, value: item.value };
      })
      .sort((a, b) => a.time - b.time);
    // Strictly increasing times are required; drop duplicates.
    const formattedData = sorted.filter((p, i) => i === 0 || p.time > sorted[i - 1].time) as any[];

    series.setData(formattedData);
    chart.timeScale().fitContent();

    chartRef.current = chart;
    seriesRef.current = series;

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    // Follow the container, not just the window, so the chart always fits its card.
    const observer = new ResizeObserver(handleResize);
    observer.observe(chartContainerRef.current);

    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [data, isPositive, neutral, resolvedTheme]);

  return <div ref={chartContainerRef} className={`${className} lightweight-chart-container`} style={{ width: '100%', height: '100%' }} />;
}
