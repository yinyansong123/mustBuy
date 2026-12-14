import './settings.css';

/** 关于：展示构建时注入的应用版本号（SPEC §6.5） */
export function AboutSection() {
  return (
    <section class="settings-card" aria-label="关于">
      <div class="settings-card-head">
        <h2 class="settings-card-title">关于</h2>
      </div>
      <div class="settings-about-row">
        <span class="muted">墨账</span>
        <span class="muted">版本 {__APP_VERSION__}</span>
      </div>
    </section>
  );
}
