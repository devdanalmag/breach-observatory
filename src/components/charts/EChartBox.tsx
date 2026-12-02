import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { ECharts, EChartsOption } from 'echarts';

interface EChartBoxProps {
  option: EChartsOption;
  height?: number | string;
  ariaLabel: string;
  onItemClick?: (params: unknown) => void;
}

export function EChartBox({
  option,
  height = 360,
  ariaLabel,
  onItemClick,
}: EChartBoxProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<ECharts | null>(null);
  const clickHandlerRef = useRef(onItemClick);
  clickHandlerRef.current = onItemClick;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    chart.on('click', (params) => {
      clickHandlerRef.current?.(params);
    });

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (instanceRef.current) {
      instanceRef.current.setOption(option, { notMerge: true, lazyUpdate: true });
    }
  }, [option]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={ariaLabel}
      style={{
        width: '100%',
        height: typeof height === 'number' ? `${height}px` : height,
        minWidth: 0,
      }}
    />
  );
}

export function getChartTheme(scheme: 'light' | 'dark') {
  const isDark = scheme === 'dark';
  return {
    text: isDark ? '#eceae4' : '#111315',
    subtext: isDark ? '#98a2b0' : '#555d68',
    gridLine: isDark ? '#1f252e' : '#e6e4dc',
    axisLine: isDark ? '#323b47' : '#c6c3b7',
    tooltipBg: isDark ? '#12161b' : '#ffffff',
    tooltipBorder: isDark ? '#36404e' : '#111315',
    preAi: isDark ? '#708cad' : '#4a607a',
    postTrad: isDark ? '#dca048' : '#b47b2b',
    aiCaused: isDark ? '#eb5e4b' : '#c83e2b',
    aiSystem: isDark ? '#2dd4bf' : '#0f766e',
    inflectionLine: isDark ? '#eb5e4b' : '#c83e2b',
  };
}
