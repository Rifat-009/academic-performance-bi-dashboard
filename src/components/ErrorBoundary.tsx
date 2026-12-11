import React from 'react';
import { clearSavedSession } from '../utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering the dashboard.',
    };
  }

  handleReset = async () => {
    await clearSavedSession();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center">
            <h1 className="text-base font-bold text-[#142B4A]">
              Dashboard Recovery Mode
            </h1>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-5 h-9 px-4 rounded-md bg-[#142B4A] text-white text-xs font-medium hover:bg-[#1E3A61] cursor-pointer"
            >
              Reset Local Session &amp; Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
