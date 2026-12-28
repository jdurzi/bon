import { Component, type ReactNode } from 'react';
import { LoadError } from './ui';

/** A bug on one screen should leave a way out, not an empty page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="table">
        <LoadError error={this.state.error} onRetry={() => location.assign('/')} />
      </div>
    );
  }
}
