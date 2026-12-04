// Bir ekran cokerse beyaz sayfa yerine kisa bir mesaj gosterir ve hatayi kaydeder (test doneminde otomatik bildirilir).
import { Component, type ReactNode } from 'react';
import { captureError } from './trail';

interface Props {
  children: ReactNode;
  title: string;
  reload: string;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    captureError(error.message, `${error.stack ?? ''}\n--\n${(info.componentStack ?? '').split('\n').slice(0, 6).join('\n')}`, 'react');
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="splash" style={{ gap: 14, padding: 24, textAlign: 'center' }}>
        <p style={{ fontSize: 40, margin: 0 }}>🛠️</p>
        <p style={{ margin: 0 }}>{this.props.title}</p>
        <button type="button" className="btn" onClick={() => location.reload()}>
          {this.props.reload}
        </button>
      </main>
    );
  }
}
