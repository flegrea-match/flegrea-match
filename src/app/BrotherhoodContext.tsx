import type { ReactNode } from 'react';
import { BrotherhoodContext } from './brotherhood-context';
import { useBrotherhoodState } from './useBrotherhoodState';

export function BrotherhoodProvider({ children }: { children: ReactNode }) {
  const state = useBrotherhoodState();
  return <BrotherhoodContext.Provider value={state}>{children}</BrotherhoodContext.Provider>;
}
