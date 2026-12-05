'use client';

import { useEffect, useState } from 'react';

function formatCompact(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  return Math.round(n).toLocaleString('zh-CN');
}

export function AnimatedKpiCard({
  label,
  value,
  prefix = '',
  suffix = '',
  subtitle,
  accentColor,
  gradientClass,
  bars,
}: {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  subtitle: React.ReactNode;
  accentColor: string;
  gradientClass: string;
  bars: number[];
}) {
  const [displayVal, setDisplayVal] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 680;
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayVal(value * eased);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <div
      className="kpi-holo-card rounded-2xl p-5"
      style={{ '--kpi-accent': accentColor } as React.CSSProperties}
    >
      <div className="kpi-orb" style={{ backgroundColor: accentColor }} />
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium tracking-wider text-slate-400">
            {label}
          </p>
          <p
            className={`mt-2 bg-gradient-to-r ${gradientClass} bg-clip-text text-3xl font-extrabold tracking-tight text-transparent`}
          >
            {prefix}
            {formatCompact(displayVal)}
            {suffix}
          </p>
        </div>
        <div className="flex h-10 items-end gap-1 pt-1">
          {bars.map((h, i) => (
            <span
              key={i}
              className="spark-bar w-1.5 rounded-full"
              style={{
                height: `${h}%`,
                backgroundColor: accentColor,
                animationDelay: `${i * 0.22}s`,
              }}
            />
          ))}
        </div>
      </div>
      <div className="relative z-10 mt-2.5 text-xs text-slate-400">
        {subtitle}
      </div>
    </div>
  );
}
