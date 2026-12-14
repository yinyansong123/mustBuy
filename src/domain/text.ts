/** 按字素（用户感知的字符）计算长度，emoji 组合算 1 个 */
export function graphemeLength(s: string): number {
  return splitGraphemes(s).length;
}

/** 将字符串拆分为字素数组 */
export function splitGraphemes(s: string): readonly string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(s), (seg) => seg.segment);
  }
  return Array.from(s);
}

/** 按字素截断字符串 */
export function truncateGraphemes(s: string, max: number): string {
  return splitGraphemes(s).slice(0, max).join('');
}

/** 是否为合法 ISO 时间字符串（必须是 toISOString() 产出的标准形式，防止手改备份文件混入宽松格式） */
export function isIsoString(s: unknown): s is string {
  if (typeof s !== 'string' || s.length === 0) {
    return false;
  }
  const parsed = new Date(s);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === s;
}

/** 是否为普通对象（非数组、非 null） */
export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
