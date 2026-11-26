import { useMemo } from 'react';
import { useStore } from './store';
import { analyzeFuel } from './fuel';

export function useActiveCar() {
  const cars = useStore((s) => s.cars);
  const activeId = useStore((s) => s.activeCarId);
  return cars.find((c) => c.id === activeId) ?? cars[0] ?? null;
}

export function useAnalysis() {
  const car = useActiveCar();
  const fills = useStore((s) => s.fills);
  const analysis = useMemo(() => (car ? analyzeFuel(car, fills) : null), [car, fills]);
  return { car, analysis };
}

export function useSettings() {
  return useStore((s) => s.settings);
}
