import { checkMoving, loops } from './moving.ts';

// Half of the loops; the others are in loops-more.test.ts, so that both halves run at the same time.
for (const [name, scene] of Object.entries(loops).filter((_, i) => i % 2 === 0)) checkMoving(name, scene);
