import { useContext } from 'react';
import { BrotherhoodContext, type BrotherhoodState } from './brotherhood-context';

/** Accesso allo stato condiviso dalle feature e dai componenti. */
export function useBrotherhood(): BrotherhoodState {
  const context = useContext(BrotherhoodContext);
  if (!context) {
    throw new Error('useBrotherhood deve essere usato dentro <BrotherhoodProvider>.');
  }
  return context;
}
