'use client';

import { useEffect, useState } from 'react';

export function useMcpEndpoint() {
  const [endpoint, setEndpoint] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    // The protected-resource URL must match the API's OAuth audience, including its hostname.
    async function loadEndpoint() {
      try {
        const response = await fetch('/.well-known/oauth-protected-resource/api/mcp', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        });
        if (!response.ok) throw new Error('MCP metadata unavailable');
        const { resource } = await response.json();
        const url = new URL(resource);
        if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/api/mcp') {
          throw new Error('Invalid MCP resource');
        }
        if (!controller.signal.aborted) setEndpoint(`${url.origin}/api/mcp`);
      } catch {
        if (!controller.signal.aborted) setEndpoint(`${window.location.origin}/api/mcp`);
      }
    }
    void loadEndpoint();
    return () => controller.abort();
  }, []);
  return endpoint;
}
