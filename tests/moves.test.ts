import { checkMoving, small } from './moving.ts';

for (const [name, scene] of Object.entries(small)) checkMoving(name, scene);
