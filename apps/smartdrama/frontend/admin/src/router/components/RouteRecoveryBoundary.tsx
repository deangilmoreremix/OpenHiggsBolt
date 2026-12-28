import React, { type ReactNode } from 'react';
import { App, Button, Result } from 'antd';

/** Keep navigation available after a failed route import; never reload an editing page automatically. */
class RouteBoundary extends React.Component<{ children: ReactNode; reload: () => void }, { failed: boolean; moduleUnavailable: boolean }> {
  state = { failed: false, moduleUnavailable: false };

  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    return {
      failed: true,
      moduleUnavailable: /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [^\n]+ failed|ChunkLoadError/i.test(message),
    };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" aria-label="Page recovery">
      <Result status="warning" title={this.state.moduleUnavailable ? 'Failed to load page resources' : 'This page cannot be displayed right now'}
        subTitle={this.state.moduleUnavailable
          ? 'Page resources may have been updated or the network was interrupted. You can keep using the navigation; reloading will fetch the current page resources.'
          : 'Reload this page and try again. If it keeps happening, note what you were doing and contact an administrator.'}
        extra={<Button type="primary" onClick={this.props.reload}>Reload page</Button>} />
    </section>;
  }
}

export default function RouteRecoveryBoundary({ children }: { children: ReactNode }) {
  const { modal } = App.useApp();
  const reload = () => modal.confirm({
    title: 'Reload the current page?',
    content: 'Refreshing discards unsaved form changes. Make sure anything you need to keep is saved.',
    okText: 'Reload',
    cancelText: 'Not now',
    onOk: () => window.location.reload(),
  });
  return <RouteBoundary reload={reload}>{children}</RouteBoundary>;
}
