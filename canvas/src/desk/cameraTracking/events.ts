/** The DOM event a 3D (GLB) window listens for. Kept apart so the window does not import the tracking engine. */
export const HAND_3D_EVENT = "ripple:hand-3d";

/** `yaw`/`pitch` are radians added to the orbit camera; `dolly` > 1 moves closer (the object looks bigger). */
export interface Hand3DDetail { yaw: number; pitch: number; dolly: number }

/** `pointerId` of the pointer events a hand pinch-click synthesizes; the desk's own drag handler skips them. */
export const HAND_POINTER_ID = 0x68616e64;
