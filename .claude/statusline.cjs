const fs = require('node:fs');

try {
  const data = JSON.parse(fs.readFileSync(0, 'utf8'));

  const percent = (value) =>
    typeof value === 'number' ? `${Math.round(value)}%` : 'N/A';

  const reset = (value) =>
    typeof value === 'number' && value > 0
      ? new Date(value * 1000).toLocaleString('ko-KR', {
          timeZone: 'Asia/Seoul',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      : 'N/A';

  const fiveHour = data.rate_limits?.five_hour;
  const week = data.rate_limits?.seven_day;

  console.log(`${data.model?.display_name ?? 'N/A'} | Context:${percent(data.context_window?.used_percentage)}`);
  console.log(`5h:${percent(fiveHour?.used_percentage)} | Reset:${reset(fiveHour?.resets_at)}`);
  console.log(`7d:${percent(week?.used_percentage)} | Reset:${reset(week?.resets_at)}`);
} catch {
  console.log('Usage: N/A - check /usage');
}