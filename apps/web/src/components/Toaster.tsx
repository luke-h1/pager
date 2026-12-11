'use client';

import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      position='bottom-right'
      theme='light'
      closeButton
      toastOptions={{
        style: {
          fontFamily: 'var(--font-pager-sans), "IBM Plex Sans", sans-serif',
        },
      }}
    />
  );
}
