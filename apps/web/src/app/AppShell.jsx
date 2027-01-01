// The frame around every signed-in screen: navy sidebar beside the main column (styles/shell.css).
// `rail` is its icon-only menu (Alt+B); `fullscreen` hides the sidebar and top bar (used by POS).
export default function AppShell({ rail = false, fullscreen = false, children }) {
  return (
    <div className={`app-layout vy-shell${rail && !fullscreen ? ' vy-rail' : ''}${fullscreen ? ' vy-fullscreen' : ''}`}>
      {children}
    </div>
  );
}
