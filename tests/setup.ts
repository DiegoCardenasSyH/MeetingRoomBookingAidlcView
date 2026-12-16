import '@testing-library/jest-dom/vitest';

import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { invalidateBusinessHoursCache } from '../src/api/config';
import { invalidateRoomNames } from '../src/hooks/useRoomNames';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // Las cachés en memoria de módulos no deben cruzar pruebas.
  invalidateBusinessHoursCache();
  invalidateRoomNames();
});
