import { checkMoving, loops } from './moving.ts';

for (const [name, scene] of Object.entries(loops).filter((_, i) => i % 2 === 1)) checkMoving(name, scene);
