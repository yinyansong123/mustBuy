/** 下拉关闭的距离阈值（px） */
export const DISMISS_DISTANCE = 120;
/** 快速下滑的速度阈值（px/ms） */
export const DISMISS_VELOCITY = 0.5;
/** 快速下滑时仍需达到的最小位移（px），避免轻微抖动误关闭 */
export const DISMISS_MIN_FLING = 30;

/** 判断释放手势后是否应关闭弹层：位移足够，或快速下滑且位移不太小 */
export function shouldDismiss(distance: number, velocity: number): boolean {
  if (distance >= DISMISS_DISTANCE) return true;
  return velocity >= DISMISS_VELOCITY && distance >= DISMISS_MIN_FLING;
}

/** 最后一次移动距松手超过该间隔（ms）则认为手指已停住，速度失效 */
export const VELOCITY_STALE_MS = 100;

/** 松手时的有效速度：停顿超过 VELOCITY_STALE_MS 视为 0，避免用过期速度误触发快速关闭 */
export function releaseVelocity(velocity: number, idleMs: number): number {
  return idleMs > VELOCITY_STALE_MS ? 0 : velocity;
}
