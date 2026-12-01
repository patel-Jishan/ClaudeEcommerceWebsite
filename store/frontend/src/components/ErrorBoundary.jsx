import { Component } from 'react';

// Last line of defence: a rendering error shows a way back instead of a blank page
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="display text-4xl">Something went wrong on this page</h1><button className="btn-dark mt-6" onClick={() => window.location.reload()}>Reload</button></div></div>;
  }
}
