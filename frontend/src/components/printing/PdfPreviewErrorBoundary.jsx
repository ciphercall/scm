import React from "react";

export default class PdfPreviewErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error("PDF preview render failed:", error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center rounded-[28px] border border-rose-200 bg-rose-50 px-6 py-12 text-center">
          <h3 className="text-lg font-semibold text-rose-700">Preview failed</h3>
          <p className="mt-1 text-sm text-rose-600">
            {this.state.error?.message || "Unable to render PDF preview."}
          </p>
          <button
            type="button"
            className="mt-4 inline-flex items-center justify-center rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50"
            onClick={() => this.setState({ error: null })}
          >
            Retry
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}