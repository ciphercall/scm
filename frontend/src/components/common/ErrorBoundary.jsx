import React from "react";
import { describeError } from "@/lib/errorEnvelope";

/**
 * Stops a render-time crash from blanking the whole SPA to a white screen.
 * Before this existed a bad payload (e.g. `data.map` on null) silently killed
 * the page with no message and no trace for support.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the component stack for support; do not render it to the user.
    console.error("[render crash]", error, info?.componentStack);
  }

  handleReload = () => {
    this.setState({ error: null });
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render() {
    const { error } = this.state;

    if (!error) {
      return this.props.children;
    }

    const described = describeError(error, { action: "load this page" });

    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-lg rounded-lg border border-red-200 bg-red-50 p-6 text-center">
          <h2 className="text-lg font-semibold text-red-800">This page could not load</h2>
          <p className="mt-2 text-sm text-red-700">
            {described.message || "An unexpected error occurred while drawing this page."}
          </p>
          <p className="mt-1 text-xs text-red-600">
            The rest of the application is unaffected. If this keeps happening, share the reference below with support.
          </p>
          <p className="mt-2 font-mono text-xs text-red-500">
            {(error?.message || "unknown error").slice(0, 200)}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              Reload page
            </button>
            <a href="/" className="rounded border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
              Back to dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }
}
