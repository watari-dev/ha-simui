// The way in. Home only pays for these few lines; the pictures and the player are fetched
// when a home turns out to have cameras. The placeholders keep the page from jumping.

import { Suspense, type ComponentProps } from 'react';
import { lazyPart } from '../lazyPart';
import './camera.css';

export type { CameraInfo } from './list';
export { camerasOf } from './list';

const wall = () => import('./CameraWall');
const sheet = () => import('./CameraSheet');
const Strip = lazyPart(wall, 'CameraStrip');
const Wall = lazyPart(wall, 'CameraWall');
const Room = lazyPart(wall, 'RoomCameras');
const Big = lazyPart(wall, 'BigCamera');
const Live = lazyPart(sheet, 'CameraSheet');

/** Fetch the live view ahead of the first tap. */
export const warmCameras = () => { for (const p of [Live, Strip, Wall, Room, Big]) void p.warm(); };

const Holder = ({ row }: { row?: boolean }) => (
  <section className="sh-cams" aria-hidden><h3><b>Cameras</b></h3><div className={`sh-camgrid${row ? ' is-row' : ''}`}><i className="sh-cam" /></div></section>
);

export const CameraStrip = (p: ComponentProps<typeof Strip>) =>
  p.cameras.some((c) => !c.hidden) ? <Suspense fallback={<Holder row />}><Strip {...p} /></Suspense> : null;
/** The one large picture on Home. Its place is kept while it loads. */
export const BigCamera = (p: ComponentProps<typeof Big>) => <Suspense fallback={<i className="sh-cam is-big" />}><Big {...p} /></Suspense>;
export const CameraWall = (p: ComponentProps<typeof Wall>) =>
  p.cameras.length ? <Suspense fallback={<Holder />}><Wall {...p} /></Suspense> : null;
export const RoomCameras = (p: ComponentProps<typeof Room>) =>
  p.cameras.some((c) => p.all || !c.hidden) ? <Suspense fallback={<i className="sh-cam" />}><Room {...p} /></Suspense> : null;
export const CameraSheet = (p: ComponentProps<typeof Live>) => <Suspense fallback={<div className="sh-stage" />}><Live {...p} /></Suspense>;
