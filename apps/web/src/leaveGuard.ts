/** 跨页面取消延迟 leave，避免 Room→Match 再来一局时被误踢 */

let leaveTimer: number | null = null;

export function cancelScheduledLeave(): void {
  if (leaveTimer != null) {
    clearTimeout(leaveTimer);
    leaveTimer = null;
  }
}

export function scheduleLeave(fn: () => void, ms = 150): void {
  cancelScheduledLeave();
  leaveTimer = window.setTimeout(() => {
    leaveTimer = null;
    fn();
  }, ms);
}
