import { createContext } from 'react';
import type { useBrotherhoodState } from './useBrotherhoodState';

export type BrotherhoodState = ReturnType<typeof useBrotherhoodState>;

export const BrotherhoodContext = createContext<BrotherhoodState | null>(null);
