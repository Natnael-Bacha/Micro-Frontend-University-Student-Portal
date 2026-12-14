import { Component, type ErrorInfo, type ReactNode } from 'react';

type RemoteBoundaryProps = {
  children: ReactNode;
  label: string;
};

type RemoteBoundaryState = {
  hasError: boolean;
};

export class RemoteBoundary extends Component<
  RemoteBoundaryProps,
  RemoteBoundaryState
> {
  state: RemoteBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RemoteBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Failed to load ${this.props.label}`, error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-semibold">
            {this.props.label} is unavailable
          </h2>
          <p className="mt-2 text-sm">
            Start the {this.props.label} development server and refresh the page.
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}
