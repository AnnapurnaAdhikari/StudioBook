const SHORT_MONTH = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

function shortDate(isoDate) {
  return SHORT_MONTH.format(new Date(`${isoDate}T00:00:00.000Z`));
}

// A dependency-free stacked bar chart. The studio's volumes are small, so plain
// flex columns communicate the trend without pulling in a charting library.
export default function AttendanceChart({ weeks = [] }) {
  const totals = weeks.map((week) => week.attended + week.noShow);
  const max = Math.max(1, ...totals);
  const hasData = weeks.some(
    (week) => week.attended + week.noShow + week.cancelled > 0,
  );

  return (
    <div>
      <div
        className="flex h-44 items-end gap-2 sm:gap-3"
        role="img"
        aria-label="Attendance per week, showing attended and no-show bookings"
      >
        {weeks.map((week, index) => {
          const total = week.attended + week.noShow;
          const height = total === 0 ? 0 : Math.max(4, (total / max) * 100);
          const attendedShare = total === 0 ? 0 : (week.attended / total) * 100;
          const isCurrentWeek = index === weeks.length - 1;
          return (
            <div
              key={week.weekStart}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              title={`Week of ${shortDate(week.weekStart)}: ${week.attended} attended, ${week.noShow} no-show, ${week.cancelled} cancelled`}
            >
              <span className="text-[10px] font-medium tabular-nums text-ink-500">
                {total > 0 ? total : ''}
              </span>
              <div className="flex w-full max-w-9 flex-1 flex-col justify-end">
                {total > 0 ? (
                  <div
                    className="flex w-full flex-col-reverse overflow-hidden rounded-t-md"
                    style={{ height: `${height}%` }}
                  >
                    <div
                      className="w-full bg-emerald-500"
                      style={{ height: `${attendedShare}%` }}
                    />
                    <div
                      className="w-full bg-red-400"
                      style={{ height: `${100 - attendedShare}%` }}
                    />
                  </div>
                ) : (
                  <div className="h-1 w-full rounded bg-stone-100" />
                )}
              </div>
              <span
                className={`truncate text-[10px] ${
                  isCurrentWeek ? 'font-semibold text-ink-600' : 'text-ink-400'
                }`}
              >
                {shortDate(week.weekStart)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-stone-100 pt-3 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-emerald-500" aria-hidden="true" />
          Attended
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-red-400" aria-hidden="true" />
          No-show
        </span>
        <span className="text-ink-400">
          Current week is highlighted. Bars are stacked totals.
        </span>
      </div>

      {!hasData ? (
        <p className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-ink-500">
          No attendance has been recorded in these eight weeks yet. Settle a past
          session as attended or no-show and the chart will fill in.
        </p>
      ) : null}
    </div>
  );
}
